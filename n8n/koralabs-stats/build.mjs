// Generates the n8n SDK workflow file from the Code node sources in this folder.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const code = (f) => JSON.stringify(readFileSync(dir + f, 'utf8'));
// n8n credential ids live in credentials.local.json (not committed); see credentials.example.json
const credFile = existsSync(dir + 'credentials.local.json') ? 'credentials.local.json' : 'credentials.example.json';
const CRED = JSON.parse(readFileSync(dir + credFile, 'utf8'));

const plexNode = (v, name, url) => `const ${v} = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: ${JSON.stringify(name)},
    executeOnce: true,
    onError: 'continueRegularOutput',
    parameters: { url: expr(${JSON.stringify(url)}), authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendHeaders: true, headerParameters: plexHeaders, options: fullResponse },
    credentials: plexCred,
  },
  output: [{ statusCode: 200, body: { MediaContainer: {} } }],
});`;

const SYSTEM = [  'You write short, neutral market notes for a personal website. You get the day\'s index moves, the moves of the holdings, and a numbered list of headlines with snippets.',
  '',
  'Reply with ONE JSON object and nothing else. It has two keys:',
  '- "summary": two sentences, at most 60 words in total, on what moved today and the most likely reason, based only on the headlines given. Plain British English.',
  '- "takes": an array with one object per headline, each with "id" (the headline number) and "take" (one sentence, at most 22 words, on why it matters for markets or for the named company).',
  '',
  'Rules: summarise, never recommend buying, selling or holding anything; no price targets; no amounts of money; do not invent facts that are not in the headline or snippet; if a headline is unclear, say what it reports without guessing.'
].join('\n');

// n8n expression for the Ollama /api/chat body (system prompt baked in as a JSON string literal)
const NOTES_BODY = '={{ JSON.stringify({ model: "gemma4:26b", stream: false, think: false, format: "json", keep_alive: "2m", options: { temperature: 0.2 }, messages: [{ role: "system", content: ' + JSON.stringify(SYSTEM) + ' }, { role: "user", content: $json.prompt }] }) }}';

// GraphQL query for my reviews on the Plex community feed (inlined into the Plex reviews node)
const REVIEWS_QUERY = 'query ($after: String) { activityFeed(first: 100, types: [REVIEW], after: $after) { pageInfo { hasNextPage endCursor } nodes { date userV2 { username } metadataItem { id title type year images { coverPoster } } ... on ActivityReview { message rating hasSpoilers } } } }';

