// Site-wide effects, ported from the mockups' Component class:
//   scr()            -> ASCII scramble on the h1 + subtitle
//   rAF loop         -> liquid blob cursor + three-layer parallax
//   revealSetup()    -> scroll reveal
//   startWarp/arrive -> planet "fling" page transition (over Astro's ClientRouter)
// Runs once per full load; per-page parts re-bind on `astro:page-load`.
import { navigate } from 'astro:transitions/client';
import { prefetch } from 'astro:prefetch';
import './offscreen';

const root = document.documentElement;
const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
const fineMq = matchMedia('(hover: hover) and (pointer: fine)');
const reduced = () => reduceMq.matches;

function setFlags() {
  root.classList.add('js');
  root.classList.toggle('has-cursor', fineMq.matches && !reduced());
}
setFlags();
reduceMq.addEventListener('change', setFlags);
fineMq.addEventListener('change', setFlags);
document.addEventListener('astro:after-swap', setFlags);

/* ------------------------------------------------------------------ */
/* Cursor + parallax: one rAF loop writing transforms directly.         */
/* ------------------------------------------------------------------ */
const target = { x: -300, y: -300 };
const trail = [0, 1, 2, 3, 4].map(() => ({ x: -300, y: -300 }));
const mouse = { x: 0, y: 0 };
const eased = { x: 0, y: 0 };
let press = 0;
let layers: { far: HTMLElement | null; mid: HTMLElement | null; near: HTMLElement | null } = { far: null, mid: null, near: null };
let cursorEls: { blobs: HTMLElement[]; lens: HTMLElement | null; dot: HTMLElement | null; goo: HTMLElement | null } = { blobs: [], lens: null, dot: null, goo: null };
let raf = 0;

function bindLayers() {
  layers = {
    far: document.querySelector('[data-layer="far"]'),
    mid: document.querySelector('[data-layer="mid"]'),
    near: document.querySelector('[data-layer="near"]'),
  };
  const c = document.getElementById('cursor');
  cursorEls = {
    blobs: c ? [...c.querySelectorAll<HTMLElement>('[data-cb]')] : [],
    lens: c?.querySelector('[data-lens]') ?? null,
    dot: c?.querySelector('[data-dot]') ?? null,
    goo: c?.querySelector('.goo') ?? null,
  };
}

const tr = (x: number, y: number) => `translate3d(${x}px,${y}px,0)`;

function frame() {
  raf = 0;
  const active = fineMq.matches && !reduced();
  if (!active) {
    for (const el of [layers.far, layers.mid, layers.near]) if (el) el.style.transform = '';
    return;
  }
  // the goo box (400px) is centred on the leading blob; the trail is drawn relative to it
  const gx = trail[0].x - 200;
  const gy = trail[0].y - 200;
  if (cursorEls.goo) cursorEls.goo.style.transform = tr(gx, gy);
  trail.forEach((q, i) => {
    const s = i ? trail[i - 1] : target;
    const k = i ? 0.3 : 0.34;
    q.x += (s.x - q.x) * k;
    q.y += (s.y - q.y) * k;
    const el = cursorEls.blobs[i];
    if (el) el.style.transform = tr(q.x - gx, q.y - gy);
  });
  if (cursorEls.dot) cursorEls.dot.style.transform = tr(target.x, target.y);
  press *= 0.9;
  if (cursorEls.lens) cursorEls.lens.style.transform = `${tr(trail[0].x, trail[0].y)} scale(${1 + press * 0.7})`;

  eased.x += (mouse.x - eased.x) * 0.06;
  eased.y += (mouse.y - eased.y) * 0.06;
  if (layers.far) layers.far.style.transform = tr(eased.x * -30, eased.y * -22);
  if (layers.mid) layers.mid.style.transform = tr(eased.x * -14, eased.y * -10);
  if (layers.near) layers.near.style.transform = tr(eased.x * 10, eased.y * 7);

  // Keep going until everything has settled (rAF also pauses itself in hidden tabs).
  const moving =
    Math.abs(mouse.x - eased.x) + Math.abs(mouse.y - eased.y) > 0.001 ||
    Math.abs(target.x - trail[4].x) + Math.abs(target.y - trail[4].y) > 0.3 ||
    press > 0.01;
  if (moving) kick();
}
function kick() {
  if (!raf) raf = requestAnimationFrame(frame);
}

