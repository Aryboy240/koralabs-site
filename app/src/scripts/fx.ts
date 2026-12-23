// Mounts the WebGL effects ([data-fx], see components/Fx.astro), each in its own worker.
import type { EffectName, FxMessage } from '../fx/fx.worker';

// WebGL effects only run on screens ≥768px with motion allowed;
// everywhere else the CSS blob background is the fallback (brief §5 performance rules).
const mq = matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)');
// Shader compilation is heavy, so it waits until the hero intro has typed in
// or the visitor first interacts, whichever comes first, and then for an idle moment.
const START_AFTER_MS = 4500;

const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
/** Devices that clearly can't afford a full-screen shader keep the CSS background. */
let unsupported =
  !('OffscreenCanvas' in window) ||
  !('transferControlToOffscreen' in HTMLCanvasElement.prototype) ||
  (nav.hardwareConcurrency || 8) <= 2 ||
  (nav.deviceMemory || 8) <= 2 ||
  !!nav.connection?.saveData;

const ready = new Promise<void>((done) => {
  const events = ['pointermove', 'pointerdown', 'scroll', 'keydown'] as const;
  const go = () => {
    events.forEach((e) => removeEventListener(e, go));
    clearTimeout(timer);
    if ('requestIdleCallback' in window) requestIdleCallback(() => done(), { timeout: 1000 });
    else setTimeout(done, 0);
  };
  events.forEach((e) => addEventListener(e, go, { passive: true }));
  const timer = setTimeout(go, START_AFTER_MS);
});

const mounted = new Map<HTMLElement, () => void>();

function mount(el: HTMLElement) {
  const canvas = document.createElement('canvas');
  el.append(canvas);
  const ac = new AbortController();
  const worker = new Worker(new URL('../fx/fx.worker.ts', import.meta.url), { type: 'module' });
  const send = (m: FxMessage, transfer: Transferable[] = []) => worker.postMessage(m, transfer);
  const rect = () => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { left, top, width, height };
  };

  let visible = true;
  const ro = new ResizeObserver(() => send({ type: 'size', rect: rect() }));
  const io = new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting;
    send({ type: 'visible', visible });
  });
  const stop = () => {
    ac.abort();
    ro.disconnect();
    io.disconnect();
    worker.terminate();
    canvas.remove();
    el.classList.remove('shown');
    mounted.delete(el);
  };
  mounted.set(el, stop);
  worker.onerror = stop;
  worker.onmessage = ({ data }) => {
    // fade in once the first frames are drawn so the swap from the CSS blobs is soft
    if (data === 'ready') return void setTimeout(() => el.classList.add('shown'), 120);
    // 'unsupported', or 'off' when the device couldn't keep up
    unsupported = data === 'unsupported';
    ac.abort();
    stop();
    el.dataset.fxOff = '';
  };

  const offscreen = canvas.transferControlToOffscreen();
  send({ type: 'init', effect: el.dataset.fx as EffectName, canvas: offscreen, rect: rect(), dpr: devicePixelRatio }, [offscreen]);
  ro.observe(el);
  io.observe(el);
  for (const name of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'pointerout'] as const) {
    addEventListener(
      name,
      (e) => {
        if (!visible || (name === 'pointerout' && e.relatedTarget)) return;
        const { clientX, clientY, pointerType, button } = e;
        send({ type: 'pointer', name, event: { clientX, clientY, pointerType, button }, rect: rect() });
      },
      { signal: ac.signal, passive: true },
    );
  }
}

function sync() {
  document.querySelectorAll<HTMLElement>('[data-fx]:not([data-fx-off])').forEach((el) => {
    if (!mq.matches || unsupported) mounted.get(el)?.();
    else if (!mounted.has(el)) mount(el);
  });
}
mq.addEventListener('change', () => ready.then(sync));
document.addEventListener('astro:page-load', () => ready.then(sync));
document.addEventListener('astro:after-swap', () => mounted.forEach((stop, el) => el.isConnected || stop()));
