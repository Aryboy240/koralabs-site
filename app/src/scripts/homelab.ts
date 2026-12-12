// /homelab runtime: a small force layout (anchored springs + link springs + repulsion) so the map
// breathes and nodes can be dragged and settle; click-to-zoom camera; info panel; live status.
// Ported from Homelab.dc.html renderVals() (zoom maths, edge curves, panel contents).
import lab from '../data/homelab.json';
import { loadStats, renderSynced, type Stats } from '../lib/stats';

interface Body {
  id: string;
  ax: number;
  ay: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  el: HTMLButtonElement;
}

const ZOOM = 1.75;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = () => matchMedia('(max-width: 767px)').matches;
const groups = lab.groups as Record<string, { label: string; color: string }>;

let bodies = new Map<string, Body>();
let edges: { a: Body; b: Body; rest: number; g: SVGGElement; base: SVGPathElement; flow: SVGPathElement; i: number }[] = [];
let picked: string | null = null;
let fit = 1;
let raf = 0;
let visible = true;
let drag: { b: Body; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;
let suppressClick = false;
let live: Stats['homelab'] | undefined;
let cleanup: (() => void) | null = null;

const q = <T extends Element>(sel: string) => document.querySelector<T>(sel);

function curve(a: Body, b: Body, i: number) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = i % 2 ? 0.18 : -0.18;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${(mx - dy * k).toFixed(1)} ${(my + dx * k).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function draw() {
  bodies.forEach((b) => {
    b.el.style.transform = `translate(${(b.x - b.ax).toFixed(2)}px,${(b.y - b.ay).toFixed(2)}px)`;
  });
  edges.forEach((e) => {
    const d = curve(e.a, e.b, e.i);
    e.base.setAttribute('d', d);
    e.flow.setAttribute('d', d);
  });
}

function step(t: number) {
  const list = [...bodies.values()];
  // anchors breathe a little so the web never sits fully still
  list.forEach((b, i) => {
    const bx = b.ax + Math.sin(t * 0.00031 + i * 1.7) * 7;
    const by = b.ay + Math.cos(t * 0.00027 + i * 2.3) * 6;
    b.vx += (bx - b.x) * 0.012;
    b.vy += (by - b.y) * 0.012;
  });
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const d2 = dx * dx + dy * dy || 1;
      if (d2 > 160 * 160) continue;
      const d = Math.sqrt(d2);
      const f = 900 / d2;
      dx /= d;
      dy /= d;
      a.vx -= dx * f;
      a.vy -= dy * f;
      b.vx += dx * f;
      b.vy += dy * f;
    }
  }
  edges.forEach((e) => {
    const dx = e.b.x - e.a.x;
    const dy = e.b.y - e.a.y;
    const d = Math.hypot(dx, dy) || 1;
    const f = ((d - e.rest) / d) * 0.004;
    e.a.vx += dx * f;
    e.a.vy += dy * f;
    e.b.vx -= dx * f;
    e.b.vy -= dy * f;
  });
  list.forEach((b) => {
    if (drag?.b === b) {
      b.vx = b.vy = 0;
      return;
    }
    b.vx *= 0.86;
    b.vy *= 0.86;
    b.x += b.vx;
    b.y += b.vy;
  });
}

function loop(t: number) {
  raf = 0;
  if (!visible || document.hidden || mobile()) return;
  step(t);
  draw();
  raf = requestAnimationFrame(loop);
}
function start() {
  if (!raf && !reduced()) raf = requestAnimationFrame(loop);
}

function layoutFit() {
  const wrap = q<HTMLElement>('[data-stage-wrap]');
  if (!wrap) return;
  fit = Math.min(1, (innerWidth - 32) / 1200, (Math.max(innerHeight, 880) - 60) / 800);
  wrap.style.transform = `scale(${fit.toFixed(3)})`;
}

