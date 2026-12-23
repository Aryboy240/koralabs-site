// /anime runtime: fills the page from stats.json and runs the Hall of fame camera.
// Ported from Anime.dc.html renderVals() (spots, palette, hallZoom).
import { loadStats, renderSynced, type Stats } from '../lib/stats';
import { lazyCovers } from '../lib/covers';
import { initHotTakes } from './hot-takes';

type Attrs = Record<string, string | number | boolean | undefined>;
function h(tag: string, attrs: Attrs = {}, ...kids: (Node | string)[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'style') el.style.cssText = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids);
  return el;
}

const PAL = [
  ['#A8F7FD', '#18A9C4', '#30D8F0'],
  ['#D4CCFF', '#5B4BC4', '#9A8CF5'],
  ['#FFFFFF', '#3B2A8F', '#9A8CF5'],
];
/** [x, y, size] in the 1248×580 hall stage */
const SPOTS = [
  [620, 290, 250],
  [330, 190, 190],
  [910, 185, 190],
  [380, 450, 140],
  [860, 455, 150],
  [1110, 330, 130],
  [135, 310, 120],
  [620, 515, 112],
  [1150, 115, 112],
  [125, 495, 108],
];
const RING = 955; // 2π·152
// covers are files n8n saved next to stats.json; only ever use those local paths in CSS
const safeCover = (p?: string): p is string => !!p && /^\/data\/covers\/[A-Za-z0-9_-]+\.(jpg|webp)$/.test(p);
const SCRIM = 'linear-gradient(rgba(11,10,30,.55), rgba(11,10,30,.88))';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const fmtNum = (n: number, dp = 0) => (Number.isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: dp }) : '—');

function fillHero(s: Stats | null, fresh: boolean) {
  const a = s?.anime;
  const set = (key: string, v: string) => {
    const el = document.querySelector(`[data-stat="${key}"]`);
    if (el) el.textContent = v;
  };
  set('episodes', a ? fmtNum(a.month.episodes) : '—');
  set('hours', a ? `${fmtNum(a.month.hours, 1)}h` : '—');
  set('finished', a ? fmtNum(a.finishedThisYear) : '—');
  set('rating', a ? fmtNum(a.avgRating, 1) : '—');

  const w = fresh ? s?.now?.watching : undefined;
  const label = document.querySelector('[data-now-label]')!;
  const title = document.querySelector('[data-now-title]')!;
  const meta = document.querySelector('[data-now-meta]')!;
  const ring = document.querySelector<SVGCircleElement>('[data-ring]');
  if (w?.title) {
    label.textContent = '● now watching';
    title.textContent = w.title;
    const card = document.querySelector<HTMLElement>('.now-card');
    // the gradient underneath shows if the image ever fails to load
    if (card && safeCover(w.cover)) card.style.background = `${SCRIM}, url("${w.cover}") center / cover, radial-gradient(circle at 35% 25%, #3b2a8f, #0b0a1e 75%)`;
    const hasProgress = w.watched != null && !!w.total;
    meta.textContent = `S${w.season} · E${w.episode}${hasProgress ? ` · ${w.watched}/${w.total} eps` : ''}`;
    const p = hasProgress ? Math.min(1, w.watched! / w.total!) : 0;
    if (ring) requestAnimationFrame(() => ring.setAttribute('stroke-dashoffset', String(RING * (1 - p))));
  } else {
    // stale or nothing on: fall back to the latest history item, no live ring
    const last = a?.recent?.[0];
    label.textContent = last ? 'last watched' : 'now watching';
    title.textContent = last ? last.title : 'Nothing right now';
    meta.textContent = last ? `S${last.season} · E${last.episode} · ${fmtDate(last.watchedAt)}` : '';
    ring?.setAttribute('stroke-dashoffset', String(RING));
  }
}

function fillRiver(s: Stats | null) {
  const list = document.querySelector<HTMLElement>('[data-river]');
  if (!list) return;
  list.replaceChildren();
  const recent = [...(s?.anime?.recent ?? [])].sort((x, y) => +new Date(y.watchedAt) - +new Date(x.watchedAt));
  if (!recent.length) {
    list.style.animation = 'none';
    list.append(h('li', { class: 'empty' }, 'Nothing watched yet this month.'));
    return;
  }
  const DY = [30, 110, 60, 130, 20, 100, 50, 120];
  const item = (r: (typeof recent)[number], i: number, copy: boolean) => {
    const c = PAL[i % 3];
    return h(
      'li',
      {
        class: 'ep',
        'aria-hidden': copy || undefined,
        style: `margin-top:${DY[i % DY.length]}px;animation-duration:${5 + (i % 4)}s;animation-delay:${-i}s`,
      },
      h('span', {
        class: 'ep-orb',
        'data-cover': safeCover(r.cover) && `background:url("${r.cover}") center / cover, radial-gradient(circle at 35% 30%, ${c[0]}, ${c[1]} 70%)`,
        style: `background:radial-gradient(circle at 35% 30%, ${c[0]}, ${c[1]} 70%);box-shadow:0 0 18px ${c[2]}, inset 0 1px 0 rgba(252,252,252,.4)`,
      }),
      h(
        'span',
        { class: 'ep-text' },
        h('span', { class: 'ep-title' }, r.title),
        h('span', { class: 'ep-meta' }, `S${r.season}·E${r.episode} · ${i === 0 ? 'latest' : fmtDate(r.watchedAt)}`),
      ),
    );
  };
  // Second copy makes the -50% loop seamless; hidden from assistive tech.
  recent.forEach((r, i) => list.append(item(r, i, false)));
  if (!reduced()) recent.forEach((r, i) => list.append(item(r, i, true)));
  else list.style.animation = 'none';
  lazyCovers(list.parentElement!);
}

