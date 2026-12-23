// @ts-check
import { defineConfig } from 'astro/config';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
const reactShim = fileURLToPath(new URL('./src/fx/react-shim.ts', import.meta.url));

/**
 * Dev only: serve ../data at /data, like Nginx does in production.
 * Falls back to stats.sample.json (with updatedAt = now) when n8n hasn't written stats.json.
 * @returns {import('vite').Plugin}
 */
function serveData() {
  return {
    name: 'koralabs-serve-data',
    configureServer(server) {
      server.middlewares.use('/data', async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://x');
        const rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
        let file = path.join(dataDir, rel);
        if (!file.startsWith(dataDir)) return next();
        let sample = false;
        if (rel === 'stats.json' && !existsSync(file)) {
          file = path.join(dataDir, 'stats.sample.json');
          sample = true;
        }
        if (!existsSync(file)) return next();
        let body = await readFile(file);
        if (sample) {
          const json = JSON.parse(body.toString('utf8'));
          json.updatedAt = new Date().toISOString();
          body = Buffer.from(JSON.stringify(json));
        }
        const ext = path.extname(file);
        res.setHeader('Content-Type', ext === '.json' ? 'application/json' : ext === '.jpg' ? 'image/jpeg' : 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(body);
      });
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site: 'https://koralabs.uk',
  prefetch: { defaultStrategy: 'hover' },
  devToolbar: { enabled: false },
  vite: {
    plugins: [serveData()],
    // the React Bits effects run in a worker on a tiny stand-in, so no React runtime is shipped
    resolve: { alias: [{ find: /^react(\/jsx(-dev)?-runtime)?$/, replacement: reactShim }] },
    worker: { format: 'es' },
  },
});
