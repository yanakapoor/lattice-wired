# Lattice Wired

A news site for scientific foundation models, AI research models and AI-driven materials discovery. GitHub runs it twice a day: it reads the sources, has Claude choose and summarize what is new, and publishes the site. If nothing is new, nothing is posted.

## Set up

1. **Add the Claude key.** Create an API key in the [Claude Console](https://platform.claude.com). In this repository, open **Settings > Secrets and variables > Actions > New repository secret**. Name it `ANTHROPIC_API_KEY`, paste the key and save.
2. **Turn on the site.** Open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. **Run it once.** Open **Actions > Update news > Run workflow**.

## Change things

| To change | Edit |
|---|---|
| Sources, Claude model, limits | `scanner/config.py` |
| What counts as news, writing style | `SYSTEM` in `scanner/scan.py` |
| Times of day | `cron` in `.github/workflows/update.yml` |
| Look and wording of the site | `site/` |

To remove a story, delete its block from `site/data/news.json`. It will not come back while it is remembered in `data/seen.json` (120 days).

## Limits on Claude use

Visitors never use Claude: the public site is finished pages. Only a scan does, and only the schedule or someone with write access can start one. `scanner/config.py` caps each day at 4 scans, and each scan at 5 web searches and 160 candidate items.

## If something goes wrong

Open **Actions** and click the latest run. Its summary lists the stories added, any source that could not be read and how much Claude was used. A failed run is retried at the next scheduled time.

## Run it on a computer

Needs Python 3.10 or newer.

```
pip install -r requirements.txt
python -m unittest discover scanner
python scanner/scan.py --collect-only
```
