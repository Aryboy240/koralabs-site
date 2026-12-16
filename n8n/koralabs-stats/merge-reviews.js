// Keeps my own reviews from the feed (it also carries friends' reviews, which are dropped here and never published),
// merges them into the private cache state/reviews.json, and advances the backfill cursor.
const fs = require('fs');
const path = require('path');
const S = $('Settings').first().json;
const ls = $('Load state').first().json;
const cache = Object.assign({ reviews: [], cursor: null, backfillDone: false }, ls.reviewsCache || {});
// v2 added posters, v3 Plex ids (for the genre check): walk the history once more so older cached reviews pick them up
if (cache.v !== 3) { cache.v = 3; cache.cursor = null; cache.backfillDone = false; }
const plan = $('Plan reviews').all().map(i => i.json);
const res = $input.all().map(i => i.json);
const byKey = {};
for (const r of cache.reviews || []) byKey[r.date + '|' + r.show] = r;
let fetched = 0;
res.forEach((r, i) => {
  const f = r && r.statusCode === 200 && r.body && r.body.data && r.body.data.activityFeed;
  if (!f) return;
  fetched++;
  for (const n of f.nodes || []) {
    if (!n || !n.userV2 || String(n.userV2.username).toLowerCase() !== S.PLEX_USERNAME || !n.message || !n.metadataItem) continue;
    byKey[n.date + '|' + n.metadataItem.title] = {
      date: n.date, show: n.metadataItem.title, type: n.metadataItem.type, id: n.metadataItem.id || null,
      rating: typeof n.rating === 'number' ? n.rating : null, spoilers: !!n.hasSpoilers, text: String(n.message),
      poster: (n.metadataItem.images && n.metadataItem.images.coverPoster) || null
    };
  }
  const kind = plan[i] && plan[i].kind;
  if (kind === 'latest' && !cache.cursor) cache.cursor = f.pageInfo.endCursor;
  if (kind === 'older') cache.cursor = f.pageInfo.endCursor;
  // no more pages behind this one: the whole history has been seen
  if (!f.pageInfo.hasNextPage) cache.backfillDone = true;
});
cache.reviews = Object.values(byKey).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 500);
if (fetched && ls.outDirExists) {
  const dir = path.join(S.OUT_DIR, 'state');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'reviews.json');
  fs.writeFileSync(file + '.tmp', JSON.stringify(cache));
  fs.renameSync(file + '.tmp', file);
}
// Only animation reaches the page: titles in my anime library, or anything Plex tags Animation/Anime
// (id -> true/false in state/review-genres.json, filled in by the Review genres branch). A title not checked yet
// waits for its lookup, so live action never shows, even briefly.
let animated = {};
try { animated = JSON.parse(fs.readFileSync(path.join(S.OUT_DIR, 'state', 'review-genres.json'), 'utf8')); } catch (e) {}
const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const lib = $('Plex anime shows').first().json;
const library = new Set(((lib && lib.statusCode === 200 && lib.body && lib.body.MediaContainer && lib.body.MediaContainer.Metadata) || []).map(sh => norm(sh.title)));
const shown = cache.reviews.filter(r => library.has(norm(String(r.show || '').replace(/\s*\(\d{4}\)\s*$/, ''))) || (r.id && animated[r.id] === true));
return [{ json: { reviews: shown, all: cache.reviews, animated, fetched, backfillDone: cache.backfillDone } }];
