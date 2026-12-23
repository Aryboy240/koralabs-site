// Swaps the still SVG in each [data-wave] for a canvas animated in a worker (fx/waves.worker.ts).
// Without OffscreenCanvas, or with reduced motion, the still SVG stays.
//   data-wave-paused  hidden behind something else, stop drawing
//   data-wave-scale   an ancestor scales it by this much, draw at that resolution
import type { Drawing, Size, WaveMessage } from '../fx/waves.worker';

const supported = 'OffscreenCanvas' in window && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;
let stop: (() => void) | null = null;

function init() {
  stop?.();
  stop = null;
  const els = [...document.querySelectorAll<HTMLElement>('[data-wave]')];
  if (!els.length || !supported || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const worker = new Worker(new URL('../fx/waves.worker.ts', import.meta.url), { type: 'module' });
  const send = (m: WaveMessage, transfer: Transferable[] = []) => worker.postMessage(m, transfer);
  worker.onmessage = ({ data }) => els[data].classList.add('drawn');

  const added = new Set<HTMLElement>();
  const onscreen = new Set<HTMLElement>();
  const sizeOf = (el: HTMLElement): Size => ({
    width: el.offsetWidth,
    height: el.offsetHeight,
    dpr: devicePixelRatio * (Number(el.dataset.waveScale) || 1),
  });
  const add = (el: HTMLElement) => {
    const canvas = document.createElement('canvas');
    el.append(canvas);
    const offscreen = canvas.transferControlToOffscreen();
    const drawing = JSON.parse(el.dataset.wave!) as Drawing;
    send({ type: 'add', id: els.indexOf(el), canvas: offscreen, drawing, size: sizeOf(el) }, [offscreen]);
    added.add(el);
  };
  const setSize = (el: HTMLElement) => added.has(el) && send({ type: 'size', id: els.indexOf(el), size: sizeOf(el) });
  const setVisible = (el: HTMLElement) =>
    added.has(el) && send({ type: 'visible', id: els.indexOf(el), visible: onscreen.has(el) && !('wavePaused' in el.dataset) });

  const io = new IntersectionObserver((entries) =>
    entries.forEach(({ target, isIntersecting }) => {
      const el = target as HTMLElement;
      onscreen[isIntersecting ? 'add' : 'delete'](el);
      if (isIntersecting && !added.has(el)) add(el);
      setVisible(el);
    }),
  );
  const ro = new ResizeObserver((entries) => entries.forEach((en) => setSize(en.target as HTMLElement)));
  const mo = new MutationObserver((records) =>
    records.forEach(({ target, attributeName }) =>
      (attributeName === 'data-wave-paused' ? setVisible : setSize)(target as HTMLElement),
    ),
  );
  els.forEach((el) => {
    io.observe(el);
    ro.observe(el);
    mo.observe(el, { attributeFilter: ['data-wave-paused', 'data-wave-scale'] });
  });
  stop = () => {
    io.disconnect();
    ro.disconnect();
    mo.disconnect();
    worker.terminate();
  };
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:after-swap', () => {
  stop?.();
  stop = null;
});
