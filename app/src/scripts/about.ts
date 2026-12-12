// /about carousel: ring of cards in perspective, auto-advances every ~4s, pauses on hover/focus,
// prev/next + dots, swipe on touch, arrow keys. Ported from About.dc.html renderVals() (ring maths).
import { loadStats } from '../lib/stats';

let timer = 0;
let cleanup: (() => void) | null = null;

function init() {
  cleanup?.();
  cleanup = null;
  const root = document.querySelector<HTMLElement>('[data-carousel]');
  if (!root) return;
  const ring = root.querySelector<HTMLElement>('[data-ring]')!;
  const cards = [...root.querySelectorAll<HTMLElement>('[data-card]')];
  const dots = [...root.querySelectorAll<HTMLButtonElement>('[data-dot]')];
  const caption = root.querySelector<HTMLElement>('[data-caption]')!;
  const N = cards.length;
  const STEP = 360 / N;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let angle = 0;
  let hold = false;

  const activeIndex = () => (((Math.round(-angle / STEP) % N) + N) % N);

  function render() {
    ring.style.transform = `translateZ(-500px) rotateY(${angle}deg)`;
    const active = activeIndex();
    cards.forEach((c, i) => {
      const rel = ((((i * STEP + angle) % 360) + 540) % 360) - 180;
      const a = Math.abs(rel);
      c.style.opacity = String(a > 100 ? 0.15 : 1 - a / 160);
      c.style.zIndex = String(100 - Math.round(a));
      const on = i === active;
      c.classList.toggle('active', on);
      // only the front card is reachable by keyboard / screen readers
      c.inert = !on;
      c.setAttribute('aria-hidden', String(!on));
    });
    dots.forEach((d, i) => d.setAttribute('aria-current', String(i === active)));
    caption.textContent = `${active + 1} / ${N} · ${cards[active].querySelector('h2')?.textContent ?? ''}`;
  }
  const turn = (to: number) => {
    angle = to;
    render();
  };
  const next = () => turn(angle - STEP);
  const prev = () => turn(angle + STEP);
  const goTo = (i: number) => {
    let d = i - activeIndex();
    if (d > N / 2) d -= N;
    if (d < -N / 2) d += N;
    turn(angle - d * STEP);
  };

  const ac = new AbortController();
  const { signal } = ac;
  root.querySelector('[data-next]')!.addEventListener('click', next, { signal });
  root.querySelector('[data-prev]')!.addEventListener('click', prev, { signal });
  dots.forEach((d, i) => d.addEventListener('click', () => goTo(i), { signal }));
  root.addEventListener('mouseenter', () => (hold = true), { signal });
  root.addEventListener('mouseleave', () => (hold = false), { signal });
  root.addEventListener('focusin', () => (hold = true), { signal });
  root.addEventListener(
    'focusout',
    (e) => {
      if (!root.contains(e.relatedTarget as Node)) hold = false;
    },
    { signal },
  );
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    },
    { signal },
  );
  // swipe
  let sx = 0;
  let sy = 0;
  let tracking = false;
  const vp = root.querySelector<HTMLElement>('.viewport')!;
  vp.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse') return;
      tracking = true;
      sx = e.clientX;
      sy = e.clientY;
    },
    { signal },
  );
  vp.addEventListener(
    'pointerup',
    (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - sy)) (dx < 0 ? next : prev)();
    },
    { signal },
  );

  render();
  if (!reduced) {
    timer = window.setInterval(() => {
      if (!hold && !document.hidden) next();
    }, 4200);
  }
  cleanup = () => {
    ac.abort();
    clearInterval(timer);
  };

  // live titles
  loadStats().then((res) => {
    const s = res.stats;
    const w = res.fresh ? s?.now?.watching : undefined;
    const top = s?.music?.topTracks?.slice().sort((a, b) => b.plays - a.plays)[0];
    root.querySelectorAll<HTMLElement>('[data-live]').forEach((h) => {
      if (h.dataset.live === 'watching' && (w?.title || s?.anime?.recent?.[0]))
        h.textContent = w?.title ?? s!.anime!.recent[0].title;
      if (h.dataset.live === 'listening' && top) h.textContent = `${top.track} — ${top.artist}`;
    });
    render();
  });
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = null;
});
