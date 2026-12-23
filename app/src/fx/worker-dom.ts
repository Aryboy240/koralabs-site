// Stand-ins for the few DOM APIs the WebGL components use, driven by messages from the page (scripts/fx.ts).
// Imported first in fx.worker.ts so they exist before the components load.
type Handler = (e: unknown) => void;
type Observer = (entries: { isIntersecting: boolean }[]) => void;

const listeners = new Map<string, Set<Handler>>();
const target = {
  addEventListener: (type: string, fn: Handler) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type)!.add(fn);
  },
  removeEventListener: (type: string, fn: Handler) => listeners.get(type)?.delete(fn),
};
export const emit = (type: string, e: unknown) => listeners.get(type)?.forEach((fn) => fn(e));

const observers = { size: new Set<Observer>(), view: new Set<Observer>() };
const observerClass = (kind: keyof typeof observers) =>
  class {
    cb: Observer;
    constructor(cb: Observer) {
      this.cb = cb;
    }
    observe() {
      observers[kind].add(this.cb);
    }
    disconnect() {
      observers[kind].delete(this.cb);
    }
  };
export const resized = () => observers.size.forEach((cb) => cb([]));
export const seen = (isIntersecting: boolean) => observers.view.forEach((cb) => cb([{ isIntersecting }]));

export const view = { left: 0, top: 0, width: 1, height: 1 };
export const container = {
  get clientWidth() {
    return view.width;
  },
  get clientHeight() {
    return view.height;
  },
  getBoundingClientRect: () => ({ ...view, right: view.left + view.width, bottom: view.top + view.height }),
};

export const win = { ...target, devicePixelRatio: 1, matchMedia: () => ({ matches: false }) };

Object.assign(globalThis, {
  window: win,
  document: { ...target, hidden: false, documentElement: target, createElement: () => new OffscreenCanvas(1, 1) },
  ResizeObserver: observerClass('size'),
  IntersectionObserver: observerClass('view'),
});