const ts = `import { workflow, node, trigger, sticky, expr } from '@n8n/workflow-sdk';

const plexCred = { httpHeaderAuth: ${JSON.stringify(CRED.plex)} };
const t212Cred = { httpBasicAuth: ${JSON.stringify(CRED.t212)} };
const finnhubCred = { httpQueryAuth: ${JSON.stringify(CRED.finnhub)} };
const fullResponse = { timeout: 20000, response: { response: { fullResponse: true, neverError: true } } };
const plexHeaders = { parameters: [{ name: 'Accept', value: 'application/json' }] };

const every15 = trigger({
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.2,
  config: { name: 'Every 15 minutes', parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 15 }] } } },
  output: [{}],
});

const nightly = trigger({
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.2,
  config: { name: 'Markets weeknights 21:50', parameters: { rule: { interval: [{ field: 'cronExpression', expression: '50 21 * * 1-5' }] } } },
  output: [{}],
});

const settings = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Settings', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('settings.js')} } }, output: [{ OUT_DIR: '/koralabs-data' }] });
const loadState = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Load state', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('load-state.js')} } }, output: [{ outDirExists: true }] });

${plexNode('plexSessions', 'Plex sessions', "{{ $('Settings').first().json.PLEX }}/status/sessions")}
${plexNode('plexAnimeHistory', 'Plex anime history', "{{ $('Settings').first().json.PLEX }}/status/sessions/history/all?librarySectionID={{ $('Settings').first().json.ANIME_SECTION }}&accountID={{ $('Settings').first().json.ACCOUNT_ID }}&sort=viewedAt:desc&viewedAt>={{ $('Settings').first().json.monthStart }}")}
${plexNode('plexAnimeShows', 'Plex anime shows', "{{ $('Settings').first().json.PLEX }}/library/sections/{{ $('Settings').first().json.ANIME_SECTION }}/all?type=2")}
${plexNode('plexMusicHistory', 'Plex music history', "{{ $('Settings').first().json.PLEX }}/status/sessions/history/all?librarySectionID={{ $('Settings').first().json.MUSIC_SECTION }}&accountID={{ $('Settings').first().json.ACCOUNT_ID }}&sort=viewedAt:desc&viewedAt>={{ $('Settings').first().json.monthStart }}")}
${plexNode('plexMusicAlbums', 'Plex music albums', "{{ $('Settings').first().json.PLEX }}/library/sections/{{ $('Settings').first().json.MUSIC_SECTION }}/all?type=9&sort=addedAt:desc&X-Plex-Container-Start=0&X-Plex-Container-Size=300")}const planMetadata = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Plan metadata', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('plan-metadata.js')} } }, output: [{ metadataUrl: 'http://plex/library/metadata/1' }] });
${plexNode('plexMetadata', 'Plex metadata batch', '{{ $json.metadataUrl }}')}
${plexNode('plexResources', 'Plex host resources', "{{ $('Settings').first().json.PLEX }}/statistics/resources?timespan=6")}

const dockerContainers = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Docker containers',
    executeOnce: true,
    onError: 'continueRegularOutput',
    parameters: { url: expr("{{ $('Settings').first().json.DOCKER }}/containers/json?all=1"), options: { timeout: 8000, response: { response: { fullResponse: true, neverError: true } } } },
  },
  output: [{ statusCode: 200, body: [] }],
});
const ollamaPing = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Ollama ping',
    executeOnce: true,
    onError: 'continueRegularOutput',
    parameters: { url: expr("{{ $('Settings').first().json.OLLAMA }}/api/version"), options: { timeout: 5000, response: { response: { fullResponse: true, neverError: true } } } },
  },
  output: [{ statusCode: 200, body: {} }],
});

// My Plex reviews (Plex community feed, GraphQL): newest page + one older page per run until backfilled
const planReviews = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Plan reviews', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('plan-reviews.js')} } }, output: [{ kind: 'latest', after: null }] });
const plexReviews = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Plex reviews',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'POST', url: 'https://community.plex.tv/api', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
      sendBody: true, specifyBody: 'json',
      jsonBody: ${JSON.stringify('={{ JSON.stringify({ query: ' + JSON.stringify(REVIEWS_QUERY) + ', variables: { after: $json.after } }) }}')},
      options: { timeout: 30000, response: { response: { fullResponse: true, neverError: true } } },
    },
    credentials: plexCred,
  },
  output: [{ statusCode: 200, body: { data: { activityFeed: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } }],
});
const mergeReviews = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Merge reviews', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('merge-reviews.js')} } }, output: [{ reviews: [] }] });

const buildStats = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Build stats', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('build-stats.js')} } }, output: [{ stats: { updatedAt: '2026-12-12T12:00:00Z' }, covers: {} }] });
const writeStats = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Write stats.json', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('write-stats.js')} } }, output: [{ written: true }] });
const planCovers = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Plan covers', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('plan-covers.js')} } }, output: [{ slug: 'frieren', thumb: '/library/metadata/1/thumb/1', url: 'http://plex/photo' }] });
const downloadCover = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Download poster from Plex',
    onError: 'continueRegularOutput',
    parameters: {
      url: expr('{{ $json.url }}'),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      options: { timeout: 20000, response: { response: { responseFormat: 'file', outputPropertyName: 'data' } } },
    },
    credentials: plexCred,
  },
  output: [{}],
});
const saveCovers = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Save covers', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('save-covers.js')} } }, output: [{ saved: [], failed: [] }] });

// Which reviewed titles are animated: genres from Plex's metadata service, looked up once each and cached in state/review-genres.json
const planGenres = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Plan review genres', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('plan-genres.js')} } }, output: [{ id: '5d9c08324eefaa001f5d7ea9' }] });
const plexGenres = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Plex title genres',
    onError: 'continueRegularOutput',
    parameters: { url: expr('https://metadata.provider.plex.tv/library/metadata/{{ $json.id }}'), authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendHeaders: true, headerParameters: plexHeaders, options: fullResponse },
    credentials: plexCred,
  },
  output: [{ statusCode: 200, body: { MediaContainer: { Metadata: [{ Genre: [{ tag: 'Animation' }] }] } } }],
});
const saveGenres = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Save review genres', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('save-genres.js')} } }, output: [{ saved: 0 }] });
const marketsSettings = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Markets settings', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('markets-settings.js')} } }, output: [{ OUT_DIR: '/koralabs-data' }] });
const t212Portfolio = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'T212 portfolio',
    executeOnce: true,
    retryOnFail: true,
    waitBetweenTries: 5000,
    parameters: { url: 'https://live.trading212.com/api/v0/equity/portfolio', authentication: 'genericCredentialType', genericAuthType: 'httpBasicAuth', options: { timeout: 30000, response: { response: { fullResponse: true } } } },
    credentials: t212Cred,
  },
  output: [{ statusCode: 200, body: [] }],
});
const prices = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Prices, holdings and headlines', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('markets-prices.js')} } }, output: [{ url: 'https://finnhub.io/api/v1/news?category=general' }] });
const finnhubNews = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Finnhub news',
    onError: 'continueRegularOutput',
    parameters: { url: expr('{{ $json.url }}'), authentication: 'genericCredentialType', genericAuthType: 'httpQueryAuth', options: { timeout: 20000, response: { response: { fullResponse: true, neverError: true } } } },
    credentials: finnhubCred,
  },
  output: [{ statusCode: 200, body: [] }],
});
const pickHeadlines = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Pick headlines', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('markets-news.js')} } }, output: [{ prompt: 'Market moves', news: [], markets: {} }] });

// Direct Ollama call: gemma4 "thinks" by default, which can eat the whole reply (empty text after minutes). think:false + format:json keeps it quick and parseable.
const writeNotes = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Write summary and takes',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'POST', url: 'http://host.docker.internal:11434/api/chat', sendBody: true, specifyBody: 'json',
      jsonBody: ${JSON.stringify(NOTES_BODY)},
      options: { timeout: 300000 },
    },
  },
  output: [{ message: { content: '{"summary": "", "takes": []}' } }],
});
const finalizeMarkets = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Save markets', parameters: { mode: 'runOnceForAllItems', jsCode: ${code('markets-finalize.js')} } }, output: [{ written: true }] });
const unloadModel = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Unload model',
    onError: 'continueRegularOutput',
    parameters: { method: 'POST', url: 'http://host.docker.internal:11434/api/generate', sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify({ model: "gemma4:26b", keep_alive: 0 }) }}', options: { timeout: 20000 } },
  },
  output: [{}],
});

const note = sticky('## koralabs.uk live stats\\nEvery 15 min: Plex + Docker + markets cache -> /koralabs-data/stats.json (public, see data/SCHEMA.md). Weeknights 21:50: Trading 212 + TradingView + BBC/FT/Finnhub + gemma4 -> /koralabs-data/state/markets.json (private). Percentages only; the write step refuses tokens, IPs, hostnames and money. Needs the n8n data mount (deploy/DEPLOY.md) and docker-socket-proxy.', [], { color: 5 });

export default workflow('koralabs-stats', 'koralabs.uk live stats', { settings: { timezone: 'Europe/London', executionTimeout: 900, saveDataSuccessExecution: 'none', saveManualExecutions: true } })
  .add(every15)
  .to(settings)
  .to(loadState)
  .to(plexSessions)
  .to(plexAnimeHistory)
  .to(plexAnimeShows)
  .to(plexMusicHistory)
  .to(plexMusicAlbums)
  .to(planMetadata)
  .to(plexMetadata)
  .to(plexResources)
  .to(dockerContainers)
  .to(ollamaPing)
  .to(planReviews)
  .to(plexReviews)
  .to(mergeReviews)
  .to(buildStats)
  .to(writeStats)
  .add(buildStats)
  .to(planCovers)
  .to(downloadCover)
  .to(saveCovers)
  .add(buildStats)
  .to(planGenres)
  .to(plexGenres)
  .to(saveGenres)
  .add(nightly)
  .to(marketsSettings)
  .to(t212Portfolio)
  .to(prices)
  .to(finnhubNews)
  .to(pickHeadlines)
  .to(writeNotes)
  .to(finalizeMarkets)
  .to(unloadModel)
  .add(note)
  .group('Plex', [plexSessions, plexAnimeHistory, plexAnimeShows, plexMusicHistory, plexMusicAlbums, planMetadata, plexMetadata, plexResources], { description: 'Sessions, anime + music history this month, anime library, new albums, durations, host CPU' })
  .group('Homelab', [dockerContainers, ollamaPing], { description: 'Container status from the read-only docker-socket-proxy, Ollama health' })
  .group('Reviews', [planReviews, plexReviews, mergeReviews], { description: 'My reviews from the Plex community feed, cached in state/reviews.json' })
  .group('Review genres', [planGenres, plexGenres, saveGenres], { description: 'Look up whether each reviewed title is animated (Animation/Anime genre); only those reach the anime page' })
  .group('Covers', [planCovers, downloadCover, saveCovers], { description: 'Download new or changed show posters from Plex to covers/<slug>.jpg' })
  .group('Holdings and prices', [t212Portfolio, prices], { description: 'Trading 212 positions -> weights and returns in %, TradingView moves and sparklines, RSS' })
  .group('News and notes', [finnhubNews, pickHeadlines, writeNotes, finalizeMarkets, unloadModel], { description: 'Finnhub + RSS headlines, gemma4 summary and takes, save private markets cache' });
`;
writeFileSync(dir + 'workflow.ts', ts);
console.log('workflow.ts', ts.length, 'chars, credentials from', credFile);
