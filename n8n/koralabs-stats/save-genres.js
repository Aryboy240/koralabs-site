// Records whether each looked-up title is animated (Plex genre Animation or Anime) in state/review-genres.json.
// A failed lookup is left out, so it is tried again next run.
const fs = require('fs');
const path = require('path');
const S = $('Settings').first().json;
const file = path.join(S.OUT_DIR, 'state', 'review-genres.json');
let animated = {};
try { animated = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
const plan = $('Plan review genres').all();
let saved = 0;
$input.all().forEach((item, i) => {
  const id = plan[i] && plan[i].json.id;
  const r = item.json;
  if (!id) return;
  if (r.statusCode === 404) { animated[id] = false; saved++; return; }
  const m = r.statusCode === 200 && r.body && r.body.MediaContainer && (r.body.MediaContainer.Metadata || [])[0];
  if (!m) return;
  animated[id] = (m.Genre || []).some(g => /^(animation|anime)$/i.test(String(g.tag || '')));
  saved++;
});
if (saved) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(animated));
  fs.renameSync(file + '.tmp', file);
}
return [{ json: { saved, known: Object.keys(animated).length } }];