/** Move the camera onto the picked node (or back out). */
function camera(animate: boolean) {
  const stage = q<HTMLElement>('[data-stage]');
  if (!stage) return;
  if (!animate) stage.style.transition = 'none';
  const b = picked ? bodies.get(picked) : null;
  stage.style.transform = b
    ? `translate(${Math.round(470 - b.x * ZOOM)}px,${Math.round(380 - b.y * ZOOM)}px) scale(${ZOOM})`
    : 'translate(0px,0px) scale(1)';
  if (!animate) {
    void stage.offsetWidth;
    stage.style.transition = '';
  }
}

const fmtUptime = (iso: string) => {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '';
  const h = ms / 3.6e6;
  return h < 48 ? `up ${Math.round(h)}h` : `up ${Math.round(h / 24)} days`;
};

function statusOf(id: string) {
  return live?.services?.find((s) => s.id === id);
}

function pick(id: string | null) {
  picked = id;
  const root = q<HTMLElement>('[data-lab]');
  const panel = q<HTMLElement>('[data-lab-panel]');
  if (!root || !panel) return;
  const linked = new Set<string>();
  lab.links.forEach(([a, b]) => {
    if (a === id) linked.add(b);
    if (b === id) linked.add(a);
  });
  root.classList.toggle('picked', !!id);
  q('[data-lab-intro]')?.classList.toggle('dim', !!id);
  bodies.forEach((b) => {
    b.el.setAttribute('aria-pressed', String(b.id === id));
    b.el.classList.toggle('far', !!id && b.id !== id && !linked.has(b.id));
  });
  edges.forEach((e) => e.g.classList.toggle('on', !!id && (e.a.id === id || e.b.id === id)));
  camera(!reduced());
  if (!id) {
    panel.hidden = true;
    return;
  }
  const n = lab.nodes.find((x) => x.id === id)!;
  const g = groups[n.group];
  panel.hidden = false;
  panel.style.animation = 'none';
  void panel.offsetWidth;
  panel.style.animation = '';
  const grp = panel.querySelector<HTMLElement>('[data-p-group]')!;
  grp.textContent = g.label;
  grp.style.color = g.color;
  panel.querySelector('[data-p-name]')!.textContent = n.name;
  panel.querySelector('[data-p-desc]')!.textContent = n.desc;
  const s = statusOf(id);
  const statusEl = panel.querySelector<HTMLElement>('[data-p-status]')!;
  const dot = statusEl.querySelector<HTMLElement>('.dot')!;
  const text = panel.querySelector('[data-p-status-text]')!;
  if ((n as { live?: boolean }).live === false) {
    text.textContent = 'always on';
    dot.style.setProperty('--c', '#E6FBFF');
  } else if (s) {
    text.textContent = s.status;
    dot.style.setProperty('--c', s.status === 'running' ? '#5EEAD4' : '#F5C26B');
  } else {
    text.textContent = 'status unknown';
    dot.style.setProperty('--c', '#8796B4');
  }
  panel.querySelector('[data-p-uptime]')!.textContent = s?.upSince && s.status === 'running' ? fmtUptime(s.upSince) : '';
  panel.querySelector('[data-p-runtime]')!.textContent = n.runtime;
  const chips = panel.querySelector<HTMLElement>('[data-p-links]')!;
  chips.replaceChildren(
    ...[...linked].map((lid) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `${lab.nodes.find((x) => x.id === lid)!.name} →`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        pick(lid);
        bodies.get(lid)?.el.focus({ preventScroll: true });
      });
      return btn;
    }),
  );
}

function applyStatus() {
  bodies.forEach((b) => {
    const s = statusOf(b.id);
    if (s && s.status !== 'running') b.el.dataset.status = s.status;
    else delete b.el.dataset.status;
  });
  document.querySelectorAll<HTMLElement>('[data-list-node]').forEach((d) => {
    const s = statusOf(d.dataset.listNode!);
    const el = d.querySelector('[data-list-status]');
    if (el) el.textContent = s ? s.status : '';
  });
}

