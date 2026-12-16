// The constellation scrollbar (components/Starbar.astro). Mouse users only; touch keeps the native one.
// The figure is laid out only when the page changes size. Scrolling moves the travelling star with a
// transform and shortens the dash offset of the lit line; nothing else changes per frame.

const root = document.documentElement;
const fineMq = matchMedia('(hover: hover) and (pointer: fine)');

type Star = { el: HTMLElement; x: number; y: number; at: number; jump: number; lit: boolean };
type Els = { bar: HTMLElement; path: SVGPathElement; lit: SVGPathElement; stars: HTMLElement; comet: HTMLElement };
let els: Els | null = null;
let stars: Star[] = [];
let seg: number[] = []; // length of the line from star i to i+1
let cum: number[] = []; // length of the line up to star i
let total = 0;
let raf = 0;
let idle = 0;
let abort: AbortController | null = null;

// zig-zag across the figure's width, like a hand-drawn constellation (fractions of the width)
const ZIG = [0.32, 0.72, 0.22, 0.62, 0.38, 0.8, 0.26, 0.68, 0.44, 0.76, 0.3, 0.6];

// a short name for a section: an explicit name, its heading, or "top" for the first one
function label(s: HTMLElement, i: number) {
  if (i === 0) return 'top';
  const h = s.querySelector<HTMLElement>('h2, h1, h3, [class*="title"]');
  const t = (s.dataset.sbLabel || s.getAttribute('aria-label') || h?.getAttribute('aria-label') || h?.innerText || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return t.length > 30 ? t.slice(0, 29) + '…' : t;
}

function measure() {
  if (!els) return;
  const docH = root.scrollHeight;
  const viewH = innerHeight;
  const on = fineMq.matches && docH > viewH + 4;
  root.classList.toggle('has-starbar', on);
  if (!on) return;
  const max = docH - viewH;
  const w = els.bar.clientWidth;
  const h = els.bar.clientHeight;

  // each top-level section is a star; it is "reached" when its top gets to the middle of the screen
  const sections = [...document.querySelectorAll<HTMLElement>('.near section')].filter(
    (s) => s.offsetHeight > 120 && !s.parentElement?.closest('section'),
  );
  const points: { at: number; jump: number; name: string }[] = [];
  sections.forEach((s, i) => {
    const top = s.getBoundingClientRect().top + scrollY;
    const at = i === 0 ? 0 : Math.min(max, Math.max(0, top - viewH / 2));
    if (points.length && at - points[points.length - 1].at < 1) return;
    points.push({ at, jump: i === 0 ? 0 : Math.max(0, top - 24), name: label(s, i) });
  });
  // the last star is always the bottom of the page
  if (!points.length || max - points[points.length - 1].at > 40) points.push({ at: max, jump: max, name: 'the end' });
  if (points.length === 1) points.unshift({ at: 0, jump: 0, name: 'top' });

  // place the stars evenly down the figure, zig-zagging; reuse elements so hover survives a re-measure
  const old = stars;
  const n = points.length;
  stars = points.map((p, i) => {
    const prev = old[i];
    const el = prev?.el ?? els!.stars.appendChild(document.createElement('span'));
    const x = ZIG[i % ZIG.length] * w;
    const y = 10 + (i / (n - 1)) * (h - 20);
    el.className = prev?.lit ? 'cs-star lit' : 'cs-star';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--tw', `${2.6 + ((i * 7) % 5) * 0.45}s`);
    el.style.setProperty('--twd', `-${(i * 1.3) % 3}s`);
    if (p.name) el.dataset.label = p.name;
    else delete el.dataset.label;
    return { el, x, y, at: p.at, jump: p.jump, lit: prev?.lit ?? false };
  });
  for (const s of old.slice(n)) s.el.remove();

  seg = [];
  cum = [0];
  for (let i = 0; i < n - 1; i++) {
    seg.push(Math.hypot(stars[i + 1].x - stars[i].x, stars[i + 1].y - stars[i].y));
    cum.push(cum[i] + seg[i]);
  }
  total = cum[n - 1];
  const d = stars.map((s, i) => `${i ? 'L' : 'M'}${s.x.toFixed(1)} ${s.y.toFixed(1)}`).join('');
  els.path.setAttribute('d', d);
  els.lit.setAttribute('d', d);
  els.lit.style.strokeDasharray = `${total} ${total}`;
  update();
}

// which segment the scroll position is on, and how far along it
function locate(y: number) {
  let i = 0;
  while (i < stars.length - 2 && y >= stars[i + 1].at) i++;
  const a = stars[i].at;
  const b = stars[i + 1].at;
  return { i, f: b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 1 };
}

function update() {
  raf = 0;
  if (!els || stars.length < 2) return;
  const y = scrollY;
  const { i, f } = locate(y);
  const a = stars[i];
  const b = stars[i + 1];
  els.comet.style.transform = `translate3d(${a.x + (b.x - a.x) * f}px,${a.y + (b.y - a.y) * f}px,0)`;
  els.lit.style.strokeDashoffset = `${total - (cum[i] + seg[i] * f)}`;
  for (const s of stars) {
    const lit = y >= s.at - 1;
    if (lit !== s.lit) s.el.classList.toggle('lit', (s.lit = lit));
  }
}

const schedule = () => {
  if (!raf) raf = requestAnimationFrame(update);
};

function wake() {
  if (!els) return;
  els.bar.classList.add('awake');
  clearTimeout(idle);
  idle = window.setTimeout(() => els?.bar.classList.remove('awake'), 1400);
}

// the scroll position for a point on the figure, by height: follows the line between the stars around it
function scrollForY(py: number) {
  let i = 0;
  while (i < stars.length - 2 && py >= stars[i + 1].y) i++;
  const a = stars[i];
  const b = stars[i + 1];
  const f = Math.min(1, Math.max(0, (py - a.y) / (b.y - a.y)));
  return a.at + (b.at - a.at) * f;
}

function bind() {
  abort?.abort();
  const bar = document.querySelector<HTMLElement>('[data-starbar]');
  if (!bar) return;
  abort = new AbortController();
  const { signal } = abort;
  els = {
    bar,
    path: bar.querySelector('[data-cs-path]')!,
    lit: bar.querySelector('[data-cs-lit]')!,
    stars: bar.querySelector('[data-cs-stars]')!,
    comet: bar.querySelector('[data-cs-comet]')!,
  };
  stars = [];

  addEventListener(
    'scroll',
    () => {
      schedule();
      wake();
    },
    { passive: true, signal },
  );
  addEventListener('resize', measure, { signal });
  const ro = new ResizeObserver(() => measure());
  ro.observe(document.body);
  signal.addEventListener('abort', () => ro.disconnect());

  // click a star to fly to its section; press anywhere else on the figure and drag to scrub along it
  let dragging = false;
  const yIn = (e: PointerEvent) => e.clientY - bar.getBoundingClientRect().top;
  bar.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const star = stars.find((s) => s.el === e.target);
      if (star) return scrollTo({ top: star.jump });
      bar.setPointerCapture(e.pointerId);
      dragging = true;
      bar.classList.add('dragging');
      scrollTo({ top: scrollForY(yIn(e)), behavior: 'instant' });
    },
    { signal },
  );
  bar.addEventListener(
    'pointermove',
    (e) => {
      if (dragging) scrollTo({ top: scrollForY(yIn(e)), behavior: 'instant' });
    },
    { signal },
  );
  const end = () => {
    dragging = false;
    bar.classList.remove('dragging');
  };
  bar.addEventListener('pointerup', end, { signal });
  bar.addEventListener('pointercancel', end, { signal });

  measure();
}

fineMq.addEventListener('change', measure);
document.addEventListener('astro:page-load', bind);
document.addEventListener('astro:before-swap', () => {
  abort?.abort();
  els = null;
  stars = [];
});
