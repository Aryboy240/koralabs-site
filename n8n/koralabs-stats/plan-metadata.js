// One Plex metadata request for everything that needs durations / season progress:
// anime episodes + music tracks played this month, and the season of whatever is being watched.
const S = $('Settings').first().json;
const items = r => (r && r.body && r.body.MediaContainer && r.body.MediaContainer.Metadata) || [];
const anime = items($('Plex anime history').first().json);
const music = items($('Plex music history').first().json);
const sessions = items($('Plex sessions').first().json);
const keys = new Set();
for (const h of anime) keys.add(String(h.ratingKey));
for (const h of music) keys.add(String(h.ratingKey));
const watching = sessions.find(s => Number(s.librarySectionID) === S.ANIME_SECTION) || anime[0];
// history items carry parentKey ("/library/metadata/123") rather than parentRatingKey
const seasonKey = w => w && (w.parentRatingKey || (String(w.parentKey || '').match(/(\d+)$/) || [])[1]);
if (seasonKey(watching)) keys.add(String(seasonKey(watching)));
const list = [...keys].filter(k => /^\d+$/.test(k)).slice(0, 500);
return [{ json: { metadataUrl: list.length ? S.PLEX + '/library/metadata/' + list.join(',') : S.PLEX + '/identity' } }];
