// Holdings as percentages (weights, return since bought), daily moves + sparklines from TradingView,
// index "tide" values, the ticker tape and RSS headlines. No amounts leave this node.
// Trading 212 tickers are mapped to TradingView listings: AAPL_US_EQ -> NASDAQ/NYSE AAPL, VWRPl_EQ -> LSE VWRP.
// If one can't be found, add it to TICKER_MAP in "Markets settings".
// If anything fails, only the error message is passed on (never the portfolio), so error traces stay clean.
async function main() {
const S = $('Markets settings').first().json;
const UA = { 'User-Agent': 'Mozilla/5.0' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const round = (n, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

const res = $('T212 portfolio').first().json;
const portfolio = res.body;
if (!Array.isArray(portfolio) || !portfolio.length) throw new Error('Trading 212 portfolio came back empty or failed (status ' + res.statusCode + ')');

// ---------- Trading 212 ticker -> TradingView candidates ----------
const COUNTRY = { US: ['NASDAQ', 'NYSE', 'AMEX', 'CBOE'], CA: ['TSX'], DE: ['XETR'] };
const LETTER = { l: ['LSE'], d: ['XETR'], p: ['EURONEXT'], a: ['EURONEXT'], b: ['EURONEXT'], m: ['MIL'], e: ['BME'], s: ['SIX'] };
const parse = t => {
  if (S.TICKER_MAP[t]) return { base: S.TICKER_MAP[t].split(':')[1], symbols: [S.TICKER_MAP[t]] };
  let m = String(t).match(/^(.+?)_([A-Z]{2})_EQ$/);
  if (m) return { base: m[1], symbols: (COUNTRY[m[2]] || []).map(x => x + ':' + m[1]) };
  m = String(t).match(/^(.+?)([a-z])_EQ$/);
  if (m) return { base: m[1], symbols: (LETTER[m[2]] || []).map(x => x + ':' + m[1]) };
  return { base: String(t).split('_')[0], symbols: [] };
};

// ---------- TradingView ----------
const COLS = ['name', 'description', 'type', 'exchange', 'currency', 'close', 'change', 'high', 'low', 'Perf.W', 'Perf.1M', 'Perf.3M', 'Perf.6M', 'Perf.Y'];
const tv = async tickers => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await this.helpers.httpRequest({ method: 'POST', url: 'https://scanner.tradingview.com/global/scan', json: true, timeout: 30000, headers: { ...UA, 'Content-Type': 'application/json' }, body: { symbols: { tickers }, columns: COLS } });
      return (r.data || []).map(row => ({ s: row.s, ...Object.fromEntries(COLS.map((c, i) => [c, row.d[i]])) }));
    } catch (e) { if (attempt === 3) throw new Error('TradingView scanner failed 3 times: ' + e.message); await sleep(attempt * 5000); }
  }
};
const parsed = portfolio.map(p => ({ p, ...parse(p.ticker) }));
const fixedSyms = [...S.INDICES.map(x => x.symbol), ...S.TAPE.map(x => x.symbol), ...Object.values(S.FX)];
const rowsTv = await tv([...new Set([...fixedSyms, ...parsed.flatMap(x => x.symbols)])]);
const bySym = Object.fromEntries(rowsTv.map(r => [r.s, r]));

const unmapped = parsed.filter(x => !x.symbols.some(s => bySym[s])).map(x => x.p.ticker);
if (unmapped.length) throw new Error('No TradingView listing for ' + unmapped.join(', ') + ': add them to TICKER_MAP in Markets settings (e.g. "VWRPl_EQ": "LSE:VWRP")');

// value of a position in pounds, only to work out weights (never output)
const fxToGbp = ccy => {
  if (ccy === 'GBP') return 1;
  if (ccy === 'GBX') return 0.01;
  const pair = bySym[S.FX[ccy]];
  return pair && pair.close ? 1 / pair.close : null;
};
const sparkFrom = row => {
  if (!row || typeof row.close !== 'number') return undefined;
  const pts = ['Perf.Y', 'Perf.6M', 'Perf.3M', 'Perf.1M', 'Perf.W'].map(k => (typeof row[k] === 'number' ? row.close / (1 + row[k] / 100) : null)).filter(v => v && isFinite(v));
  pts.push(row.close);
  if (pts.length < 3) return undefined;
  return pts.map(v => round((v / pts[0]) * 100, 1));
};
// TradingView calls ETFs and investment trusts both 'fund'; only index trackers count as index funds
const INDEXY = /\b(ETF|UCITS|index|tracker|FTSE|S&P|MSCI|All-World|Nasdaq|Russell|Stoxx)\b/i;
const typeOf = row => (row.type === 'fund' ? (INDEXY.test(row.description || '') ? 'index' : 'other') : row.type === 'stock' || row.type === 'dr' ? 'stock' : 'other');

