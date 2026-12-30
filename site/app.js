"use strict";
{
  const TOPICS = {
    all: "All stories",
    foundation: "Scientific foundation models",
    research: "AI research models",
    materials: "AI materials discovery",
  };
  const SHORT = { all: "All", foundation: "Foundation", research: "Research", materials: "Materials" };
  const PAGE = 40;
  const $ = id => document.getElementById(id);
  let stories = [], cells = [], matches = [], fresh = new Set(), shown = PAGE, loaded = false, checked = false, drawnOn = "";
  let topic = TOPICS[location.hash.slice(1)] ? location.hash.slice(1) : "all";

  // Text from the web is only ever inserted as text, never as HTML.
  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  };
  const link = (url, ...children) => {
    const a = el("a", "", ...children);
    if (/^https?:\/\//i.test(url)) a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  };
  const longDate = date => date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
  const dayName = date => {
    const start = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const ago = Math.round((start(new Date()) - start(date)) / 864e5);
    return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : date.toLocaleDateString(undefined, { weekday: "long" });
  };

  const day = s => { const [y, m, d] = s.published.split("-").map(Number); return longDate(new Date(y, m - 1, d)); };
  // Typewriter quotes from feeds become real ones.
  const tidy = text => text.replace(/(^|[\s([\u2014])"/g, "$1\u201c").replace(/"/g, "\u201d").replace(/(^|[\s([\u201c])'/g, "$1\u2018").replace(/'/g, "\u2019");
  const some = () => fresh.size < cells.length; // marking every story as new would mark none
  const card = (s, label) => {
    const node = el("article", TOPICS[s.topic] ? s.topic : "",
      el("h3", "", link(s.url, tidy(s.headline))),
      el("p", "summary", tidy(s.summary)),
      el("p", "where", ...(some() && fresh.has(s) ? [el("b", "", "New")] : []), link(s.url, `Read at ${s.source}`), el("span", "", TOPICS[s.topic] || ""),
        ...(day(s) === label ? [] : [el("span", "", `Published ${day(s)}`)])));
    node.id = `story-${s.id}`;
    node.onpointerenter = () => crystal.pick(cells.indexOf(s));
    return node;
  };

  // The crystal: one cell for each story, the oldest first.
  const chosen = (i, pointed = true) => {
    const s = cells[i], canvas = $("crystal");
    $("picked").hidden = !s || !pointed; // the newest story is already the first in the list
    $("rule").hidden = !cells.length || !$("picked").hidden;
    if (!s) return;
    $("picked").textContent = tidy(s.headline);
    $("picked").href = `#story-${s.id}`;
    canvas.setAttribute("aria-valuemax", cells.length);
    canvas.setAttribute("aria-valuenow", i + 1); // 1 is the oldest
    canvas.setAttribute("aria-valuetext", s.headline);
  };
  const choose = id => {
    topic = id;
    history.replaceState(null, "", id === "all" ? location.pathname + location.search : `#${id}`);
  };
  const go = i => {
    const s = cells[i];
    if (!s) return;
    const place = matches.indexOf(s);
    if (place < 0) { choose("all"); $("search").value = ""; draw(); }
    if (matches.indexOf(s) >= shown) { shown = matches.indexOf(s) + PAGE; draw(); }
    crystal.pick(i);
    const node = $(`story-${s.id}`);
    document.querySelector(".found")?.classList.remove("found");
    node.classList.add("found");
    node.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    node.querySelector("a").focus({ preventScroll: true });
  };
  const crystal = Crystal.start($("crystal"), { pick: i => chosen(i), go });
  $("picked").onclick = e => { e.preventDefault(); go(cells.findIndex(s => $("picked").hash === `#story-${s.id}`)); };

  // Curly and straight quotes count as the same when searching.
  const plain = text => text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
  const draw = () => {
    for (const b of $("topics").children) b.setAttribute("aria-pressed", b.dataset.topic === topic);
    if (!loaded) return;
    drawnOn = new Date().toDateString();
    const words = plain($("search").value).split(/\s+/).filter(Boolean);
    const found = stories.filter(s => {
      const text = plain(`${s.headline} ${s.summary} ${s.source}`);
      return words.every(w => text.includes(w));
    });
    matches = found.filter(s => topic === "all" || s.topic === topic);
    const days = new Map();
    for (const s of matches.slice(0, shown)) {
      const date = new Date(s.added), label = longDate(date);
      if (!days.has(label)) days.set(label, { date, cards: [] });
      days.get(label).cards.push(card(s, label));
    }
    $("feed").replaceChildren(...[...days].map(([label, { date, cards }]) =>
      el("section", "day", el("h2", "", dayName(date), el("small", "", label.replace(`, ${new Date().getFullYear()}`, ""))), el("div", "", ...cards))));
    if (!words.length) $("feed").querySelector("article")?.classList.add("first");
    $("more").hidden = matches.length <= shown;
    $("message").textContent = matches.length ? ""
      : words.length ? "No stories match. Try another topic or search word."
      : stories.length ? "No stories on this topic yet."
      : "No stories yet. The first ones appear after the next check.";
    for (const b of $("topics").children) {
      const id = b.dataset.topic;
      b.querySelector("b").textContent = found.filter(s => id === "all" || s.topic === id).length;
    }
    const kept = new Set(matches), first = cells.indexOf(matches[0]);
    crystal.show(cells.map(s => ({ on: kept.has(s), fresh: some() && fresh.has(s), topic: s.topic })), first);
    chosen(first, false);
    if (!checked) return;
    const edged = some() && matches.some(s => fresh.has(s));
    $("fresh").textContent = fresh.size ? `${fresh.size} new ${fresh.size === 1 ? "story" : "stories"}${edged ? ", edged in white" : ""}` : "No new stories";
  };

  for (const [id, name] of Object.entries(TOPICS)) {
    const button = el("button", id, el("span", "long", name), el("span", "short", SHORT[id]), el("b", "", ""));
    button.type = "button";
    button.dataset.topic = id;
    button.setAttribute("aria-label", name);
    button.onclick = () => {
      choose(id);
      shown = PAGE;
      draw();
    };
    $("topics").append(button);
  }
  addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    topic = TOPICS[id] ? id : "all";
    shown = PAGE;
    draw();
  });
  // Left open overnight: "Today" has to move on.
  const newDay = () => { if (!document.hidden && drawnOn && drawnOn !== new Date().toDateString()) draw(); };
  document.addEventListener("visibilitychange", newDay);
  setInterval(newDay, 60000);
  $("search").oninput = () => { shown = PAGE; draw(); };
  $("more").onclick = () => { shown += PAGE; draw(); };

  const getJson = async file => {
    const response = await fetch(`data/${file}`, { cache: "no-cache" });
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response.json();
  };
  const status = getJson("status.json").catch(error => { console.error(error); return {}; });
  status.then(({ last_checked }) => {
    if (!last_checked) return;
    const when = new Date(last_checked).toLocaleString(undefined, { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
    $("checked").textContent = `Last checked ${when}`;
  });
  Promise.all([getJson("news.json"), status]).then(([news, { last_checked, added }]) => {
    stories = news;
    loaded = true;
    cells = [...stories].sort((a, b) => a.added < b.added ? -1 : a.added > b.added ? 1 : stories.indexOf(b) - stories.indexOf(a));
    // New means added by the last check, which takes far less than six hours.
    const recent = s => Math.abs(new Date(last_checked) - new Date(s.added)) < 6 * 36e5;
    fresh = new Set(added && last_checked ? cells.slice(-added).filter(recent) : []);
    checked = Boolean(last_checked);
    draw();
  }).catch(error => {
    console.error(error);
    $("message").textContent = "The stories could not be loaded. Please refresh the page.";
  });
}