document.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse') return;
    target.x = e.clientX;
    target.y = e.clientY;
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    kick();
  },
  { passive: true },
);
document.addEventListener('pointerdown', () => {
  press = 1;
  kick();
});
document.documentElement.addEventListener('mouseleave', () => {
  target.x = -300;
  target.y = -300;
  kick();
});

/* ------------------------------------------------------------------ */
/* Scroll reveal                                                       */
/* ------------------------------------------------------------------ */
let io: IntersectionObserver | null = null;

let scrollRevealTimer = 0;
function revealSetup() {
  io?.disconnect();
  const items = [...document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-hero-follow]):not(.in)')];
  if (reduced() || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in'));
    return;
  }
  io = new IntersectionObserver(
    (entries) =>
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io?.unobserve(en.target);
        }
      }),
    // start a little before an item scrolls into view, so it is already on its way in when you get there
    { threshold: 0, rootMargin: '0px 0px 12% 0px' },
  );
  items.forEach((el) => io!.observe(el));
}

/** After the first screen has played its staggered intro, later reveals drop their long delays (see global.css). */
function scrollRevealMode() {
  clearTimeout(scrollRevealTimer);
  root.classList.remove('reveal-scroll');
  scrollRevealTimer = window.setTimeout(() => root.classList.add('reveal-scroll'), 1800);
}

// Pages that build content from stats.json ask for new [data-reveal] nodes to be observed.
document.addEventListener('koralabs:reveal-refresh', revealSetup);

/** Hero content under the title follows it in once the scramble finishes. */
function revealHero() {
  document.querySelectorAll<HTMLElement>('[data-hero-follow]:not(.in)').forEach((el, i) => {
    if (!el.style.getPropertyValue('--d')) el.style.setProperty('--d', `${i * 0.12}s`);
    el.classList.add('in');
  });
}

/* ------------------------------------------------------------------ */
/* ASCII scramble: types in once, left to right, random leading edge.  */
/* ------------------------------------------------------------------ */
const CHARS = '!<>-_/[]{}=+*^?#%&$@01';
const MS_PER_CHAR = 9;
let scrToken = 0;

/** "3-12;20-25" -> ranges of struck-out characters (HeroTitle's ~~text~~) */
const parseMarks = (s?: string) =>
  (s ?? '')
    .split(';')
    .map((r) => r.split('-').map(Number))
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a) as [number, number][];

/** Writes typed text into el, wrapping any struck range that has been fully typed in a .struck-txt span. */
function writeTyped(el: HTMLElement, out: string, typed: number, marks: [number, number][]) {
  const done = marks.filter(([, b]) => typed >= b);
  if (!done.length) {
    el.textContent = out;
    return;
  }
  const kids: (string | HTMLElement)[] = [];
  let at = 0;
  for (const [a, b] of done) {
    kids.push(out.slice(at, a));
    const s = document.createElement('span');
    s.className = 'struck-txt';
    s.textContent = out.slice(a, b);
    kids.push(s);
    at = b;
  }
  kids.push(out.slice(at));
  // Once the spans exist, only update the text between them in place: re-inserting a span would restart its fade.
  const nodes = [...el.childNodes];
  const same =
    nodes.length === kids.length &&
    kids.every((k, i) =>
      typeof k === 'string' ? nodes[i].nodeType === Node.TEXT_NODE : nodes[i] instanceof HTMLElement && nodes[i].textContent === k.textContent,
    );
  if (same) kids.forEach((k, i) => typeof k === 'string' && nodes[i].nodeValue !== k && (nodes[i].nodeValue = k));
  else el.replaceChildren(...kids);
}

