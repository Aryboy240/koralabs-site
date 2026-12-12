// Privacy gate + atomic write of stats.json (temp file, then rename). Also removes covers that are no
// longer listed. If the data folder isn't mounted yet, nothing is written and the JSON is returned instead.
const fs = require('fs');
const path = require('path');
const S = $('Settings').first().json;
const { stats, covers } = $input.first().json;
const text = JSON.stringify(stats, null, 1);
// Third-party headlines (and the model's summary of them) may quote company figures; my own data may not.
const own = JSON.stringify({ ...stats, markets: stats.markets && { ...stats.markets, news: undefined, summary: undefined } });

const leaks = [
  [/X-Plex-Token|plex\.tv\/|:32400|token=/i, 'Plex token or URL'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/, 'IP address'],
  [/localhost|host\.docker\.internal|\.local\b|\.lan\b/i, 'internal hostname'],
  [/\b[a-z0-9-]+\.koralabs\.uk\b/i, 'koralabs.uk subdomain'],
  [/\bCVs?\b/, 'the word CV'],
  [/api[_-]?key|bearer\s/i, 'credential-like text']
].filter(([re]) => re.test(text)).map(([, what]) => what);
if (/[£$€]\s?\d/.test(own)) leaks.push('money amount');
const mk = stats.markets;
if (mk) {
  const allowed = new Set(['ticker', 'name', 'type', 'weightPct', 'sinceBoughtPct', 'todayPct', 'spark']);
  for (const h of mk.holdings || []) for (const k of Object.keys(h)) if (!allowed.has(k)) leaks.push('unexpected holdings field ' + k);
}
if (leaks.length) throw new Error('Refusing to publish stats.json: ' + leaks.join(', '));

if (!fs.existsSync(S.OUT_DIR)) {
  return [{ json: { written: false, reason: S.OUT_DIR + ' is not mounted in the n8n container yet (dry run)', bytes: text.length, stats } }];
}
const file = path.join(S.OUT_DIR, 'stats.json');
const tmp = file + '.tmp';
fs.writeFileSync(tmp, text);
fs.renameSync(tmp, file);

// Remove covers for shows that are no longer listed
const dir = path.join(S.OUT_DIR, 'covers');
const removed = [];
if (fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir)) {
    const m = f.match(/^([a-z0-9-]+)\.jpg$/);
    if (m && !covers[m[1]]) { fs.unlinkSync(path.join(dir, f)); removed.push(f); }
  }
}
return [{ json: { written: true, bytes: text.length, updatedAt: stats.updatedAt, blocks: Object.keys(stats), coversRemoved: removed } }];
