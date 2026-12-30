"""Offline checks: python -m unittest discover scanner"""

import json
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace as NS
from unittest import mock

import config
import scan

TODAY = scan.now().date().isoformat()


def item(n=1, **extra):
    base = scan.make_item("Src", f"Title {n}", f"https://example.com/{n}", TODAY, "AI text " * 40)
    return base | extra


def usage(searches=0):
    return NS(input_tokens=10, output_tokens=5, server_tool_use=NS(web_search_requests=searches))


class FakeClient:
    """Stands in for Claude: runs a search, then publishes the first item of every batch."""

    def __init__(self, fail=False, used=1):
        self.fail, self.asked, self.searches, self.used, self.allowed = fail, [], 0, used, []
        self.messages = self

    def create(self, **request):
        self.searches += 1
        self.allowed.append(request["tools"][0]["max_uses"])
        if self.searches == 1:
            hit = NS(url="https://news.site/a?utm_source=x")
            return NS(stop_reason="pause_turn", usage=usage(self.used), content=[
                NS(type="web_search_tool_result", content=[hit])])
        assert request["messages"][-1]["role"] == "assistant"
        finding = {"title": "Found", "published": TODAY, "details": "AI facts. " * 30}
        return NS(stop_reason="tool_use", usage=usage(), content=[
            NS(type="thinking"),
            NS(type="tool_use", name="report_findings", input={"findings": [
                finding | {"url": "https://news.site/a"},
                finding | {"url": "https://invented.example/b"},
                finding | {"url": "https://news.site/a", "published": "recently"}]})])

    def parse(self, **request):
        if self.fail:
            raise RuntimeError("no credit")
        self.asked.append(request["messages"][0]["content"])
        pick = scan.Pick(id=0, topic="materials", headline="H", summary="S")
        bad = scan.Pick(id=999, topic="materials", headline="H", summary="S")
        return NS(stop_reason="end_turn", usage=usage(), parsed_output=scan.Picks(stories=[pick, pick, bad]))


class Helpers(unittest.TestCase):
    def test_same_page_has_one_key(self):
        same = ["https://www.a.com/x/?utm_source=rss", "http://a.com/x", "https://A.com/x#top"]
        self.assertEqual(len({scan.key(u) for u in same}), 1)
        self.assertEqual(scan.key("https://arxiv.org/pdf/2501.00001v2.pdf"),
                         scan.key("https://arxiv.org/abs/2501.00001"))
        self.assertNotEqual(scan.key("https://a.com/?id=1"), scan.key("https://a.com/?id=2"))

    def test_topic_filter_uses_whole_words(self):
        self.assertTrue(scan.on_topic(item(title="AI finds new battery", text="")))
        self.assertFalse(scan.on_topic(item(title="Chair made of new alloy", text="")))
        self.assertFalse(scan.on_topic(item(title="LLM for poetry", text="")))

    def test_materials_stories_must_involve_ai(self):
        batch = [item(1, title="Tough new gel", text="Swells in seawater."),
                 item(2, title="New alloy", text="Found with machine-learning models."),
                 item(3, title="New model", text="No keyword.")]
        picks = [scan.Pick(id=n, topic=t, headline="H", summary="S")
                 for n, t in enumerate(["materials", "materials", "research"])]
        self.assertEqual([s["source_title"] for s in scan.build_stories(picks, batch)],
                         ["New alloy", "New model"])

    def test_feed(self):
        feed = f"""<rss xmlns:arxiv="http://arxiv.org/schemas/atom" version="2.0"><channel><title>t</title>
        <item><title>New &amp;amp; good</title><link>https://a.com/1</link><description>&lt;p&gt;Hi&lt;/p&gt;</description>
        <pubDate>Fri, 25 Dec 2026 10:00:00 GMT</pubDate><arxiv:announce_type>new</arxiv:announce_type></item>
        <item><title>Old</title><link>https://a.com/2</link><pubDate>Fri, 25 Dec 2026 10:00:00 GMT</pubDate>
        <arxiv:announce_type>replace</arxiv:announce_type></item></channel></rss>""".encode()
        found = scan.parse_feed({"name": "A"}, feed)
        self.assertEqual([(f["title"], f["text"], f["published"]) for f in found],
                         [("New & good", "Hi", "2026-12-25")])
        with self.assertRaises(ValueError):
            scan.parse_feed({"name": "A"}, b"Sorry, service unavailable")

    def test_page_text(self):
        long = "A real paragraph about a new material. " * 3
        page = f'<meta content="{long}" name="description"><nav><p>{long}menu</p></nav><p>Menu</p><p class="x"><b>{long}</b>end</p>'
        self.assertEqual(scan.page_text(page), f"{long.strip()} {long.strip()} end")

    def test_journals(self):
        def work(title, issn):
            return {"title": [title], "ISSN": [issn], "DOI": "10.1/x",
                    "created": {"date-parts": [[2026, 12, 25]]}}
        body = json.dumps({"message": {"items": [
            work("Plain study", "1"), work("Plain study", "2"),
            work("AI designs an alloy", "2"), work("X", "9")]}}).encode()
        journals = [{"name": "A", "issn": "1"}, {"name": "B", "issn": "2", "filter": True}]
        self.assertEqual([(f["source"], f["title"]) for f in scan.parse_journals(journals, body)],
                         [("A", "Plain study"), ("B", "AI designs an alloy")])

    def test_select_new(self):
        old = (scan.now() - timedelta(days=30)).date().isoformat()
        items = [item(1), item(1), item(2, title="title 1!"), item(3, published=old),
                 item(4, url="javascript:alert(1)"), item(5), item(6)]
        chosen = scan.select_new(items, {scan.key(items[5]["url"]): TODAY}, [])
        self.assertEqual([c["title"] for c in chosen], ["Title 1", "Title 6"])


