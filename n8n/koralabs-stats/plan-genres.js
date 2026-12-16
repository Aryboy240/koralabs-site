// Reviewed titles whose genres haven't been checked yet (a few per run; each answer is kept for good).
const { all = [], animated = {} } = $('Merge reviews').first().json;
if (!$('Load state').first().json.outDirExists) return [];
const ids = [...new Set(all.map(r => r.id).filter(id => id && /^[a-f0-9]{24}$/.test(id) && !(id in animated)))];
return ids.slice(0, 80).map(id => ({ json: { id } }));