let focus: number | null = null;
let entries: NonNullable<Stats['anime']>['top'] = [];

function hallScale() {
  const stage = document.querySelector<HTMLElement>('[data-hall-stage]');
  return stage ? Math.min(1, stage.clientWidth / 1248) : 1;
}

function applyFocus() {
  const zoom = document.querySelector<HTMLElement>('[data-hall-zoom]');
  const panel = document.querySelector<HTMLElement>('[data-hall-panel]');
  const stage = document.querySelector<HTMLElement>('[data-hall-stage]');
  if (!zoom || !panel || !stage) return;
  const k = hallScale();
  const mobile = matchMedia('(max-width: 767px)').matches;
  stage.style.height = mobile ? '' : `${Math.round(580 * k)}px`;
  if (focus === null || mobile) {
    zoom.style.transform = `scale(${k})`;
  } else {
    const s = 1.18;
    const [x, y] = SPOTS[focus];
    zoom.style.transform = `scale(${k}) translate(${Math.round(400 - x * s)}px,${Math.round(290 - y * s)}px) scale(${s})`;
  }
  zoom.querySelectorAll<HTMLButtonElement>('.bub').forEach((b, i) => {
    const sel = focus === i;
    b.setAttribute('aria-pressed', String(sel));
    b.style.opacity = focus === null || sel ? '1' : '0.18';
    const core = b.querySelector<HTMLElement>('.bub-core');
    if (core) core.style.boxShadow = `0 0 ${sel ? 70 : i === 0 ? 46 : 24}px ${core.dataset.glow}, inset 0 1px 0 rgba(252,252,252,.45)`;
  });
  if (focus === null) {
    panel.hidden = true;
    return;
  }
  const e = entries[focus];
  panel.hidden = false;
  panel.querySelector('[data-p-rank]')!.textContent = `Rank #${focus + 1} of all time`;
  panel.querySelector('[data-p-title]')!.textContent = e.title;
  panel.querySelector('[data-p-rating]')!.textContent = `${e.rating}/10`;
  const meta = panel.querySelector('[data-p-meta]')!;
  meta.replaceChildren();
  if (e.genres?.length) meta.append(h('span', {}, e.genres.join(' · ')));
  if (e.episodes) meta.append(h('span', {}, `${e.episodes} episodes`));
  if (e.finishedAt) meta.append(h('span', {}, `finished ${fmtDate(e.finishedAt)}`));
  const review = panel.querySelector<HTMLElement>('[data-p-review]');
  if (review) {
    review.hidden = !e.review;
    // add quotation marks unless the review is already a quote
    const quoted = !!e.review && /^["“‘']/.test(e.review.trim());
    review.textContent = e.review ? (quoted ? e.review : `“${e.review}”`) : '';
  }
  // restart the rise animation
  panel.style.animation = 'none';
  void panel.offsetWidth;
  panel.style.animation = '';
}

function fillHall(s: Stats | null) {
  const zoom = document.querySelector<HTMLElement>('[data-hall-zoom]');
  if (!zoom) return;
  zoom.replaceChildren();
  // stats.json already has them in rank order (rating, then my pinned picks), so keep that order
  entries = (s?.anime?.top ?? []).slice(0, SPOTS.length);
  if (!entries.length) {
    zoom.append(h('p', { class: 'empty' }, 'No ratings yet.'));
    return;
  }
  entries.forEach((e, i) => {
    const [x, y, size] = SPOTS[i];
    const c = PAL[i === 0 ? 0 : i < 3 ? 1 : 2];
    // the smallest bubbles show the title up to its colon ('Code Geass'); the panel has the full name
    const small = size < 135;
    const title = small ? e.title.split(/\s*:\s+/)[0] : e.title;
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'bub',
        'aria-pressed': 'false',
        'aria-label': `Rank ${i + 1}, ${e.title}, ${e.rating} out of 10`,
        style: `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`,
      },
      h(
        'span',
        { class: 'bub-in', 'data-reveal': 'pop', style: `--d:${0.2 + i * 0.12}s` },
        h(
          'span',
          { class: 'bub-in bob', style: `animation-duration:${6 + (i % 3) * 1.1}s;animation-delay:${-i * 0.9}s` },
          h(
            'span',
            {
              class: 'bub-core',
              'data-glow': c[2],
              // poster behind a tinted glass so the rank and title stay readable
              'data-cover': safeCover(e.cover) && `background:radial-gradient(circle at 35% 28%, ${c[0]}55, ${c[1]}dd 72%), url("${e.cover}") center / cover`,
              style: `background:radial-gradient(circle at 35% 28%, ${c[0]}, ${c[1]} 72%)`,
            },
            h('span', { class: 'bub-rank', style: `font-size:${i === 0 ? 52 : i < 3 ? 40 : small ? 24 : 30}px` }, `#${i + 1}`),
            h('span', { class: 'bub-title', style: `font-size:${i === 0 ? 17 : small ? 12 : 14}px` }, title),
            h('span', { class: 'bub-rating' }, `${e.rating}/10`),
          ),
        ),
      ),
    );
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      focus = focus === i ? null : i;
      applyFocus();
    });
    zoom.append(btn);
  });
  applyFocus();
  lazyCovers(zoom.parentElement!);
  // new [data-reveal] nodes: let the shared observer pick them up
  document.dispatchEvent(new CustomEvent('koralabs:reveal-refresh'));
}

