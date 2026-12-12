// /markets runtime. Ported from Markets.dc.html renderVals():
//  - galaxy zoom (s = 1.7) + holding panel with a self-drawing sparkline
//  - market tide: level maps today's % to a band around half full, wave speed/height maps volatility,
//    negative days crack the glass and leak (bigger fall = more cracks, faster drips)
//  - compounding calculator (pure client-side maths, no personal data)
//  - the wire: ticker tape + news cards
// Percentages only: nothing here shows amounts of money except the hypothetical calculator.
import notesFile from '../data/holdings.json';
import { loadStats, renderSynced, type Stats } from '../lib/stats';

type Markets = NonNullable<Stats['markets']>;
type Holding = Markets['holdings'][number];
type Kind = 'index' | 'stock' | 'other';
const TYPES: Record<Kind, { label: string; hi: string; fill: string; glow: string }> = {
  index: { label: 'Index fund', hi: '#CCFFF6', fill: '#0F8F84', glow: '#5EEAD4' },
  stock: { label: 'Single stock', hi: '#D4CCFF', fill: '#5B4BC4', glow: '#9A8CF5' },
  other: { label: 'Other', hi: '#FFFFFF', fill: '#6F93A0', glow: '#E6FBFF' },
};
/** Hand-written notes per ticker: why I hold it, optional name/type overrides. */
const NOTES = (notesFile as { notes: Record<string, { why?: string; name?: string; type?: Kind }> }).notes;
const MAX_PLANETS = 8;
const REST = '__rest';
const ZOOM = 1.7;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = () => matchMedia('(max-width: 767px)').matches;
const MINUS = '−';
const pct = (n: number | undefined, dp = 1) =>
  n == null || !Number.isFinite(n) ? '—' : `${n > 0 ? '+' : n < 0 ? MINUS : ''}${Math.abs(n).toFixed(dp)}%`;
const arrow = (n: number) => (n > 0.05 ? '▲' : n < -0.05 ? '▼' : '•');
const weightLabel = (w: number) => `${w < 10 ? w.toFixed(1).replace(/\.0$/, '') : Math.round(w)}%`;

function h(tag: string, attrs: Record<string, string | undefined> = {}, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}
const svg = (tag: string, attrs: Record<string, string>) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

interface Planet extends Holding {
  why: string;
  /** for the "Everything else" planet: how many holdings it folds together */
  count?: number;
  x: number;
  y: number;
}

let live: Markets | undefined;
let planets: Planet[] = [];
let focus: string | null = null;
let cleanup: (() => void) | null = null;
let signal: AbortSignal | undefined;

/* ---------------- Galaxy ---------------- */
function sparkPath(values: number[]) {
  if (values.length < 2) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 360, 62 - ((v - min) / span) * 54]);
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

/** Largest holdings as planets (biggest three on the inner orbit), the rest folded into one. */
function layout(holdings: Holding[]): Planet[] {
  const sorted = [...holdings].sort((a, b) => b.weightPct - a.weightPct);
  const shown: (Holding & { count?: number })[] = sorted.slice(0, sorted.length > MAX_PLANETS ? MAX_PLANETS - 1 : MAX_PLANETS);
  const rest = sorted.slice(shown.length);
  if (rest.length) {
    const w = rest.reduce((a, x) => a + x.weightPct, 0) || 1;
    const avg = (k: 'sinceBoughtPct' | 'todayPct') => rest.reduce((a, x) => a + x[k] * x.weightPct, 0) / w;
    shown.push({ ticker: REST, name: `Everything else (${rest.length})`, type: 'other', weightPct: w, sinceBoughtPct: avg('sinceBoughtPct'), todayPct: avg('todayPct'), count: rest.length });
  }
  const inner = shown.slice(0, 3);
  const outer = shown.slice(3);
  const innerA = [-60, 65, 185];
  // Rotate the evenly spaced outer ring to keep it as far as possible from the inner planets' angles.
  const step = 360 / Math.max(1, outer.length);
  const angDist = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  let best = 8;
  let bestGap = -1;
  for (let off = 0; off < step; off += 2) {
    const gap = Math.min(...outer.map((_, i) => Math.min(...innerA.slice(0, inner.length).map((ia) => angDist(off + i * step, ia)))));
    if (gap > bestGap) [best, bestGap] = [off, gap];
  }
  const outerA = outer.length === 4 ? [8, 118, 232, 300] : outer.map((_, i) => best + i * step);
  return [...inner.map((p, i) => ({ p, r: 180, a: innerA[i] })), ...outer.map((p, i) => ({ p, r: 280, a: outerA[i] }))].map(({ p, r, a }) => {
    const note = NOTES[p.ticker] ?? {};
    return {
      ...p,
      name: note.name ?? p.name,
      type: note.type ?? p.type,
      why: note.why ?? '',
      x: Math.round(330 + Math.cos((a * Math.PI) / 180) * r),
      y: Math.round(330 + Math.sin((a * Math.PI) / 180) * r),
    };
  });
}