const rows = [];
const missingFx = [];
for (const x of parsed) {
  const listing = bySym[x.symbols.find(s => bySym[s])];
  const rate = fxToGbp(listing.currency);
  if (rate === null) { missingFx.push(listing.currency); continue; }
  const value = Number(x.p.quantity) * Number(x.p.currentPrice) * rate;
  // ppl is the whole P/L in GBP, currency effect included (fxPpl is only the FX part of it, so adding it double-counts)
  const pnl = Number(x.p.ppl || 0);
  rows.push({ x, listing, value, pnl, cost: value - pnl });
}
if (missingFx.length) throw new Error('No FX rate for: ' + [...new Set(missingFx)].join(', ') + ' (add it to FX in Markets settings)');
const total = rows.reduce((a, r) => a + r.value, 0);
const totalCost = rows.reduce((a, r) => a + r.cost, 0);
const totalPnl = rows.reduce((a, r) => a + r.pnl, 0);
if (!(total > 0)) throw new Error('Portfolio value is zero');

const holdings = rows
  .map(r => {
    const h = {
      ticker: String(r.x.base).toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 12) || 'HOLDING',
      name: String(r.listing.description || r.x.base).slice(0, 80),
      type: typeOf(r.listing),
      weightPct: round((r.value / total) * 100, 2),
      sinceBoughtPct: r.cost > 0 ? round((r.pnl / r.cost) * 100, 2) : 0,
      todayPct: typeof r.listing.change === 'number' ? round(r.listing.change, 2) : 0
    };
    const spark = sparkFrom(r.listing);
    if (spark) h.spark = spark;
    return h;
  })
  .sort((a, b) => b.weightPct - a.weightPct);

const vol = row => {
  if (!row || typeof row.high !== 'number' || typeof row.low !== 'number' || typeof row.change !== 'number') return 0.3;
  const prev = row.close / (1 + row.change / 100);
  return round(Math.max(0, Math.min(1, (row.high - row.low) / prev / 0.03)), 2);
};
const indices = S.INDICES.map(x => bySym[x.symbol] && { name: x.name, todayPct: round(bySym[x.symbol].change || 0, 2), volatility: vol(bySym[x.symbol]) }).filter(Boolean);
const tape = S.TAPE.map(x => bySym[x.symbol] && { sym: x.sym, pct: round(bySym[x.symbol].change || 0, 2) }).filter(Boolean);

// ---------- RSS headlines (headline + short description only, never article text) ----------
const decode = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// plain string handling (the Code sandbox has no URL global): keep http(s) links, drop tracking parameters
const cleanUrl = u => {
  const s = decode(u);
  if (!/^https?:\/\/[^\s"<>]+$/i.test(s)) return null;
  const [base, query = ''] = s.split('?');
  const keep = query.split('&').filter(p => p && !/^(at_|utm_|syn-)/.test(p));
  return base + (keep.length ? '?' + keep.join('&') : '');
};
const cutoff = Date.now() - S.NEWS_HOURS * 3600e3;
const headlines = [];
const feedErrors = [];
for (const f of S.FEEDS) {
  try {
    const raw = await this.helpers.httpRequest({ url: f.url, headers: { ...UA, 'Accept-Encoding': 'identity' }, json: false, encoding: 'utf8', timeout: 20000 });
    const xml = typeof raw === 'string' ? raw : String(raw);
    let n = 0;
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      n++;
      const tag = t => decode((m[1].match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>')) || ['', ''])[1]);
      const time = Date.parse(tag('pubDate')) || 0;
      const url = cleanUrl(tag('link'));
      if (!url || time < cutoff) continue;
      headlines.push({ source: f.source, url, headline: tag('title').slice(0, 200), snippet: tag('description').slice(0, 300), time });
    }
    if (!n) feedErrors.push(f.url + ': no items (' + xml.length + ' chars, starts ' + JSON.stringify(xml.slice(0, 60)) + ')');
  } catch (e) { feedErrors.push(f.url + ': ' + e.message); }
}

// Finnhub company news for US-listed holdings (only items that link straight to the publisher are kept later)
const finnhub = [{ json: { url: 'https://finnhub.io/api/v1/news?category=general' } }];
for (const r of rows) {
  if (!/_US_EQ$/.test(r.x.p.ticker)) continue;
  finnhub.push({ json: { url: 'https://finnhub.io/api/v1/company-news?symbol=' + encodeURIComponent(r.x.base) + '&from=' + S.fromDate + '&to=' + S.toDate } });
}

return finnhub.map((it, i) => ({ json: { ...it.json, ...(i === 0 ? {
  markets: { pricesAsOf: S.pricesAsOf, portfolioPct: totalCost > 0 ? round((totalPnl / totalCost) * 100, 2) : 0, holdings, indices, tape },
  headlines, feedErrors, headlineCount: headlines.length
} : {}) } }));
}
try {
  return await main.call(this);
} catch (e) {
  return [{ json: { failed: String(e.message || e).slice(0, 500) } }];
}
