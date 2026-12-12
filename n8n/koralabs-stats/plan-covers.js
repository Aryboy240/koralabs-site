// Which covers (show posters, album art, artist photos) need (re)downloading: new shows, or a changed poster (Plex's thumb path changes with it).
const fs = require('fs');
const path = require('path');
const S = $('Settings').first().json;
const manifest = $('Load state').first().json.coverManifest || {};
const { covers } = $('Build stats').first().json;
if (!$('Load state').first().json.outDirExists) return [];
const out = [];
for (const [slug, c] of Object.entries(covers)) {
  const exists = fs.existsSync(path.join(S.OUT_DIR, 'covers', slug + '.jpg'));
  if (exists && manifest[slug] === c.thumb) continue;
  out.push({ json: {
    slug,
    thumb: c.thumb,
    url: S.PLEX + '/photo/:/transcode?width=' + (c.w || 300) + '&height=' + (c.h || 450) + '&minSize=1&upscale=1&format=jpeg&url=' + encodeURIComponent(c.thumb)
  } });
}
return out.slice(0, 60);