function buildGalaxy(m: Markets | undefined) {
  const galaxy = document.querySelector<HTMLElement>('[data-galaxy]');
  if (!galaxy) return;
  galaxy.querySelectorAll('[data-holding]').forEach((n) => n.remove());
  planets = m?.holdings?.length ? layout(m.holdings) : [];
  const core = document.querySelector('[data-portfolio-pct]');
  if (core) core.textContent = pct(m?.portfolioPct);
  planets.forEach((p, i) => {
    const t = TYPES[p.type] ?? TYPES.other;
    const size = Math.round(Math.max(46, Math.min(150, 40 + p.weightPct * 2.6)));
    const box = Math.max(size, 90);
    const glowR = Math.round(22 + Math.min(40, p.weightPct));
    const label = p.ticker === REST ? 'MORE' : p.ticker;
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'planet',
        'data-holding': p.ticker,
        'aria-pressed': 'false',
        'aria-label': `${p.name} (${t.label}), about ${weightLabel(p.weightPct)} of portfolio, ${pct(p.todayPct)} today`,
        style: `left:${p.x - box / 2}px;top:${p.y - size / 2}px;width:${box}px`,
      },
      h(
        'span',
        { class: 'bob', style: `animation-duration:${5.5 + (i % 4) * 0.8}s;animation-delay:${-i * 0.7}s` },
        h(
          'span',
          {
            class: 'pcore',
            'data-glow': t.glow,
            'data-glow-r': String(glowR),
            // today's move changes lightness, not hue
            style: `width:${size}px;height:${size}px;background:radial-gradient(circle at 35% 28%, ${t.hi}, ${t.fill} 72%);box-shadow:0 0 ${glowR}px ${t.glow}, inset 0 1px 0 rgba(252,252,252,.45);filter:brightness(${(1 + Math.max(-0.25, Math.min(0.25, p.todayPct / 10))).toFixed(2)})`,
          },
          h('span', { class: 'tk' }, label),
          h('span', { class: 'wt', style: `font-size:${size > 90 ? 14 : 12}px` }, weightLabel(p.weightPct)),
          h('span', { class: 'move', 'aria-hidden': 'true' }, `${arrow(p.todayPct)} ${pct(p.todayPct)}`),
        ),
      ),
    );
    btn.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        focus = focus === p.ticker ? null : p.ticker;
        applyFocus();
      },
      { signal },
    );
    galaxy.append(btn);
  });
}

