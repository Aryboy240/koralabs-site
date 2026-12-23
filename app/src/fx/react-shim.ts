// Just enough of React to run one React Bits component inside a worker (see fx.worker.ts), so visitors
// don't download the React runtime. Aliased to `react` and its jsx runtimes in astro.config.mjs.
type Ref<T> = { current: T };
type Effect = { fn: () => unknown; deps?: unknown[] };
type Node = { type: unknown; props: { ref?: Ref<unknown>; children?: unknown } };

const refs: Ref<unknown>[] = [];
let effects: Effect[] = [];
let cursor = 0;

export function useRef<T>(initial: T): Ref<T> {
  return (refs[cursor++] ??= { current: initial }) as Ref<T>;
}
export function useEffect(fn: () => unknown, deps?: unknown[]) {
  effects.push({ fn, deps });
}
export const jsx = (type: unknown, props: Node['props']): Node => ({ type, props });
export const jsxs = jsx;
export const jsxDEV = jsx;
export const Fragment = 'fragment';

/** Mounts one component per worker; `host` supplies the stand-in for each element it renders. Returns its render function. */
export function mount<P>(component: (props: P) => unknown, host: Record<string, unknown>) {
  let first = true;
  const attach = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(attach);
    const node = n as Node | null;
    if (!node?.props) return;
    if (node.props.ref) node.props.ref.current = host[node.type as string];
    attach(node.props.children);
  };
  return (props: P) => {
    cursor = 0;
    effects = [];
    attach(component(props));
    // only two kinds are used: [] runs once, no list runs on every render
    effects.forEach((e) => (first || !e.deps) && e.fn());
    first = false;
  };
}