class FullRun(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for name in ("NEWS_FILE", "STATUS_FILE", "SEEN_FILE", "SCANS_FILE"):
            patch = mock.patch.object(scan, name, Path(folder.name) / f"{name}.json")
            patch.start()
            self.addCleanup(patch.stop)
        self.items = [item(n) for n in range(5)]
        for name, value in (("collect", lambda: (list(self.items), [])),
                            ("add_page_text", lambda items: None)):
            patch = mock.patch.object(scan, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def test_publishes_once_then_goes_quiet(self):
        client = FakeClient()
        self.assertEqual(scan.run(client), 0)
        news = json.loads(scan.NEWS_FILE.read_text(encoding="utf-8"))
        self.assertEqual(len(news), 1)
        self.assertNotIn("invented.example", client.asked[0])
        self.assertIn("Found", client.asked[0])

        again = FakeClient()
        self.assertEqual(scan.run(again), 0)
        self.assertEqual(again.asked, [])
        self.assertEqual(json.loads(scan.NEWS_FILE.read_text(encoding="utf-8")), news)
        self.assertEqual(json.loads(scan.STATUS_FILE.read_text(encoding="utf-8"))["added"], 0)

    def test_failure_is_reported_and_retried(self):
        self.assertEqual(scan.run(FakeClient(fail=True)), 1)
        self.assertFalse(scan.STATUS_FILE.exists())
        retry = FakeClient()
        self.assertEqual(scan.run(retry), 0)
        self.assertEqual(len(retry.asked), 1)

    def test_daily_scan_limit(self):
        for _ in range(config.MAX_SCANS_PER_DAY):  # failed scans count too
            scan.run(FakeClient(fail=True))
        client = FakeClient()
        self.assertEqual(scan.run(client), 0)
        self.assertEqual((client.searches, client.asked), (0, []))
        yesterday = (scan.now() - timedelta(days=1)).date().isoformat()
        scan.save(scan.SCANS_FILE, {yesterday: config.MAX_SCANS_PER_DAY})
        scan.run(client)
        self.assertEqual(len(client.asked), 1)

    def test_search_limit_covers_the_whole_scan(self):
        client = FakeClient()
        scan.run(client)
        self.assertEqual(client.allowed, [config.WEB_SEARCHES, config.WEB_SEARCHES - 1])
        greedy = FakeClient(used=config.WEB_SEARCHES)
        self.assertEqual(scan.run(greedy), 0)  # the other sources still go ahead
        self.assertEqual(greedy.searches, 1)


if __name__ == "__main__":
    unittest.main()