function applyFocus() {
  const galaxy = document.querySelector<HTMLElement>('[data-galaxy]');
  const panel = document.querySelector<HTMLElement>('[data-mk-panel]');
  if (!galaxy || !panel) return;
  const p = focus ? planets.find((x) => x.ticker === focus) : undefined;
  const btn = p ? galaxy.querySelector<HTMLElement>(`[data-holding="${CSS.escape(p.ticker)}"]`) : null;
  galaxy.classList.toggle('focused', !!btn);
  document.querySelector('[data-mk-intro]')?.classList.toggle('dim', !!btn);
  document.querySelector('[data-mk-core]')?.classList.toggle('dim', !!btn);
  galaxy.querySelectorAll<HTMLElement>('[data-holding]').forEach((b) => {
    const on = b === btn;
    b.setAttribute('aria-pressed', String(on));
    const core = b.querySelector<HTMLElement>('.pcore')!;
    core.style.boxShadow = `0 0 ${on ? 60 : core.dataset.glowR}px ${core.dataset.glow}, inset 0 1px 0 rgba(252,252,252,.45)`;
  });
  galaxy.style.transform =
    p && btn && !mobile()
      ? `translate(${Math.round(330 - p.x * ZOOM)}px,${Math.round(330 - p.y * ZOOM)}px) scale(${ZOOM})`
      : 'translate(0px,0px) scale(1)';
  if (!p || !btn) {
    panel.hidden = true;
    return;
  }
  const t = TYPES[p.type] ?? TYPES.other;
  panel.hidden = false;
  panel.style.animation = 'none';
  void panel.offsetWidth;
  panel.style.animation = '';
  const type = panel.querySelector<HTMLElement>('[data-p-type]')!;
  type.textContent = p.count ? `${p.count} smaller holdings` : t.label;
  type.style.color = t.glow;
  panel.querySelector('[data-p-name]')!.textContent = p.name;
  panel.querySelector('[data-p-ticker]')!.textContent = p.ticker === REST ? '' : p.ticker;
  panel.querySelector('[data-p-weight]')!.textContent = weightLabel(p.weightPct);
  panel.querySelector('[data-p-since]')!.textContent = pct(p.sinceBoughtPct);
  panel.querySelector('[data-p-today]')!.textContent = `${arrow(p.todayPct)} ${pct(p.todayPct)}`;
  const sp = panel.querySelector<SVGPathElement>('[data-p-spark]')!;
  const sSvg = panel.querySelector<SVGSVGElement>('[data-p-spark-svg]')!;
  if (p.spark && p.spark.length > 1) {
    sSvg.style.display = '';
    sSvg.setAttribute('aria-label', `${p.name}: price over the last year, ${pct(((p.spark.at(-1)! - p.spark[0]) / p.spark[0]) * 100)}`);
    sp.setAttribute('d', sparkPath(p.spark));
    sp.classList.remove('draw');
    void sp.getBoundingClientRect();
    if (!reduced()) sp.classList.add('draw');
  } else {
    sSvg.style.display = 'none';
  }
  const why = panel.querySelector<HTMLElement>('[data-p-why-wrap]')!;
  why.hidden = !p.why;
  panel.querySelector('[data-p-why]')!.textContent = p.why;
}

/* ---------------- Tide ---------------- */
const VESSEL_COLOURS = [
  ['#5EEAD4', '#0B3A47'],
  ['#30D8F0', '#0B2A47'],
  ['#9A8CF5', '#1A1240'],
];
const CRACKS = [
  'M58,281 L74,250 L66,231 L88,204 L81,183 L101,158 L96,140',
  'M74,250 L98,244 L112,252',
  'M88,204 L110,210',
  'M81,183 L62,170 L56,176',
  'M332,0 L322,22 L330,38',
  'M300,281 L292,256 L306,236 L298,214',
];

