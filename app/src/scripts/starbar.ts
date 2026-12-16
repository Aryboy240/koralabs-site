// The constellation scrollbar (components/Starbar.astro). Mouse users only; touch keeps the native one.
// Layout is measured only when the page changes size; scrolling just moves the thumb, the lit line
// and the comet tail with transforms.

const root = document.documentElement;
const fineMq = matchMedia('(hover: hover) and (pointer: fine)');
const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');

type Star = { el: HTMLElement; pos: number; top: number; lit: boolean };
let els: { bar: HTMLElement; thumb: HTMLElement; lit: HTMLElement; tail: HTMLElement; stars: HTMLElement } | null = null;
let stars: Star[] = [];
let docH = 0;
let viewH = 0;
let trackH = 0;
let thumbH = 0;
let lastY = 0;
let vel = 0;
let raf = 0;
let idle = 0;
let abort: AbortController | null = null;

const maxScroll = () => Math.max(1, docH - viewH);
const room = () => Math.max(1, trackH - thumbH);

// a short name for a section: its heading, or "top" for the first one
function label(s: HTMLElement, i: number) {
  if (i === 0) return 'top';
  // an explicit name (data-sb-label or the section's aria-label) wins over its first heading
  const h = s.querySelector<HTMLElement>('h2, h1, h3, [class*="title"]');
  const t = (s.dataset.sbLabel || s.getAttribute('aria-label') || h?.getAttribute('aria-label') || h?.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return t.length > 30 ? t.slice(0, 29) + '…' : t;
}

function measure() {
  if (!els) return;
  docH = root.scrollHeight;
  viewH = innerHeight;
  const on = fineMq.matches && docH > viewH + 4;
  root.classList.toggle('has-starbar', on);
  if (!on) return;
  trackH = els.bar.clientHeight;
  thumbH = Math.max(32, (trackH * viewH) / docH);
  els.thumb.style.height = `${thumbH}px`;

  // one star per top-level section, placed where the thumb's centre sits when that section reaches mid-screen
  const sections = [...document.querySelectorAll<HTMLElement>('.near section')].filter(
    (s) => s.offsetHeight > 120 && !s.parentElement?.closest('section'),
  );
  // the star elements are kept between measurements (images loading resize the page), so hover isn't lost
  const old = stars;
  stars = sections.map((s, i) => {
    const top = s.getBoundingClientRect().top + scrollY;
    const at = Math.min(maxScroll(), Math.max(0, top - viewH / 2));
    const pos = (at / maxScroll()) * room() + thumbH / 2;
    const prev = old[i];
    const el = prev?.el ?? els!.stars.appendChild(document.createElement('span'));
    el.className = prev?.lit ? 'sb-star lit' : 'sb-star';
    el.style.top = `${pos}px`;
    const name = label(s, i);
    if (name) el.dataset.label = name;
    else delete el.dataset.label;
    return { el, pos, top: i === 0 ? 0 : Math.max(0, top - 24), lit: prev?.lit ?? false };
  });
  for (const s of old.slice(sections.length)) s.el.remove();
  update();
}

function update() {
  raf = 0;
  if (!els) return;
  const y = scrollY;
  const top = Math.min(1, Math.max(0, y / maxScroll())) * room();
  const centre = top + thumbH / 2;
  els.thumb.style.transform = `translate3d(0,${top}px,0)`;
  els.lit.style.transform = `scaleY(${centre / trackH})`;
  for (const s of stars) {
    const lit = s.pos <= centre + 1;
    if (lit !== s.lit) s.el.classList.toggle('lit', (s.lit = lit));
  }
  // comet tail: smoothed scroll speed, trailing away from the direction of travel
  const dy = y - lastY;
  lastY = y;
  vel = vel * 0.82 + dy * 0.18;
  if (Math.abs(vel) < 0.1) vel = 0;
  const len = reduceMq.matches ? 0 : Math.min(1, Math.abs(vel) / 45);
  els.tail.style.transform = `rotate(${vel > 0 ? 180 : 0}deg) scaleY(${len})`;
  if (vel !== 0) raf = requestAnimationFrame(update);
}

const schedule = () => {
  if (!raf) raf = requestAnimationFrame(update);
};

function wake() {
  if (!els) return;
  els.bar.classList.add('awake');
  clearTimeout(idle);
  idle = window.setTimeout(() => els?.bar.classList.remove('awake'), 1200);
}

function bind() {
  abort?.abort();
  const bar = document.querySelector<HTMLElement>('[data-starbar]');
  if (!bar) return;
  abort = new AbortController();
  const { signal } = abort;
  els = {
    bar,
    thumb: bar.querySelector('[data-sb-thumb]')!,
    lit: bar.querySelector('[data-sb-lit]')!,
    tail: bar.querySelector('[data-sb-tail]')!,
    stars: bar.querySelector('[data-sb-stars]')!,
  };
  lastY = scrollY;
  vel = 0;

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

  // drag the thumb
  let drag: { y: number; scroll: number } | null = null;
  els.thumb.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      els!.thumb.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, scroll: scrollY };
      bar.classList.add('dragging');
    },
    { signal },
  );
  els.thumb.addEventListener(
    'pointermove',
    (e) => {
      if (!drag) return;
      scrollTo({ top: drag.scroll + ((e.clientY - drag.y) * maxScroll()) / room(), behavior: 'instant' });
    },
    { signal },
  );
  const end = () => {
    drag = null;
    bar.classList.remove('dragging');
  };
  els.thumb.addEventListener('pointerup', end, { signal });
  els.thumb.addEventListener('pointercancel', end, { signal });

  // click a star to fly to its section; click the track to jump there
  bar.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const star = stars.find((s) => s.el === e.target);
      if (star) return scrollTo({ top: star.top });
      const y = e.clientY - bar.getBoundingClientRect().top - thumbH / 2;
      scrollTo({ top: (Math.min(room(), Math.max(0, y)) / room()) * maxScroll() });
    },
    { signal },
  );

  measure();
}

fineMq.addEventListener('change', measure);
document.addEventListener('astro:page-load', bind);
document.addEventListener('astro:before-swap', () => {
  abort?.abort();
  els = null;
  stars = [];
});