function bindHall() {
  const hall = document.querySelector<HTMLElement>('[data-hall]');
  if (!hall) return;
  const clear = () => {
    if (focus === null) return;
    const prev = focus;
    focus = null;
    applyFocus();
    hall.querySelectorAll<HTMLButtonElement>('.bub')[prev]?.focus();
  };
  hall.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-hall-panel]')) clear();
  });
  hall.querySelector('[data-hall-back]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    clear();
  });
  hall.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') clear();
  });
}

/* ---------------- Binged this month: the 10 most recently watched shows, bar = how far through each show I am ---------------- */
function fillLineup(s: Stats | null) {
  const list = document.querySelector<HTMLElement>('[data-lineup]');
  if (!list) return;
  list.replaceChildren();
  const shows = [...(s?.anime?.recent ?? [])].sort((x, y) => +new Date(y.watchedAt) - +new Date(x.watchedAt)).slice(0, 10);
  if (!shows.length) {
    list.append(h('li', { class: 'empty' }, 'Nothing watched yet this month.'));
    return;
  }
  shows.forEach((x, i) => {
    // all-time progress: watched / episodes in the library (smaller over bigger)
    const total = x.showTotal ?? 0;
    const seen = Math.min(x.showWatched ?? 0, total || Infinity);
    const frac = total ? seen / total : 0;
    const c = PAL[i % 3];
    list.append(
      h(
        'li',
        { 'data-reveal': 'left', style: `--d:${(0.05 + i * 0.06).toFixed(2)}s` },
        h(
          'span',
          { class: 'lu-art', 'aria-hidden': 'true', style: `animation-duration:${(5.5 + (i % 4) * 0.9).toFixed(1)}s;animation-delay:${(-i * 0.7).toFixed(1)}s` },
          h('span', { class: 'lu-disc', 'data-cover': safeCover(x.cover) && `background-image:url("${x.cover}")` }),
        ),
        h('span', { class: 'lu-rank', style: `color:${i === 0 ? '#D4CCFF' : i < 3 ? '#A8F7FD' : '#8E86B0'}` }, String(i + 1)),
        h(
          'div',
          { class: 'lu-bar' },
          h('div', { class: 'lu-fill', style: `width:${Math.max(6, Math.round(frac * 100))}%;background:linear-gradient(90deg, ${c[1]}aa, ${c[2]})` }),
          h(
            'div',
            { class: 'lu-text' },
            h('span', { class: 'lu-title' }, x.title, h('span', {}, ` · S${x.season} E${x.episode}`)),
            h('span', { class: 'lu-eps', 'aria-label': total ? `${seen} of ${total} episodes watched` : undefined }, total ? `${seen} / ${total} eps` : ''),
          ),
        ),
      ),
    );
  });
  lazyCovers(list);
}

let takesAbort: AbortController | null = null;

let resizeBound = false;
async function init() {
  if (!document.querySelector('[data-anime]')) return;
  focus = null;
  bindHall();
  takesAbort?.abort();
  takesAbort = new AbortController();
  if (!resizeBound) {
    resizeBound = true;
    addEventListener('resize', () => document.querySelector('[data-anime]') && applyFocus(), { passive: true });
  }
  const res = await loadStats();
  renderSynced(res);
  fillHero(res.stats, res.fresh);
  fillRiver(res.stats);
  fillLineup(res.stats);
  initHotTakes(res.stats?.anime?.reviews ?? [], takesAbort.signal);
  fillHall(res.stats);
}
document.addEventListener('astro:page-load', init);
// stop the black hole and constellation listeners when the page is swapped out
document.addEventListener('astro:before-swap', () => takesAbort?.abort());
