// Validates a stats.json against data/stats.schema.json, plus privacy checks the schema can't express.
// Usage (from app/): npm run check:stats [-- path/to/stats.json]   (default ../data/stats.json)
// Exit code 1 on any problem, so n8n (or a pre-publish step) can refuse to publish a bad file.
import { readFileSync } from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const file = process.argv[2] ?? '../data/stats.json';
const schema = JSON.parse(readFileSync('../data/stats.schema.json', 'utf8'));
const raw = readFileSync(file, 'utf8');
const data = JSON.parse(raw);

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);
const problems = [];
if (!validate(data)) {
  for (const e of validate.errors ?? []) problems.push(`schema: ${e.instancePath || '/'} ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ''}`);
}

// Privacy: nothing that looks like a secret, an internal address or money.
const checks = [
  [/X-Plex-Token|plex\.tv\/|:32400|token=/i, 'Plex token or URL'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/, 'IP address'],
  [/localhost|\.local\b|\.lan\b/i, 'internal hostname'],
  [/\b[a-z0-9-]+\.koralabs\.uk\b/i, 'koralabs.uk subdomain'],
  [/\bCVs?\b/, 'the word "CV"'],
  [/api[_-]?key|bearer\s/i, 'credential-like text'],
];
for (const [re, what] of checks) if (re.test(raw)) problems.push(`privacy: contains ${what}`);
// Money: my own data must never contain amounts; quoted third-party headlines and their summary may.
const own = JSON.stringify({ ...data, markets: data.markets && { ...data.markets, news: undefined, summary: undefined } });
if (/[£$€]\s?\d/.test(own)) problems.push('privacy: contains a money amount');

const weights = data.markets?.holdings?.reduce((a, h) => a + (h.weightPct ?? 0), 0);
if (weights != null && (weights < 95 || weights > 105)) problems.push(`markets: holdings weightPct sum to ${weights.toFixed(1)}, expected ~100`);
const age = (Date.now() - new Date(data.updatedAt).getTime()) / 36e5;
const note = Number.isFinite(age) && age > 2 ? ` (note: updatedAt is ${age.toFixed(1)}h old, the site will show it as stale)` : '';

if (problems.length) {
  console.error(`✗ ${file}\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ ${file} is valid${note}`);
