import { useEffect, useState } from 'react';

// WebGL effects only run on screens ≥768px with motion allowed;
// everywhere else the CSS blob background is the fallback (brief §5 performance rules).
const QUERY = '(min-width: 768px) and (prefers-reduced-motion: no-preference)';
// Shader compilation is a long main-thread task, so it waits until the hero intro has typed in
// or the visitor first interacts, whichever comes first, and then for an idle moment.
const START_AFTER_MS = 4500;

let started = false;
const waiters = new Set<() => void>();
function whenReady(cb: () => void) {
  if (started) return cb();
  waiters.add(cb);
  if (waiters.size > 1) return;
  const go = () => {
    if (started) return;
    started = true;
    events.forEach((e) => removeEventListener(e, kick));
    clearTimeout(timer);
    const run = () => waiters.forEach((w) => w());
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 1000 });
    else setTimeout(run, 0);
  };
  const kick = () => go();
  const events = ['pointermove', 'pointerdown', 'scroll', 'keydown'] as const;
  events.forEach((e) => addEventListener(e, kick, { passive: true, once: true }));
  const timer = setTimeout(go, START_AFTER_MS);
}

export function useRichMotion() {
  const [ok, setOk] = useState(false);
  const [ready, setReady] = useState(started);
  useEffect(() => {
    const mq = matchMedia(QUERY);
    const update = () => setOk(mq.matches);
    update();
    mq.addEventListener('change', update);
    const cb = () => setReady(true);
    whenReady(cb);
    return () => {
      mq.removeEventListener('change', update);
      waiters.delete(cb);
    };
  }, []);
  // weak devices keep the CSS background (checked once, after the effect would have started)
  return ok && ready && !isLowEnd();
}

let lowEnd: boolean | null = null;
const isLowEnd = () => (lowEnd ??= lowEndDevice());

/* ------------------------------------------------------------------ */
/* Adaptive quality: keep the WebGL effects for devices that can run  */
/* them, and quietly hand weaker ones the CSS background instead.     */
/* ------------------------------------------------------------------ */

/** Devices that clearly can't afford a full-screen shader: very few cores, very little memory,
 *  data-saver on, or a software (no GPU) WebGL renderer. */
export function lowEndDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) return true;
  if (nav.deviceMemory && nav.deviceMemory <= 2) return true;
  if (nav.connection?.saveData) return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(renderer)) return true;
  } catch {
    return true;
  }
  return false;
}

/**
 * Watches the frame rate while an effect runs and steps its quality down if the device struggles:
 * 0 = full, 1 = reduced (lower resolution / fewer layers), 2 = off (CSS fallback shows).
 * It only ever steps down, so it never flickers back and forth.
 */
export function useAdaptiveLevel(active: boolean, target = 45) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!active || level >= 2) return;
    let raf = 0;
    let frames = 0;
    let t0 = 0;
    let warm = 0;
    const tick = (t: number) => {
      // ignore the first second: shader compile and first uploads aren't representative
      if (!warm) warm = t;
      if (t - warm < 1000) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if (!t0) t0 = t;
      frames++;
      if (t - t0 >= 2500) {
        const fps = (frames * 1000) / (t - t0);
        // a hidden tab or an off-screen effect throttles rAF; only judge a visible, active page
        if (document.visibilityState === 'visible' && fps < target) {
          setLevel((l) => Math.min(2, l + 1));
          return;
        }
        frames = 0;
        t0 = t;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, level, target]);
  return level;
}
