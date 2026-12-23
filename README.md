# koralabs.uk

Source for [koralabs.uk](https://koralabs.uk), my personal site: things I've built, the homelab that runs them, and live stats from what I'm watching, listening to and holding.

It's a static Astro site with no framework shipped to the browser. A self-hosted n8n workflow refreshes the live stats every 15 minutes by writing one JSON file next to it.

![The home page: a starfield hero with the page planets orbiting the KL logo](docs/screenshots/home.webp)

## Screenshots

| | |
|---|---|
| ![Projects: numbered planets jump to each project](docs/screenshots/projects.webp) | ![Homelab: a draggable map of every self-hosted service](docs/screenshots/homelab.webp) |
| ![Anime: now watching, this month's stats and the episode river](docs/screenshots/anime.webp) | ![Anime Hall of fame: my favourite shows as bubbles](docs/screenshots/anime-hall.webp) |
| ![Music: the record player and month stats](docs/screenshots/music.webp) | ![Music: most played artists with a bio panel](docs/screenshots/music-artists.webp) |
| ![Markets: holdings as planets sized by weight](docs/screenshots/markets.webp) | ![About: a 3D ring of cards](docs/screenshots/about.webp) |

## Pages

| Page | What's on it | Live data |
|---|---|---|
| Home | Hero, planet navigation, project stream, live strip | now watching / listening, containers up |
| Projects | Five project chapters plus a GitHub repo grid (fetched at build time) | |
| Homelab | Draggable map of every self-hosted service, with status | container status and uptime, CPU, storage |
| Anime | Now watching, this month's episodes, all-time hall of fame | Plex history, ratings and posters |
| Music | Vinyl player, top tracks and artists this month | Plex music history, album art, artist photos and bios |
| Markets | Holdings as a galaxy of planets, index "tide", news wire, a compound-growth calculator | percentages only, end-of-day prices |
| About | 3D ring of cards | now watching / listening |

## Stack

- **Astro 7** with view transitions, content collections and plain CSS (no framework CSS)
- **Two WebGL effects** from [React Bits](https://reactbits.dev): a starfield behind the home hero that warps when you click, and the Meta Balls on the Anime page. They draw in a web worker, on a tiny stand-in for React (`app/src/fx/`), so the page itself does no work per frame. They only load on larger screens with motion allowed, and start after first interaction
- **TypeScript** throughout
- **n8n** for the live data: Plex, a read-only Docker API, Trading 212 (read-only), TradingView, BBC / FT RSS and a local LLM via Ollama for neutral market notes
- **Nginx** in a read-only container behind a reverse proxy and Cloudflare

## Repo layout

```text
app/                 the Astro site
  src/pages/         one file per page
  src/components/    shared pieces (hero title, corner planets, cursor, background…)
  src/scripts/       client-side behaviour for each page + shared effects
  src/content/       project write-ups and home page copy (Markdown)
  src/data/          hand-edited JSON: About cards, homelab map, links, holdings notes
  scripts/           stats validator, React Bits fetcher, icon + screenshot helpers
data/                live data contract: JSON Schema, docs and a sample (the real stats.json is not committed)
n8n/koralabs-stats/  source of the n8n workflow's Code nodes + a generator for the SDK file
deploy/              docker compose, nginx config and the deploy guide
koralabs-site-handoff/design-reference/   the original page mockups
```

## Running it locally

```sh
cd app
npm ci
npm run fetch:bits   # downloads the React Bits components (not redistributed here, see below)
npm run dev          # http://localhost:4321
```

Without a real `data/stats.json`, the dev server serves `data/stats.sample.json` (the Markets page shows a "sample data" badge). Add `?stale` to any URL to see the "last synced" fallback.

Other commands (from `app/`):

```sh
npm run build          # static build -> app/dist
npx astro check        # type check
npm run check:stats    # validate data/stats.json against the schema + privacy rules
```

## Live data

Everything the site reads at runtime is one file, `/data/stats.json`, plus poster thumbnails in `/data/covers/`. The shape is defined in [`data/stats.schema.json`](data/stats.schema.json) and explained in [`data/SCHEMA.md`](data/SCHEMA.md).

The file is public, so the workflow and the validator both refuse to publish tokens, IPs, internal hostnames or money amounts. Markets data is percentages only. Every block is optional: if a source is down, that section quietly hides instead of showing zeros.

## Deploying

See [`deploy/DEPLOY.md`](deploy/DEPLOY.md): build, `docker compose up -d` in `deploy/`, mount `data/` into n8n, add a proxy host, and a Cloudflare rule to bypass caching for `/data/*`.

### Updating the live site

On the server, local git hooks (`.git/hooks/post-commit` and `post-merge`, not part of this repo) rebuild the site whenever a commit or pull touches `app/`. They build into `app/dist-next` and only swap it into `app/dist` (which nginx serves) if the build succeeds, so a broken build never takes the site down. Don't run `npm run build` by hand: it writes straight into the live folder.

Normal changes, from the repo root:

```powershell
git add app
git commit -m "What changed"
git push origin main    # only updates GitHub; the site is already live after the commit
```

The commit prints `koralabs: rebuilding site...`, takes about a minute, then `built and published (N pages)`. Hard refresh (Ctrl+F5) to see it.

Changes to files git ignores don't make a commit, so the hook never runs. Run its script directly instead, from the repo root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .git\hooks\rebuild-site.ps1
Get-Content .git\hooks\rebuild-site.log -Tail 1
```

The script prints nothing; the log line says `built and published` or `BUILD FAILED, live site unchanged` (use `-Tail 20` for the error).

If builds start failing with errors like `Tsconfig not found astro/tsconfigs/strict`, `app/node_modules` is broken. Stop the dev server first (it locks those files, which is what makes `npm ci` fail with permission errors), then run `npm ci` in `app/` and rebuild.

## React Bits licence

The two WebGL effects (Galaxy and Meta Balls) are from React Bits, licensed MIT + Commons Clause. That allows using them in a site like this, but not redistributing the components themselves, so they're not in this repo. `npm run fetch:bits` downloads them into `app/src/components/bits/` with their licence header.

## Icons

Service logos on the Homelab page are from [Simple Icons](https://simpleicons.org) (CC0). Prowlarr, Lidarr, FlareSolverr, beets, slskd and the globe are simple line icons drawn for this site.

## Licence

No open-source licence yet, so all rights are reserved. You’re welcome to read it and learn from it.
