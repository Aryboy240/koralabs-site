// Screenshots of the dev server for review. Uses the installed Edge/Chrome (no browser download).
// Usage (from app/): node scripts/shots.mjs [baseUrl] [suite,suite]   -> writes ../shots/*.png
import { chromium, devices } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const BASE = process.argv[2] ?? 'http://localhost:4321';
const OUT = '../shots';
const ONLY = process.argv[3]?.split(',');
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
const errors = [];

async function revealAll(page) {
  const h = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < h; y += 400) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(1400);
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function run(name, ctxOpts, fn) {
  if (ONLY && !ONLY.includes(name)) return;
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await fn(page);
  await ctx.close();
}

await run('desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, async (page) => {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.mouse.move(700, 450);
  await page.screenshot({ path: `${OUT}/home-typing.png` });
  await page.waitForTimeout(4800);
  await page.mouse.move(560, 520);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/home-hero.png` });
  await revealAll(page);
  await page.screenshot({ path: `${OUT}/home-full.png`, fullPage: true });
  // Fling to Anime
  await page.click('a[data-planet="anime"].moon', { force: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/fling-mid.png` });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${OUT}/anime-arrive.png` });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/anime-stub.png` });
  console.log('after fling url:', page.url());
});

await run('mobile', { ...devices['iPhone 13'] }, async (page) => {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(6500);
  await revealAll(page);
  await page.screenshot({ path: `${OUT}/home-mobile.png`, fullPage: true });
  await page.goto(`${BASE}/anime`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  await page.tap('[data-corner-toggle]', { force: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/anime-mobile-nav.png` });
});

await run('reduced', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  await page.goto(`${BASE}/?stale`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/home-reduced-stale.png` });
});

await run('anime', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, async (page) => {
  await page.goto(`${BASE}/anime`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/anime-hero.png` });
  await revealAll(page);
  await page.screenshot({ path: `${OUT}/anime-full.png`, fullPage: true });
  const hall = page.locator('[data-hall]');
  await hall.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.locator('.bub').nth(1).click({ force: true });
  await page.waitForTimeout(1300);
  await hall.screenshot({ path: `${OUT}/anime-hall-zoom.png` });
});

await run('anime-mobile', { ...devices['iPhone 13'] }, async (page) => {
  await page.goto(`${BASE}/anime`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(4000);
  await revealAll(page);
  await page.screenshot({ path: `${OUT}/anime-mobile.png`, fullPage: true });
});
// Generic page suites: hero + full page, desktop and phone.
for (const route of ['projects', 'homelab', 'music', 'markets', 'about']) {
  await run(route, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, async (page) => {
    await page.goto(`${BASE}/${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(4500);
    await page.screenshot({ path: `${OUT}/${route}-hero.png` });
    await revealAll(page);
    await page.screenshot({ path: `${OUT}/${route}-full.png`, fullPage: true });
  });
  await run(`${route}-mobile`, { ...devices['iPhone 13'] }, async (page) => {
    await page.goto(`${BASE}/${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(4500);
    await revealAll(page);
    await page.screenshot({ path: `${OUT}/${route}-mobile.png`, fullPage: true });
  });
}
await browser.close();
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
