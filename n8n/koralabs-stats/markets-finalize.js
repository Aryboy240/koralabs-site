// Adds the model's summary + takes, then saves the markets block to <OUT_DIR>/state/markets.json (private).
// If the model reply can't be read, the numbers are still saved with no summary/takes rather than made up.
const fs = require('fs');
const path = require('path');
const S = $('Markets settings').first().json;
const { news, markets } = $('Pick headlines').first().json;
const reply = $input.first().json;
const raw = String((reply.message && reply.message.content) || reply.text || '');
let parsed = null;
try {
  const body = raw.replace(/```(?:json)?/gi, '').trim();
  parsed = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1));
} catch (e) { parsed = null; }
const tidy = s => String(s || '').replace(/\s+/g, ' ').replace(/[£$€]\s?\d[\d,.]*/g, '').trim();
// drop anything that reads as advice (but "sell-off" or "buyback" in a summary is fine)
const advice = /\b(you should|investors should|we recommend|i recommend|consider (buying|selling)|(buy|sell) (now|rating|signal)|time to (buy|sell)|good time to)\b/i;
const takes = {};
for (const t of (parsed && Array.isArray(parsed.takes) ? parsed.takes : [])) {
  const take = tidy(t.take).slice(0, 200);
  if (take && !advice.test(take)) takes[Number(t.id)] = take;
}
const summary = parsed && typeof parsed.summary === 'string' && !advice.test(parsed.summary) ? tidy(parsed.summary).slice(0, 400) : '';

const out = { ...markets };
if (summary) out.summary = summary;
out.news = news.map((n, i) => ({
  source: n.source,
  url: n.url,
  headline: n.headline,
  publishedAt: new Date(n.time).toISOString().replace(/\.\d{3}Z$/, 'Z'),
  take: takes[i + 1] || '',
  tickers: n.tickers,
  inPortfolio: n.inPortfolio
})).filter(n => n.take);

if (!fs.existsSync(S.OUT_DIR)) return [{ json: { written: false, reason: S.OUT_DIR + ' is not mounted in the n8n container yet (dry run)', modelReplyParsed: !!parsed, markets: out } }];
const dir = path.join(S.OUT_DIR, 'state');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'markets.json');
fs.writeFileSync(file + '.tmp', JSON.stringify({ savedAt: new Date().toISOString(), markets: out }));
fs.renameSync(file + '.tmp', file);
return [{ json: { written: true, holdings: out.holdings.length, news: out.news.length, summary: !!out.summary, modelReplyParsed: !!parsed } }];
