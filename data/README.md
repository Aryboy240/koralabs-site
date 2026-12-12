# data/

Served by Nginx at `/data/`. n8n writes `stats.json` here (write temp file, then rename).

- `SCHEMA.md`: what every field is for and where n8n should get it (Plex, Docker, Trading212, prices, RSS, local model). **Start here when building the workflow.**
- `stats.schema.json`: the machine-readable schema (JSON Schema 2020-12). Unknown keys are rejected.
- `stats.sample.json`: a complete example. The dev server serves it at `/data/stats.json` when no real `stats.json` exists, with `updatedAt` rewritten to "now". Add `?stale` to a page URL to test the stale state.
- Validate before publishing: `cd app && npm run check:stats` (or `npm run check:stats -- path/to/file.json`). Exits non-zero on schema errors or privacy leaks (tokens, IPs, hostnames, money amounts, the word "CV").
- `covers/`: cover thumbnails saved by n8n (`/data/covers/<id>.jpg`). Never hotlink Plex, never put the Plex token in a URL.
