# n8n workflow: koralabs.uk live stats

Source for the n8n workflow **"koralabs.uk live stats"**. The live copy in n8n is the one that runs; this folder is the readable, versioned source of its Code nodes.

- `*.js`: one file per Code node (same names as on the canvas).
- `build.mjs`: regenerates `workflow.ts` (n8n Workflow SDK, not committed) from those files: `node build.mjs`.
- Credentials are referenced by n8n credential id only. Copy `credentials.example.json` to `credentials.local.json` (not committed) and fill in your ids. No secrets live here.

## What it does

| Trigger | Steps | Output |
|---|---|---|
| Every 15 minutes | Plex sessions / anime + music history this month / anime library / new albums / durations / host CPU → Docker containers via `docker-socket-proxy` → Ollama health → **Build stats** → **Write stats.json** (privacy gate, temp file + rename) | `/koralabs-data/stats.json` (public) |
| ↳ covers branch | **Plan covers** (new or changed posters only) → download via Plex's photo transcoder (300×450) → **Save covers** | `/koralabs-data/covers/<slug>.jpg` (public), `/koralabs-data/state/covers.json` (private manifest). Covers no longer listed are deleted by Write stats.json |
| Weeknights 21:50 (Europe/London) | Trading 212 portfolio → TradingView scanner (moves, sparklines, indices, GBP/USD; T212 tickers mapped, overrides in `TICKER_MAP`) → BBC Business + FT Markets/Companies RSS + Finnhub (direct links only) → gemma4 summary + takes → unload model | `/koralabs-data/state/markets.json` (private); the 15-minute run copies it into stats.json |

Privacy: holdings leave the prices node as percentages only; any failure there passes on just the error message, never the portfolio. Write stats.json refuses to publish tokens, IPs, internal hostnames, subdomains, the word "CV" or money amounts in my own data.

## Before enabling

1. Mount the data folder into n8n (see `deploy/DEPLOY.md` §3). Until then every run is a dry run that returns the JSON instead of writing.
2. Start `docker-socket-proxy` (`deploy/docker-compose.yml`). Until then the homelab block is left out.
3. Check `CONTAINERS` in **Settings** matches your real container names / aliases.
