// ===== MARKETS SETTINGS: edit these =====
// Nightly: Trading 212 holdings -> percentages only, prices + indices from the TradingView scanner,
// news from BBC/FT RSS + Finnhub, summary and one-line takes from the local model.
// Result goes to <OUT_DIR>/state/markets.json (private); the 15-minute run copies it into stats.json.
const now = DateTime.now().setZone('Europe/London');
let day = now;
while (day.weekday > 5) day = day.minus({ days: 1 });
return [{ json: {
  OUT_DIR: '/koralabs-data',
  INDICES: [
    { name: 'FTSE 100', symbol: 'TVC:UKX' },
    { name: 'S&P 500', symbol: 'SP:SPX' },
    { name: 'Global all-cap (VWRP)', symbol: 'LSE:VWRP' }
  ],
  TAPE: [{ sym: 'GBP/USD', symbol: 'FX:GBPUSD' }],
  FX: { USD: 'FX:GBPUSD', EUR: 'FX:GBPEUR' },
  // Trading 212 ticker -> TradingView symbol, only for holdings the automatic mapping can't find
  TICKER_MAP: { 'YNDX_US_EQ': 'NASDAQ:NBIS' }, // Yandex N.V. now trades as Nebius
  FEEDS: [
    { source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { source: 'Financial Times', url: 'https://www.ft.com/markets?format=rss' },
    { source: 'Financial Times', url: 'https://www.ft.com/companies?format=rss' }
  ],
  NEWS_HOURS: 36,
  MAX_NEWS: 8,
  // headlines about these count as market news even when they don't name a holding
  MARKET_WORDS: ['FTSE', 'S&P 500', 'Wall Street', 'stock market', 'shares', 'stocks', 'markets', 'Bank of England', 'interest rate', 'Federal Reserve', 'inflation', 'pound', 'sterling', 'bond yields', 'recession', 'earnings'],
  pricesAsOf: day.toISODate(),
  fromDate: now.minus({ days: 2 }).toISODate(),
  toDate: now.toISODate()
} }];