function fillAmbient(h: Stats['homelab'] | undefined, fresh: boolean) {
  const set = (k: string, v: string) => {
    const el = q(`[data-amb="${k}"]`);
    if (el) el.textContent = v;
  };
  set('containers', h ? `${h.containersUp}/${h.containersTotal}` : '—');
  set('uptime', h ? String(h.uptimeDays) : '—');
  // CPU / storage are optional in stats.json: hide the item rather than show "—%"
  const optional = (k: string, v: number | undefined) => {
    const el = q<HTMLElement>(`[data-amb="${k}"]`);
    if (!el) return;
    el.textContent = typeof v === 'number' ? String(Math.round(v)) : '—';
    el.parentElement!.hidden = !!h && typeof v !== 'number';
  };
  optional('cpu', h?.cpuPct);
  optional('storage', h?.storagePct);
  const synced = q<HTMLElement>('.ambient [data-synced]');
  if (synced) synced.hidden = fresh;
}

function init() {
  cleanup?.();
  cleanup = null;
  const root = q<HTMLElement>('[data-lab]');
  if (!root) return;
  picked = null;
  bodies = new Map();
  root.querySelectorAll<HTMLButtonElement>('[data-node]').forEach((el) => {
    const n = lab.nodes.find((x) => x.id === el.dataset.node)!;
    bodies.set(n.id, { id: n.id, ax: n.x, ay: n.y, x: n.x, y: n.y, vx: 0, vy: 0, el });
  });
  edges = [...root.querySelectorAll<SVGGElement>('[data-edge]')].map((g, i) => {
    const [a, b] = g.dataset.edge!.split('|');
    const A = bodies.get(a)!;
    const B = bodies.get(b)!;
    const flow = g.querySelector<SVGPathElement>('.edge-flow')!;
    flow.style.animationDuration = `${2.6 + (i % 3) * 0.6}s`;
    return { a: A, b: B, rest: Math.hypot(B.x - A.x, B.y - A.y), g, base: g.querySelector<SVGPathElement>('.edge-base')!, flow, i };
  });
  layoutFit();
  draw();

  const ac = new AbortController();
  const { signal } = ac;
  addEventListener('resize', layoutFit, { signal, passive: true });

  bodies.forEach((b) => {
    b.el.addEventListener(
      'pointerdown',
      (e) => {
        if (reduced() || e.button !== 0) return;
        drag = { b, sx: e.clientX, sy: e.clientY, ox: b.x, oy: b.y, moved: false };
        b.el.setPointerCapture(e.pointerId);
      },
      { signal },
    );
    b.el.addEventListener(
      'pointermove',
      (e) => {
        if (!drag || drag.b !== b) return;
        const scale = fit * (picked ? ZOOM : 1);
        const dx = (e.clientX - drag.sx) / scale;
        const dy = (e.clientY - drag.sy) / scale;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        b.x = drag.ox + dx;
        b.y = drag.oy + dy;
        draw();
      },
      { signal },
    );
    const end = () => {
      if (drag?.b === b) {
        suppressClick = drag.moved;
        drag = null;
        start();
      }
    };
    b.el.addEventListener('pointerup', end, { signal });
    b.el.addEventListener('pointercancel', end, { signal });
    b.el.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        if (suppressClick) {
          suppressClick = false;
          return;
        }
        pick(picked === b.id ? null : b.id);
      },
      { signal },
    );
  });
  root.addEventListener(
    'click',
    (e) => {
      if (!(e.target as Element).closest('[data-lab-panel],[data-node]')) pick(null);
    },
    { signal },
  );
  q('[data-lab-back]')?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      const prev = picked;
      pick(null);
      if (prev) bodies.get(prev)?.el.focus({ preventScroll: true });
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && picked) {
        const prev = picked;
        pick(null);
        bodies.get(prev)?.el.focus({ preventScroll: true });
      }
    },
    { signal },
  );
  document.addEventListener('visibilitychange', start, { signal });
  const io = new IntersectionObserver((ents) => {
    visible = ents.some((x) => x.isIntersecting);
    start();
  });
  io.observe(root);

  start();
  cleanup = () => {
    ac.abort();
    io.disconnect();
    cancelAnimationFrame(raf);
    raf = 0;
  };

  loadStats().then((res) => {
    live = res.fresh ? res.stats?.homelab : undefined;
    renderSynced(res);
    fillAmbient(res.fresh ? res.stats?.homelab : undefined, res.fresh);
    applyStatus();
  });
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = null;
});
