// Shapes everything into stats.json (see data/SCHEMA.md). Any source that failed is left out.
const S = $('Settings').first().json;
const state = $('Load state').first().json;
const ok = r => r && r.statusCode === 200 && r.body && r.body.MediaContainer;
const meta = r => (ok(r) && r.body.MediaContainer.Metadata) || [];
const iso = sec => new Date(Number(sec) * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
const round = (n, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;
const clean = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 200);
const slugify = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'cover';

const sessionsRes = $('Plex sessions').first().json;
const sessions = meta(sessionsRes);
const animeHist = meta($('Plex anime history').first().json).filter(h => Number(h.accountID ?? S.ACCOUNT_ID) === S.ACCOUNT_ID);
const showsRes = $('Plex anime shows').first().json;
const shows = meta(showsRes);
const musicHist = meta($('Plex music history').first().json).filter(h => Number(h.accountID ?? S.ACCOUNT_ID) === S.ACCOUNT_ID);
const albumsRes = $('Plex music albums').first().json;
const albums = meta(albumsRes);
const details = {};
for (const m of meta($('Plex metadata batch').first().json)) details[String(m.ratingKey)] = m;

const out = { updatedAt: S.nowIso };

// ---------- covers: one per show, keyed by a slug of the show title ----------
const showByKey = {};
for (const sh of shows) showByKey[String(sh.ratingKey)] = sh;
const covers = {}; // slug -> { thumb }
const usedSlugs = {};
// history items often carry only grandparentKey (/library/metadata/<id>), not grandparentRatingKey
const showKeyOf = h => h.grandparentRatingKey || (String(h.grandparentKey || "").match(/(\d+)$/) || [])[1];
const coverFor = (showKey, title) => {
  const sh = showByKey[String(showKey)];
  const thumb = sh && sh.thumb;
  if (!thumb) return undefined;
  let slug = usedSlugs[String(showKey)];
  if (!slug) {
    slug = slugify(title || sh.title);
    if (Object.values(usedSlugs).includes(slug)) slug = slug + '-' + showKey;
    usedSlugs[String(showKey)] = slug;
  }
  covers[slug] = { thumb };
  return '/data/covers/' + slug + '.jpg';
};

// ---------- now ----------
const now = {};
const watchSession = sessions.find(s => Number(s.librarySectionID) === S.ANIME_SECTION);
const watchSrc = watchSession || animeHist[0];
if (watchSrc && watchSrc.grandparentTitle) {
  const seasonKey = watchSrc.parentRatingKey || (String(watchSrc.parentKey || '').match(/(\d+)$/) || [])[1];
  const season = details[String(seasonKey)];
  const w = {
    title: clean(watchSrc.grandparentTitle),
    season: Number(watchSrc.parentIndex) || 0,
    episode: Number(watchSrc.index) || 0,
    at: watchSession ? S.nowIso : iso(watchSrc.viewedAt)
  };
  if (season && Number(season.leafCount)) { w.watched = Number(season.viewedLeafCount) || 0; w.total = Number(season.leafCount); }
  const c = coverFor(showKeyOf(watchSrc), watchSrc.grandparentTitle);
  if (c) w.cover = c;
  now.watching = w;
}
const musicSession = sessions.find(s => Number(s.librarySectionID) === S.MUSIC_SECTION);
const listenSrc = musicSession || musicHist[0];
if (listenSrc && listenSrc.title) {
  const l = {
    track: clean(listenSrc.title),
    artist: clean(listenSrc.originalTitle || listenSrc.grandparentTitle),
    at: musicSession ? S.nowIso : iso(listenSrc.viewedAt),
    playing: !!(musicSession && (!musicSession.Player || musicSession.Player.state === 'playing'))
  };
  if (listenSrc.parentTitle) l.album = clean(listenSrc.parentTitle);
  now.listening = l;
}
if (Object.keys(now).length) out.now = now;

// ---------- anime ----------
if (ok(showsRes)) {
  const seen = new Set();
  const recent = [];
  for (const h of animeHist) {
    const k = String(showKeyOf(h) || h.grandparentTitle);
    if (seen.has(k)) continue;
    seen.add(k);
    const r = { title: clean(h.grandparentTitle), season: Number(h.parentIndex) || 0, episode: Number(h.index) || 0, watchedAt: iso(h.viewedAt) };
    const c = coverFor(showKeyOf(h), h.grandparentTitle);
    if (c) r.cover = c;
    recent.push(r);
    if (recent.length >= 40) break;
  }
  const rated = shows.filter(sh => typeof sh.userRating === 'number' && sh.userRating > 0);
  const top = [...rated]
    .sort((a, b) => b.userRating - a.userRating || String(a.title).localeCompare(String(b.title)))
    .slice(0, 12)
    .map(sh => {
      const t = { title: clean(sh.title), rating: round(sh.userRating, 1) };
      // every show in this library is tagged Animation/Anime, so those say nothing
      const genres = (sh.Genre || []).map(g => clean(g.tag).slice(0, 40)).filter(g => g && !/^(animation|anime)$/i.test(g)).slice(0, 4);
      if (genres.length) t.genres = genres;
      if (Number(sh.leafCount)) t.episodes = Number(sh.leafCount);
      if (Number(sh.viewedLeafCount) === Number(sh.leafCount) && sh.lastViewedAt) t.finishedAt = iso(sh.lastViewedAt);
      const c = coverFor(sh.ratingKey, sh.title);
      if (c) t.cover = c;
      return t;
    });
  const ms = animeHist.reduce((a, h) => a + (Number((details[String(h.ratingKey)] || {}).duration) || 0), 0);
  out.anime = {
    month: { episodes: animeHist.length, hours: round(ms / 3.6e6, 1) },
    finishedThisYear: shows.filter(sh => Number(sh.leafCount) > 0 && Number(sh.viewedLeafCount) === Number(sh.leafCount) && Number(sh.lastViewedAt) >= S.yearStart).length,
    avgRating: rated.length ? round(rated.reduce((a, sh) => a + sh.userRating, 0) / rated.length, 1) : 0,
    recent,
    top
  };
}

// ---------- music ----------
if (ok($('Plex music history').first().json)) {
  const byTrack = {};
  const byArtist = {};
  let ms = 0;
  for (const h of musicHist) {
    const artist = clean(h.originalTitle || h.grandparentTitle) || 'Unknown artist';
    const k = String(h.ratingKey);
    byTrack[k] = byTrack[k] || { track: clean(h.title), artist, plays: 0 };
    byTrack[k].plays++;
    byArtist[artist] = (byArtist[artist] || 0) + 1;
    ms += Number((details[k] || {}).duration) || 0;
  }
  out.music = {
    month: {
      plays: musicHist.length,
      hours: round(ms / 3.6e6, 1),
      artists: Object.keys(byArtist).length,
      newAlbums: ok(albumsRes) ? albums.filter(a => Number(a.addedAt) >= S.monthStart).length : 0
    },
    topTracks: Object.values(byTrack).sort((a, b) => b.plays - a.plays || a.track.localeCompare(b.track)).slice(0, 10),
    topArtists: Object.entries(byArtist).map(([artist, plays]) => ({ artist, plays })).sort((a, b) => b.plays - a.plays || a.artist.localeCompare(b.artist)).slice(0, 8)
  };
}

// ---------- homelab ----------
const dockerRes = $('Docker containers').first().json;
if (dockerRes && dockerRes.statusCode === 200 && Array.isArray(dockerRes.body)) {
  const nowMs = Date.now();
  const unit = { second: 1e3, minute: 6e4, hour: 3.6e6, day: 8.64e7, week: 6.048e8, month: 2.592e9, year: 3.1536e10 };
  const upMs = status => {
    const m = String(status || '').match(/^Up (About an?|Less than a|\d+) (second|minute|hour|day|week|month|year)/i);
    if (!m) return 0;
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : 1;
    return n * unit[m[2].toLowerCase()];
  };
  const services = {};
  let maxUp = 0;
  for (const c of dockerRes.body) {
    const names = (c.Names || []).map(n => n.replace(/^\//, '').toLowerCase());
    for (const net of Object.values((c.NetworkSettings && c.NetworkSettings.Networks) || {})) for (const a of net.Aliases || []) names.push(String(a).toLowerCase());
    const up = c.State === 'running' ? upMs(c.Status) : 0;
    maxUp = Math.max(maxUp, up);
    const id = names.map(n => S.CONTAINERS[n]).find(Boolean);
    if (!id || services[id]) continue;
    const status = c.State !== 'running' ? 'stopped' : /\(unhealthy\)/i.test(c.Status || '') ? 'unhealthy' : 'running';
    services[id] = { id, status, upSince: status === 'stopped' || !up ? '' : new Date(nowMs - up).toISOString().replace(/\.\d{3}Z$/, 'Z') };
  }
  // Native services: Plex answers = running; Ollama answers = running
  if (!services.plex && sessionsRes) services.plex = { id: 'plex', status: sessionsRes.statusCode === 200 ? 'running' : 'stopped', upSince: '' };
  const ollama = $('Ollama ping').first().json;
  if (!services.ollama && ollama) services.ollama = { id: 'ollama', status: ollama.statusCode === 200 ? 'running' : 'stopped', upSince: '' };
  const h = {
    uptimeDays: round(maxUp / 8.64e7, 1),
    containersUp: dockerRes.body.filter(c => c.State === 'running').length,
    containersTotal: dockerRes.body.length,
    services: Object.values(services)
  };
  const res = $('Plex host resources').first().json;
  const rows = ok(res) && res.body.MediaContainer.StatisticsResources;
  if (Array.isArray(rows) && rows.length) {
    const last = rows[rows.length - 1];
    if (typeof last.hostCpuUtilization === 'number') h.cpuPct = round(Math.max(0, Math.min(100, last.hostCpuUtilization)), 0);
  }
  // host disk usage from host-disk.json, only if the host task wrote it within the last hour
  const disk = state.hostDisk;
  const diskAge = disk ? Date.now() - Date.parse(disk.updatedAt) : Infinity;
  if (disk && typeof disk.storagePct === 'number' && diskAge > -3e5 && diskAge < 3.6e6) h.storagePct = round(Math.max(0, Math.min(100, disk.storagePct)), 0);
  out.homelab = h;
}

// ---------- markets: written nightly by the other trigger into state/markets.json ----------
const mk = state.marketsCache && state.marketsCache.markets;
if (mk && mk.holdings && mk.holdings.length) out.markets = mk;
else if (state.previous && state.previous.markets) out.markets = state.previous.markets;

return [{ json: { stats: out, covers } }];
