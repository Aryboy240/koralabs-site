// Previous stats.json, the private markets cache and the covers manifest (all optional).
const fs = require('fs');
const path = require('path');
const S = $('Settings').first().json;
const read = f => { try { return JSON.parse(fs.readFileSync(path.join(S.OUT_DIR, f), 'utf8')); } catch (e) { return null; } };
return [{ json: {
  outDirExists: fs.existsSync(S.OUT_DIR),
  previous: read('stats.json'),
  marketsCache: read('state/markets.json'),
  coverManifest: read('state/covers.json') || {}
} }];
