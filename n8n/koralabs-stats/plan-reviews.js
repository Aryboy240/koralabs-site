// My Plex reviews live in Plex's online community feed, not on the server. Each run asks for the newest page,
// plus one older page (from the saved cursor) until the whole history has been fetched once.
const cache = $('Load state').first().json.reviewsCache || {};
const items = [{ json: { kind: 'latest', after: null } }];
if (!cache.backfillDone && cache.cursor) items.push({ json: { kind: 'older', after: cache.cursor } });
return items;
