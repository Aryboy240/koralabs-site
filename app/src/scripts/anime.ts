// /anime runtime: fills the page from stats.json and runs the Hall of fame camera.
// Ported from Anime.dc.html renderVals() (spots, palette, hallZoom).
import { loadStats, renderSynced, type Stats } from '../lib/stats';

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
        style: `background:${safeCover(r.cover) ? `url("${r.cover}") center / cover, ` : ''}radial-gradient(circle at 35% 30%, ${c[0]}, ${c[1]} 70%);box-shadow:0 0 18px ${c[2]}, inset 0 1px 0 rgba(252,252,252,.4)`,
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
    review.textContent = e.review ? `“${e.review}”` : '';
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
              style: safeCover(e.cover)
                ? `background:radial-gradient(circle at 35% 28%, ${c[0]}55, ${c[1]}dd 72%), url("${e.cover}") center / cover`
                : `background:radial-gradient(circle at 35% 28%, ${c[0]}, ${c[1]} 72%)`,
            },
            h('span', { class: 'bub-rank', style: `font-size:${i === 0 ? 52 : i < 3 ? 40 : 30}px` }, `#${i + 1}`),
            h('span', { class: 'bub-title', style: `font-size:${i === 0 ? 17 : 14}px` }, e.title),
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

/* ---------------- Hot takes: my Plex reviews ---------------- */
type Review = NonNullable<NonNullable<Stats['anime']>['reviews']>[number];
const PAGE = 12;
let allReviews: Review[] = [];
let rvFilter = 'all';
let rvShown = PAGE;

/** Plex stars ×2 -> five stars with halves */
function stars(rating?: number) {
  const wrap = h('span', { class: 'rv-stars', 'aria-label': rating == null ? 'No star rating' : `${rating / 2} out of 5 stars` });
  for (let i = 1; i <= 5; i++) {
    const v = (rating ?? 0) / 2;
    wrap.append(h('span', { class: v >= i ? 'on' : v >= i - 0.5 ? 'half' : '', 'aria-hidden': 'true' }, '★'));
  }
  return wrap;
}

function inFilter(r: Review) {
  const st = (r.rating ?? 0) / 2;
  if (rvFilter === 'high') return st >= 4;
  if (rvFilter === 'mid') return st >= 3 && st < 4;
  if (rvFilter === 'low') return st < 3;
  return true;
}

function renderReviews() {
  const wall = document.querySelector<HTMLElement>('[data-reviews]');
  const more = document.querySelector<HTMLButtonElement>('[data-rv-more]');
  if (!wall) return;
  wall.replaceChildren();
  const list = allReviews.filter(inFilter);
  if (!list.length) {
    wall.append(h('li', { class: 'empty' }, allReviews.length ? 'Nothing in that range.' : 'No reviews yet.'));
    if (more) more.hidden = true;
    return;
  }
  list.slice(0, rvShown).forEach((r, i) => {
    const text = h('p', { class: `rv-text${r.spoilers ? ' spoiler' : ''}` }, r.text);
    const card = h(
      'button',
      {
        type: 'button',
        class: 'rv-card',
        'aria-expanded': 'false',
        style: `animation-duration:${(6 + (i % 4) * 0.8).toFixed(1)}s;animation-delay:${(-i * 0.6).toFixed(1)}s`,
      },
      h('span', { class: 'rv-poster', 'aria-hidden': 'true', style: safeCover(r.cover) ? `background-image:url("${r.cover}")` : undefined }),
      h(
        'span',
        { class: 'rv-body' },
        h('span', { class: 'rv-title' }, r.title),
        stars(r.rating),
        text,
        h('span', { class: 'rv-date' }, `${fmtDate(r.date)}${r.spoilers ? ' · spoilers, tap to reveal' : ''}`),
      ),
    );
    card.addEventListener('click', () => card.setAttribute('aria-expanded', String(card.getAttribute('aria-expanded') !== 'true')));
    wall.append(h('li', { 'data-reveal': '', style: `--d:${((i % PAGE) * 0.04).toFixed(2)}s` }, card));
  });
  if (more) more.hidden = list.length <= rvShown;
  document.dispatchEvent(new CustomEvent('koralabs:reveal-refresh'));
}

function fillReviews(s: Stats | null) {
  allReviews = s?.anime?.reviews ?? [];
  rvShown = PAGE;
  const section = document.querySelector<HTMLElement>('[data-reviews-section]');
  if (section) section.hidden = !allReviews.length;
  renderReviews();
}

function bindReviews() {
  document.querySelectorAll<HTMLButtonElement>('[data-rv-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      rvFilter = b.dataset.rvFilter || 'all';
      rvShown = PAGE;
      document.querySelectorAll('[data-rv-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      renderReviews();
    }),
  );
  document.querySelector('[data-rv-more]')?.addEventListener('click', () => {
    rvShown += PAGE;
    renderReviews();
  });
}

let resizeBound = false;
async function init() {
  if (!document.querySelector('[data-anime]')) return;
  focus = null;
  rvFilter = 'all';
  bindHall();
  bindReviews();
  if (!resizeBound) {
    resizeBound = true;
    addEventListener('resize', () => document.querySelector('[data-anime]') && applyFocus(), { passive: true });
  }
  const res = await loadStats();
  renderSynced(res);
  fillHero(res.stats, res.fresh);
  fillRiver(res.stats);
  fillReviews(res.stats);
  fillHall(res.stats);
}
document.addEventListener('astro:page-load', init);