function scramble() {
  const token = ++scrToken;
  const els = [...document.querySelectorAll<HTMLElement>('[data-scramble]')].sort(
    (a, b) => Number(a.dataset.scramble || 0) - Number(b.dataset.scramble || 0),
  );
  if (!els.length) {
    revealHero();
    return;
  }
  if (reduced()) {
    els.forEach((el) => {
      const text = el.dataset.text ?? '';
      writeTyped(el, text, text.length, parseMarks(el.dataset.marks));
      el.classList.add('scr-on');
    });
    revealHero();
    return;
  }
  // Chain: each part starts as soon as the previous one ends.
  let at = performance.now() + Number(els[0].dataset.delay ?? 500);
  const parts = els.map((el) => {
    const text = el.dataset.text ?? '';
    const dur = Number(el.dataset.dur) || text.length * MS_PER_CHAR;
    const part = { el, text, start: at, dur, last: '', marks: parseMarks(el.dataset.marks) };
    at += dur;
    el.textContent = '';
    el.classList.add('scr-on');
    return part;
  });
  let lastNoise = 0;
  let noise = '';
  const tick = (now: number) => {
    if (token !== scrToken) return;
    if (now - lastNoise > 45) {
      noise = Array.from({ length: 5 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('');
      lastNoise = now;
    }
    let done = true;
    for (const p of parts) {
      const t = (now - p.start) / p.dur;
      let out: string;
      let typed = 0;
      if (t >= 1) {
        out = p.text;
        typed = p.text.length;
      } else if (t <= 0) {
        out = '';
        done = false;
      } else {
        done = false;
        const n = Math.floor(t * p.text.length);
        typed = n;
        out = p.text.slice(0, n);
        const tail = Math.min(5, p.text.length - n);
        for (let i = 0; i < tail; i++) out += p.text[n + i] === ' ' ? ' ' : noise[i];
        out += '▌';
      }
      if (out !== p.last) {
        if (p.marks.length) writeTyped(p.el, out, typed, p.marks);
        else p.el.textContent = out;
        p.last = out;
      }
    }
    if (done) revealHero();
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ------------------------------------------------------------------ */
/* Planet fling: the clicked planet flies to the centre and fills the  */
/* screen; the next page opens under it and it settles into place.     */
/* ------------------------------------------------------------------ */
let leaving = false;
const warpEl = () => document.getElementById('warp');

function coverTransform(r: DOMRect) {
  const W = innerWidth;
  const H = innerHeight;
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const S = Math.ceil((2.4 * Math.max(W, H)) / Math.max(r.width, 1));
  return `translate(${Math.round(W / 2 - cx)}px,${Math.round(H / 2 - cy)}px) scale(${S})`;
}

function placeWarp(w: HTMLElement, r: DOMRect) {
  w.style.left = `${r.left}px`;
  w.style.top = `${r.top}px`;
  w.style.width = `${r.width}px`;
  w.style.height = `${r.width}px`;
}

function fling(a: HTMLAnchorElement) {
  const href = a.href;
  leaving = true;
  prefetch(href, { ignoreSlowConnection: true });
  root.classList.add('leaving');
  const w = warpEl();
  if (reduced() || !w) {
    setTimeout(() => navigate(href), 180);
    return;
  }
  const core = a.querySelector<HTMLElement>('[data-core]') ?? a;
  const r = core.getBoundingClientRect();
  const hi = a.dataset.hi ?? '#30D8F0';
  const fill = a.dataset.fill ?? '#0B0A1E';
  w.style.transition = 'none';
  w.style.transform = 'none';
  w.style.opacity = '1';
  w.style.background = `radial-gradient(circle at 35% 30%, ${hi}, ${fill} 70%)`;
  w.style.boxShadow = `0 0 80px ${hi}`;
  placeWarp(w, r);
  w.style.display = 'block';
  void w.offsetWidth;
  w.style.transition = 'transform .95s var(--ease-fling)';
  w.style.transform = coverTransform(r);
  w.dataset.state = 'covering';
  setTimeout(() => navigate(href), 980);
}

function arrive() {
  const w = warpEl();
  if (!w || w.dataset.state !== 'covering') return;
  w.dataset.state = 'arriving';
  const el = document.querySelector<HTMLElement>('[data-arrive]');
  const r = el
    ? el.getBoundingClientRect()
    : new DOMRect(innerWidth / 2 - 38, innerHeight / 2 - 38, 76, 76);
  // Re-base onto the destination planet while still covering the screen…
  w.style.transition = 'none';
  placeWarp(w, r);
  w.style.transform = coverTransform(r);
  void w.offsetWidth;
  // …then shrink into it as the page is revealed.
  w.style.transition = 'transform 1.15s var(--ease-out), opacity .45s ease .85s';
  w.style.transform = 'none';
  w.style.opacity = '0';
  setTimeout(() => {
    if (w.dataset.state !== 'arriving') return;
    w.style.display = 'none';
    w.dataset.state = '';
  }, 1400);
}

window.addEventListener(
  'click',
  (e) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[data-planet]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.getAttribute('aria-current') === 'page' || new URL(a.href).pathname === location.pathname) return;
    e.preventDefault();
    if (!leaving) fling(a);
  },
  true,
);

/* ------------------------------------------------------------------ */
document.addEventListener('astro:page-load', () => {
  leaving = false;
  bindLayers();
  scrollRevealMode();
  revealSetup();
  scramble();
  arrive();
  kick();
});