function fillTide(m: Markets | undefined) {
  const box = document.querySelector<HTMLElement>('[data-vessels]');
  if (!box) return;
  box.replaceChildren();
  const indices = m?.indices ?? [];
  if (!indices.length) {
    box.append(h('p', { class: 'empty' }, 'Market data unavailable right now.'));
    return;
  }
  indices.forEach((ix, i) => {
    const [top, bottom] = VESSEL_COLOURS[i % VESSEL_COLOURS.length];
    const neg = ix.todayPct < 0;
    const vol = Math.max(0, Math.min(1, ix.volatility ?? 0.3));
    const level = 50 + (Math.max(-3, Math.min(3, ix.todayPct)) / 3) * 30;
    const amp = 4 + vol * 14;
    const a1 = (20 - amp).toFixed(0);
    const a2 = (20 + amp).toFixed(0);
    const wave = svg('svg', { class: 'wave', viewBox: '0 0 800 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    (wave as SVGSVGElement).style.animationDuration = `${(9 - vol * 5).toFixed(1)}s`;
    wave.append(
      svg('path', {
        d: `M0,20 C50,${a1} 150,${a2} 200,20 C250,${a1} 350,${a2} 400,20 C450,${a1} 550,${a2} 600,20 C650,${a1} 750,${a2} 800,20 L800,40 L0,40 Z`,
        fill: top,
      }),
    );
    const liquid = h('div', { class: 'liquid', 'aria-hidden': 'true', style: `background:linear-gradient(180deg, ${top}, ${bottom})` }, wave);
    // the move itself is colour coded (green up, red down) on a dark pill so it reads over any liquid
    const dir = ix.todayPct > 0 ? 'up' : neg ? 'down' : 'flat';
    const move = h('span', { class: `v-move ${dir}` }, `${arrow(ix.todayPct)} ${pct(ix.todayPct)}`);
    const label = h('span', { class: 'v-label' }, move, ` today${neg ? ' · leaking' : ''}`);
    const glass = h(
      'div',
      { class: 'glass-v' },
      liquid,
      h('div', { class: 'v-text' }, h('span', { class: 'v-name' }, ix.name), label),
    );
    const vessel = h('div', { class: `vessel${neg ? ' neg' : ''}`, 'data-reveal': '', style: `--d:${(0.1 + i * 0.12).toFixed(2)}s` }, glass);
    if (neg) {
      const fall = Math.abs(ix.todayPct);
      const count = Math.min(CRACKS.length, 2 + Math.ceil(fall / 0.5));
      const cracks = svg('svg', { class: 'cracks', viewBox: '0 0 380 280', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      const g = svg('g', {
        fill: 'none',
        stroke: 'rgba(230,251,255,.75)',
        'stroke-width': '1.4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        style: 'filter: drop-shadow(0 0 4px rgba(230,251,255,.8))',
      });
      CRACKS.slice(0, count).forEach((d, k) => {
        const p = svg('path', { class: 'crack', d });
        (p as SVGPathElement).style.animationDelay = `${k ? 0.2 + k * 0.15 : 0}s`;
        g.append(p);
      });
      cracks.append(g);
      glass.append(cracks);
      const speed = Math.max(1, 2.6 / (1 + fall / 2));
      const leak = h('div', { class: 'leak', 'aria-hidden': 'true' });
      [52, 60, 55].forEach((left, k) =>
        leak.append(h('span', { class: 'drip', style: `left:${left}px;background:${top};box-shadow:0 0 8px ${top};animation-duration:${speed.toFixed(2)}s;animation-delay:${(k * speed) / 3}s` })),
      );
      leak.append(h('span', { class: 'puddle', style: `background:radial-gradient(ellipse, ${top}, transparent 70%)` }));
      vessel.append(leak);
    }
    box.append(vessel);
    requestAnimationFrame(() => requestAnimationFrame(() => (liquid.style.height = `${level.toFixed(0)}%`)));
  });
  const summary = document.querySelector('[data-summary]');
  if (summary) summary.textContent = m?.summary || 'No summary tonight.';
}

/* ---------------- Calculator ---------------- */
function bindCalc(signal: AbortSignal) {
  const root = document.querySelector<HTMLElement>('[data-calc]');
  if (!root) return;
  const inputs = [...root.querySelectorAll<HTMLInputElement>('input[data-key]')];
  const gbp = (v: number) => `£${Math.round(v).toLocaleString('en-GB')}`;
  const fv = (m: number, yrs: number, p: number) => {
    const r = p / 100 / 12;
    const n = yrs * 12;
    return r === 0 ? m * n : m * ((Math.pow(1 + r, n) - 1) / r);
  };
  const update = () => {
    const v = Object.fromEntries(inputs.map((i) => [i.dataset.key!, Number(i.value)])) as Record<'m' | 'y' | 'g' | 'c', number>;
    const shown: Record<string, string> = { m: gbp(v.m), y: `${v.y} years`, g: `${v.g}%`, c: `${v.c}%` };
    root.querySelectorAll<HTMLElement>('[data-shown]').forEach((s) => (s.textContent = shown[s.dataset.shown!]));
    const invested = v.m * v.y * 12;
    const fvI = fv(v.m, v.y, v.g);
    const fvC = fv(v.m, v.y, v.c);
    const max = Math.max(fvI, fvC, 1);
    const setTank = (k: string, val: number) => {
      const liquid = root.querySelector<HTMLElement>(`[data-tank="${k}"]`);
      if (liquid) liquid.style.height = `${Math.max(4, Math.round((val / max) * 88))}%`;
      const label = root.querySelector(`[data-tank-v="${k}"]`);
      if (label) label.textContent = gbp(val);
    };
    setTank('invest', fvI);
    setTank('cash', fvC);
    const s = root.querySelector<HTMLElement>('[data-calc-sentence]')!;
    s.replaceChildren(
      "You'd put in ",
      h('b', {}, gbp(invested)),
      '. Invested, that could become ',
      h('b', { class: 'teal' }, gbp(fvI)),
      ', about ',
      h('b', {}, gbp(Math.max(0, fvI - fvC))),
      ' more than the cash route.',
    );
  };
  inputs.forEach((i) => i.addEventListener('input', update, { signal }));
  update();
}

/* ---------------- Wire ---------------- */
function ago(iso: string) {
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  if (!Number.isFinite(m)) return '';
  if (m < 60) return `${Math.max(1, Math.round(m))} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)}h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const safeUrl = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

function fillWire(m: Markets | undefined) {
  const tape = document.querySelector<HTMLElement>('[data-tape]');
  const news = document.querySelector<HTMLElement>('[data-news]');
  if (tape) {
    tape.replaceChildren();
    const items = [
      ...(m?.indices ?? []).map((x) => ({ sym: x.name, pct: x.todayPct })),
      ...(m?.holdings ?? []).map((x) => ({ sym: x.ticker, pct: x.todayPct })),
      ...(m?.tape ?? []),
    ];
    const one = items.map((x, i) =>
      h('span', { class: 't' }, x.sym, h('span', { style: `color:${i % 2 ? '#C9C1FF' : '#5EEAD4'}` }, `${arrow(x.pct)} ${pct(x.pct, 2)}`)),
    );
    if (!one.length) tape.append(h('span', { class: 't' }, 'Prices unavailable right now'));
    tape.append(...one);
    // duplicate for a seamless loop, hidden from assistive tech
    if (one.length && !reduced()) {
      const copy = h('span', { 'aria-hidden': 'true', style: 'display:contents' });
      one.forEach((n) => copy.append(n.cloneNode(true)));
      tape.append(copy);
    }
  }
  if (!news) return;
  news.replaceChildren();
  const list = [...(m?.news ?? [])].sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt)).slice(0, 8);
  if (!list.length) {
    news.append(h('p', { class: 'empty' }, 'No news picked up today.'));
    return;
  }
  list.forEach((n, i) => {
    const url = safeUrl(n.url);
    const colour = i % 3 === 1 ? '#9A8CF5' : '#5EEAD4';
    const meta = h('span', { class: 'n-meta' }, `${n.source} · ${ago(n.publishedAt)}`);
    if (n.inPortfolio) meta.append(h('span', { class: 'mine' }, 'in my portfolio'));
    const headline = url ? h('a', { href: url, rel: 'noopener nofollow', target: '_blank' }, n.headline) : n.headline;
    const foot = h('div', { class: 'n-foot' }, ...n.tickers.map((t) => h('span', { class: 'chip' }, t)));
    if (url) foot.append(h('a', { class: 'read', href: url, rel: 'noopener nofollow', target: '_blank' }, `Read on ${n.source} →`));
    news.append(
      h(
        'article',
        { 'data-reveal': i % 2 ? 'right' : 'left', style: `--d:${(0.1 + (i >> 1) * 0.12).toFixed(2)}s` },
        h('span', { class: 'n-dot', 'aria-hidden': 'true', style: `background:${colour};box-shadow:0 0 10px ${colour};animation-delay:${-i * 0.4}s` }),
        meta,
        h('h3', {}, headline),
        h('p', { class: 'take' }, h('span', {}, 'my take ›'), ` ${n.take}`),
        foot,
      ),
    );
  });
}

/* ---------------- init ---------------- */
function init() {
  cleanup?.();
  cleanup = null;
  const root = document.querySelector<HTMLElement>('[data-markets]');
  if (!root) return;
  focus = null;
  const ac = new AbortController();
  signal = ac.signal;
  cleanup = () => ac.abort();
  const clear = () => {
    if (!focus) return;
    const prev = focus;
    focus = null;
    applyFocus();
    root.querySelector<HTMLElement>(`[data-holding="${CSS.escape(prev)}"]`)?.focus({ preventScroll: true });
  };
  root.querySelector('[data-galaxy-section]')?.addEventListener(
    'click',
    (e) => {
      if (!(e.target as Element).closest('[data-mk-panel]')) clear();
    },
    { signal },
  );
  root.querySelector('[data-mk-back]')?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      clear();
    },
    { signal },
  );
  document.addEventListener('keydown', (e) => e.key === 'Escape' && clear(), { signal });
  bindCalc(signal);

  loadStats().then((res) => {
    live = res.stats?.markets;
    renderSynced(res);
    buildGalaxy(live);
    const badge = root.querySelector<HTMLElement>('[data-sample-badge]');
    if (badge) badge.hidden = !res.stats?.sample;
    const asOf = root.querySelector('[data-prices-asof]');
    if (asOf && live?.pricesAsOf) {
      const d = new Date(`${live.pricesAsOf}T12:00:00Z`);
      if (!Number.isNaN(d.getTime())) asOf.textContent = ` (${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})`;
    }
    fillTide(live);
    fillWire(live);
    document.dispatchEvent(new CustomEvent('koralabs:reveal-refresh'));
  });
}
document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = null;
});
