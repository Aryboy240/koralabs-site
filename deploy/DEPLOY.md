# Deploying koralabs.uk

The site is static (Astro build) and served by a small read-only Nginx container behind an existing reverse proxy. Live stats are written into `data/` by an n8n workflow (see `n8n/koralabs-stats/`).

Paths below are relative to the repo root unless noted. `<repo>` means wherever this repo is checked out on the server.

## 1. Build the site

```sh
cd app
npm ci
npm run fetch:bits      # React Bits source is kept out of git
npm run build           # -> app/dist
```

Rebuild after any content change. The container serves `app/dist` read-only, so a rebuild goes live straight away (no restart).

## 2. Start the containers

`deploy/docker-compose.yml` defines:

| Container | What | Ports |
|---|---|---|
| `koralabs-site` | `nginx:1.27-alpine`, serves `app/dist` at `/`, `data/stats.json` + `data/covers/*` at `/data/`, everything else in `data/` → 404. Read-only filesystem. Config: `deploy/nginx.conf` | none published (the reverse proxy reaches it as `koralabs-site:80`) |
| `docker-socket-proxy` | `tecnativa/docker-socket-proxy`, **read-only** Docker API for n8n: containers + info only, `POST=0`, everything else off | none published (n8n reaches it as `docker-socket-proxy:2375`) |

Both join the external Docker network your reverse proxy and n8n already use. Set its name in `deploy/.env` (not committed):

```sh
PROXY_NETWORK=<your shared docker network>
```

```sh
cd deploy
docker compose up -d
docker exec koralabs-site nginx -t     # config check
```

Caching (from `nginx.conf`): `/_astro/*` 1 year immutable; pages `no-cache`; `/data/stats.json` `no-cache`; covers 1 day.

## 3. n8n: mount the data folder

In n8n's compose file, add one volume and recreate the n8n container:

```diff
     volumes:
       - n8n_data:/home/node/.n8n
+      - <repo>/data:/koralabs-data
```

Workflows and credentials live in the `n8n_data` volume and are kept. The stats workflow writes `/koralabs-data/stats.json` (temp file + rename) and `/koralabs-data/covers/*.jpg`. n8n needs `NODE_FUNCTION_ALLOW_BUILTIN=fs,path,crypto`.

## 4. Reverse proxy (Nginx Proxy Manager)

Add a Proxy Host:

- **Domain names:** `koralabs.uk`
- **Scheme:** `http` · **Forward hostname:** `koralabs-site` · **Forward port:** `80`
- Cache assets: off (the site sets its own cache headers) · Block common exploits: on · Websockets: not needed
- **SSL:** a certificate covering `koralabs.uk`, with Force SSL / HTTP/2 / HSTS

`www`: add a **Redirection Host** `www.koralabs.uk` → `https://koralabs.uk` (301, preserve path).

## 5. Cloudflare

DNS: `koralabs.uk` is a proxied record pointing at the reverse proxy. No tunnel is used.

Cache rule (Caching → Cache Rules → Create):

- **Name:** bypass live data
- **When:** URI Path starts with `/data/` AND Hostname equals `koralabs.uk`
- **Then:** Bypass cache

Optional second rule: `/_astro/*` → Eligible for cache, Edge TTL 1 month (files are content-hashed).

## 6. Check after go-live

```sh
curl -I https://koralabs.uk/                 # 200, Cache-Control: no-cache
curl -I https://koralabs.uk/data/stats.json  # 200, Cache-Control: no-cache, cf-cache-status: BYPASS/DYNAMIC
curl -I https://koralabs.uk/data/stats.schema.json   # 404 (not public)
curl -I https://koralabs.uk/nope             # 404 page
```
