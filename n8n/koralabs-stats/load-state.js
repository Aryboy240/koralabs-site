// Previous stats.json, the private markets cache, the covers manifest and the host disk report (all optional).
const fs = require('fs');
const path = require('path');
const S = $('Settings').first().json;
const read = f => { try { return JSON.parse(fs.readFileSync(path.join(S.OUT_DIR, f), 'utf8')); } catch (e) { return null; } };
return [{ json: {
  outDirExists: fs.existsSync(S.OUT_DIR),
  previous: read('stats.json'),
  marketsCache: read('state/markets.json'),
  coverManifest: read('state/covers.json') || {},
  // written every 15 min by a host scheduled task; private (nginx 404s it)
  hostDisk: read('host-disk.json'),
  // my Plex reviews + backfill cursor (private)
  reviewsCache: read('state/reviews.json')
} }];
