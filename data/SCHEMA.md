# `data/stats.json` — what the site needs and where n8n gets it

Machine-readable schema: [`stats.schema.json`](stats.schema.json) (JSON Schema 2020-12). Full example: [`stats.sample.json`](stats.sample.json).
Check a file before publishing it: `cd app && npm run check:stats` (validates `../data/stats.json`, or pass a path).

**Rules for the whole file (it's public):**
- No tokens, API keys, internal URLs, hostnames, IPs, ports, container image tags or versions.
- Cover art: save thumbnails to `data/covers/<id>.jpg` and reference `/data/covers/<id>.jpg`. Never a Plex URL.
- Markets: **percentages only**. No quantities, prices, values, cash, balances, contributions or account names. The validator rejects unknown keys, so stray fields can't slip through.
- Write atomically: write `stats.json.tmp`, then rename it over `stats.json`.
- Times are ISO 8601 UTC (`2026-12-11T21:00:00Z`).

Every top-level block except `updatedAt` is optional: if one source fails, leave that block out (or keep the previous run's copy) rather than writing zeros. The site hides what's missing.

## Blocks

| Block | Used on | Refresh | Source |
|---|---|---|---|
| `updatedAt` | everywhere ("Last synced …"; >2h old hides live bits) | every run | n8n run time |
| `now.watching` | Home live strip, Anime orb + ring, About card | 15 min | Plex `/status/sessions` (anime library), else latest history item |
| `now.listening` | Home live strip, Music vinyl | 15 min | Plex sessions (music library), else latest history. `playing: true` only for a live session |
| `anime` | Anime page | 15 min | Plex history + library (see below) |
| `music` | Music page, About "On repeat" card | 15 min | Plex music history; `month.newAlbums` from Lidarr |
| `homelab` | Homelab page, Home "lab" | 15 min | Docker (read-only), Plex host CPU, `host-disk.json` |
| `markets` | Markets page | once each evening after the markets close (and maybe midday) | Trading212 + an end-of-day price source + RSS + local model |

### anime
- `month.episodes` / `month.hours`: history filtered to the anime library and my account, `viewedAt` ≥ 1st of this month; hours = sum of episode durations.
- `recent`: same history, newest first, de-duplicated per show (keep its latest episode).
- `top`: anime shows with `userRating`, sort rating desc then title A–Z, keep 6–12. Optional `genres`, `episodes` (leafCount), `finishedAt` (lastViewedAt) show in the Hall of fame panel.
- `finishedThisYear`: shows where `viewedLeafCount == leafCount` and `lastViewedAt` is this year.
- `avgRating`: mean of `userRating` across rated anime (0–10).
- `now.watching.watched/total`: viewed vs total episodes in the current season.
- `reviews`: my reviews from the Plex community feed (`community.plex.tv/api`, GraphQL `activityFeed(types: [REVIEW])`, same Plex token). The feed also carries friends' reviews: keep only mine (`PLEX_USERNAME`), newest first, max 400. Anime-library shows use their library poster; anything else uses the poster URL from the feed (`images.coverPoster`, TMDB / Plex image hosts only), downloaded through Plex into `covers/rv-<slug>.jpg`. Cached privately in `state/reviews.json`; older pages are backfilled one per run. `rating` is Plex stars ×2. Text is published as written; a review that would trip the privacy gate is skipped.
- `top[].review`: the text of my review of that show, if any.

### music
- `topTracks` (max 10) / `topArtists` (max 8): count plays this month from music history.
- `month`: total plays, hours (sum of track durations), distinct artists, and albums Lidarr added this month.

### homelab
- `services[].id` must be one of the ids in `app/src/data/homelab.json`: `nginx, site, pihole, immich, n8n, ollama, flaresolverr, prowlarr, sonarr, radarr, plex, lidarr, beets, slskd, spotify-to-plex, ddns, docker-proxy, byparr, waha, seerr, miku, deunhealth` (`web` and `cloudflare` are always-on edge nodes with no status). Map container names to these ids and drop everything else.
- `status`: `running`, `stopped`, or `unhealthy` (Docker health check failing). `upSince`: container start time.
- Ollama runs natively, not in Docker: report it from its own health check, or leave it out.
- `containersUp/Total` and `uptimeDays` (longest-running container) from the read-only `docker-socket-proxy`. `cpuPct` and `ramPct` come from Plex's `/statistics/resources` (host CPU and memory use) and are optional. `storagePct` comes from `data/host-disk.json`, which a scheduled task on the host writes every 15 min (`{updatedAt, storagePct, totalTB, drives[]}`; private, never served). n8n copies only `storagePct` (rounded) and skips it if that file's `updatedAt` is over an hour old. The site hides whichever is missing. Never expose the Docker socket to the site container.
- Plex and Ollama run natively, so their status comes from whether they answer, not from Docker.

### markets (Trading212 + prices)

Trading212's API covers what I hold; it doesn't give daily moves or price history, so a free end-of-day price source fills those in. Keep every key in n8n credentials.

| Field | How to get it |
|---|---|
| `holdings[].ticker` | T212 portfolio ticker with the exchange suffix stripped (`AAPL_US_EQ` → `AAPL`, `VUAGl_EQ` → `VUAG`) |
| `holdings[].name`, `type` | T212 instruments metadata: `name`; type `ETF` → `index` (or `other` if it isn't an index tracker), `STOCK` → `stock`, anything else → `other`. `app/src/data/holdings.json` can override either per ticker |
| `holdings[].weightPct` | position value ÷ total invested value × 100. Convert each position to the account currency first (LSE prices are often in pence, GBX ÷ 100; USD/EUR via the day's FX rate) |
| `holdings[].sinceBoughtPct` | position return including FX: (P&L + FX P&L) ÷ cost basis × 100. Do this in n8n; buy prices never go into the site or this file |
| `portfolioPct` | whole-account return: total P&L ÷ total invested × 100 |
| `holdings[].todayPct`, `spark` | from the price source: last close vs previous close; `spark` = ~weekly closes over a year, **rescaled so the first point is 100** |
| `indices[]` | FTSE 100, S&P 500, a global all-cap tracker: `todayPct` from closes; `volatility` = (high − low) ÷ previous close ÷ 0.03, capped at 1 |
| `tape[]` | extras such as GBP/USD % move |
| `pricesAsOf` | the trading date of those closes |
| `summary` | local model (Ollama), 2 lines: what moved and the likely reason. Prompt it to summarise, never recommend |
| `news[]` | RSS / free news API, filtered to my tickers + indices, de-duplicated, max 8. Headline + link + the model's one-line `take` only; never article text or images. `inPortfolio` = mentions a ticker I hold |

> Check the exact T212 field names (`ppl`, `fxPpl`, `averagePrice`, `currentPrice`, instrument `type`, cash `invested`) against the Trading212 API docs when building the workflow; the maths above is what the site expects regardless of field names.

**On the site:** the 8 largest holdings become planets (size = weight); the rest fold into one "Everything else" planet. Clicking a planet shows type, name + ticker, weight %, % since bought, % today (arrow + lightness, never red/green), the sparkline, and "Why I hold it" from `app/src/data/holdings.json`.
