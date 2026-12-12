// Saves downloaded posters as covers/<slug>.jpg on my own site and records each poster version.
const fs = require('fs');
const path = require('path');
const S = $('Settings').first().json;
const dir = path.join(S.OUT_DIR, 'covers');
const stateDir = path.join(S.OUT_DIR, 'state');
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(stateDir, { recursive: true });
const manifestFile = path.join(stateDir, 'covers.json');
let manifest = {};
try { manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch (e) {}
const saved = [];
const failed = [];
const plan = $('Plan covers').all();
const items = $input.all();
for (let i = 0; i < items.length; i++) {
  const p = plan[i] && plan[i].json;
  if (!p || !/^[a-z0-9-]+$/.test(p.slug)) continue;
  try {
    if (!items[i].binary || !items[i].binary.data) throw new Error('no image');
    const buf = await this.helpers.getBinaryDataBuffer(i, 'data');
    if (!buf || buf.length < 500 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('not a JPEG');
    const file = path.join(dir, p.slug + '.jpg');
    fs.writeFileSync(file + '.tmp', buf);
    fs.renameSync(file + '.tmp', file);
    manifest[p.slug] = p.thumb;
    saved.push(p.slug);
  } catch (e) { failed.push(p.slug + ': ' + e.message); }
}
// forget versions of covers that no longer exist
for (const slug of Object.keys(manifest)) if (!fs.existsSync(path.join(dir, slug + '.jpg'))) delete manifest[slug];
fs.writeFileSync(manifestFile + '.tmp', JSON.stringify(manifest));
fs.renameSync(manifestFile + '.tmp', manifestFile);
return [{ json: { saved, failed } }];
