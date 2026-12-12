// Picks up to MAX_NEWS headlines about my holdings or the market, de-duplicated, newest first.
// Only links that go straight to the publisher are kept (Finnhub items that redirect via Google News are dropped).
const S = $('Markets settings').first().json;
const base = $('Prices, holdings and headlines').first().json;
if (base.failed) throw new Error('Markets: ' + base.failed);
const { markets } = base;
const cutoff = Date.now() - S.NEWS_HOURS * 3600e3;
const keyOf = t => String(t).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const all = [...base.headlines];
for (const it of $input.all()) {
  const body = it.json && it.json.body;
  if (!Array.isArray(body)) continue;
  for (const a of body.slice(0, 40)) {
    const host = (String(a.url || '').match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '';
    if (!host) continue;
    if (/news\.google\.|finnhub\.io/.test(host)) continue;
    const time = Number(a.datetime) * 1000;
    if (!a.headline || time < cutoff) continue;
    all.push({ source: String(a.source || host).slice(0, 60), url: a.url, headline: String(a.headline).slice(0, 200), snippet: String(a.summary || '').slice(0, 300), time });
  }
}

// fund-manager / generic first words: a headline about "BlackRock" isn't about a BlackRock trust I hold
const GENERIC = new Set(['vanguard', 'ishares', 'spdr', 'invesco', 'xtrackers', 'hsbc', 'legal', 'amundi', 'lyxor', 'wisdomtree', 'blackrock', 'fidelity', 'jpmorgan', 'baillie', 'schroders', 'abrdn', 'polar', 'the', 'ftse', 's&p']);
const MAX_PER_SOURCE = 5;
const holdingWords = markets.holdings.map(h => {
  const words = [];
  if (h.ticker.length >= 3) words.push(h.ticker);
  const first = String(h.name).split(/\s+/)[0];
  if (first && first.length >= 3 && !GENERIC.has(first.toLowerCase())) words.push(first);
  return { ticker: h.ticker, re: words.length ? new RegExp('\\b(' + words.map(escRe).join('|') + ')\\b', 'i') : null };
});
const marketRe = new RegExp('(' + S.MARKET_WORDS.map(escRe).join('|') + ')', 'i');

const seen = new Set();
const picked = [];
for (const n of all.sort((a, b) => b.time - a.time)) {
  const k = keyOf(n.headline);
  if (seen.has(k) || /\bCVs?\b/.test(n.headline + ' ' + n.snippet)) continue;
  seen.add(k);
  const text = n.headline + ' ' + n.snippet;
  const mine = holdingWords.filter(h => h.re && h.re.test(text)).map(h => h.ticker);
  const tickers = [...mine];
  if (/FTSE/i.test(text)) tickers.push('FTSE 100');
  if (/S&P|Wall Street/i.test(text)) tickers.push('S&P 500');
  if (!mine.length && !marketRe.test(text)) continue;
  picked.push({ ...n, tickers: [...new Set(tickers)].slice(0, 4), inPortfolio: mine.length > 0 });
}
const perSource = {};
const news = [...picked.filter(n => n.inPortfolio), ...picked.filter(n => !n.inPortfolio)]
  .filter(n => (perSource[n.source] = (perSource[n.source] || 0) + 1) <= MAX_PER_SOURCE)
  .slice(0, S.MAX_NEWS)
  .sort((a, b) => b.time - a.time);

const fmt = n => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const prompt = [
  'Market moves on ' + markets.pricesAsOf + ':',
  ...markets.indices.map(i => '- ' + i.name + ': ' + fmt(i.todayPct)),
  'My holdings today:',
  ...markets.holdings.map(h => '- ' + h.name + ' (' + h.ticker + '): ' + fmt(h.todayPct)),
  '',
  'Headlines (id, source, headline, snippet):',
  ...news.map((n, i) => (i + 1) + '. [' + n.source + '] ' + n.headline + (n.snippet ? ' — ' + n.snippet : ''))
].join('\n');

return [{ json: { prompt, news, markets } }];
