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
  return ok && ready;
}
