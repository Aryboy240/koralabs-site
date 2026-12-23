// /homelab runtime: the lab as solar systems. The overview shows one sun per group; opening a system zooms into it,
// where a small force layout (anchored springs + link springs + repulsion) lets its services breathe, be dragged
// and settle; click a service for the zoom camera and info panel; live status on services and suns.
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
let open: string | null = null;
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

const groupOf = (id: string) => lab.nodes.find((n) => n.id === id)!.group;
// only the open system's services move (the others are hidden)
const active = () => [...bodies.values()].filter((b) => groupOf(b.id) === open);
const activeEdges = () => edges.filter((e) => groupOf(e.a.id) === open);

function draw() {
  active().forEach((b) => {
    b.el.style.transform = `translate(${(b.x - b.ax).toFixed(2)}px,${(b.y - b.ay).toFixed(2)}px)`;
  });
  activeEdges().forEach((e) => {
    const d = curve(e.a, e.b, e.i);
    e.base.setAttribute('d', d);
    e.flow.setAttribute('d', d);
  });
}

function step(t: number) {
  const list = active();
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
  activeEdges().forEach((e) => {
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
  if (!visible || document.hidden || mobile() || !open) return;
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
  // the map grows on big screens (up to 1.35x); on wide ones the side panels keep their columns clear
  const sides = innerWidth >= 1800 && innerHeight >= 760 ? 2 * 340 : 32;
  fit = Math.min(1.35, (innerWidth - sides) / 1200, (Math.max(innerHeight, 880) - 60) / 800);
  wrap.style.transform = `scale(${fit.toFixed(3)})`;
  wrap.querySelector<HTMLElement>('[data-wave]')!.dataset.waveScale = fit.toFixed(3);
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
      const other = groupOf(lid) !== n.group;
      // a service in another system: name the system, and fly over to it
      btn.textContent = `${lab.nodes.find((x) => x.id === lid)!.name}${other ? ` · ${groups[groupOf(lid)].label}` : ''} →`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (other) return travel(groupOf(lid), lid);
        pick(lid);
        bodies.get(lid)?.el.focus({ preventScroll: true });
      });
      return btn;
    }),
  );
}

/** Zoom into a system: its sun's spot becomes the origin of the zoom, and its services pop out in turn. */
function openSys(g: string) {
  const root = q<HTMLElement>('[data-lab]');
  const wrap = q<HTMLElement>('[data-stage-wrap]');
  const head = q<HTMLElement>('[data-sys-head]');
  const grp = groups[g] as { label: string; color: string; sx: number; sy: number; blurb: string };
  if (!root || !wrap || !head || !grp) return;
  if (picked) pick(null);
  open = g;
  wrap.style.setProperty('--ox', `${grp.sx}px`);
  wrap.style.setProperty('--oy', `${grp.sy}px`);
  // every service starts from its resting spot, and its entrance animation restarts
  bodies.forEach((b) => {
    const on = groupOf(b.id) === g;
    b.el.classList.toggle('in-sys', on);
    if (on) {
      b.x = b.ax;
      b.y = b.ay;
      b.vx = b.vy = 0;
    }
  });
  root.querySelectorAll<SVGGElement>('.edges [data-group]').forEach((el) => el.classList.toggle('in-sys', el.dataset.group === g));
  draw();
  root.classList.add('sys-open');
  root.querySelector('[data-wave]')!.toggleAttribute('data-wave-paused', true);
  q('[data-lab-intro]')?.classList.add('dim');
  const count = lab.nodes.filter((n) => n.group === g).length;
  head.querySelector('[data-sys-count]')!.textContent = `${count} services`;
  (head.querySelector('[data-sys-count]') as HTMLElement).style.color = grp.color;
  head.querySelector('[data-sys-name]')!.textContent = grp.label;
  head.querySelector('[data-sys-blurb]')!.textContent = grp.blurb;
  head.hidden = false;
  head.style.animation = 'none';
  void head.offsetWidth;
  head.style.animation = '';
  // the systems either side of this one, as nebulae at the edges
  const i = RING.indexOf(g);
  (['left', 'right'] as const).forEach((side) => {
    const to = RING[(i + (side === 'left' ? RING.length - 1 : 1)) % RING.length];
    const ng = groups[to] as { label: string; color: string; hi: string; fill: string; icon: string };
    const el = root.querySelector<HTMLElement>(`[data-neigh="${side}"]`);
    if (!el || !ng) return;
    el.dataset.to = to;
    el.style.setProperty('--c', ng.color);
    el.style.setProperty('--hi', ng.hi);
    el.style.setProperty('--fill', ng.fill);
    el.setAttribute('aria-label', `Float over to ${ng.label}`);
    el.querySelector<HTMLElement>('[data-neigh-icon]')!.style.setProperty('--icon', `url(/lab-icons/${ng.icon}.svg)`);
    el.querySelector('[data-neigh-label]')!.textContent = side === 'left' ? `← ${ng.label}` : `${ng.label} →`;
  });
  start();
}

// the systems sit in a ring, so every open system has a neighbour on each side
const RING = ['edge', 'auto', 'media', 'home'];
let floating = false;

/** Glide sideways to a neighbouring system: this one drifts out, the next drifts in. */
function float(side: 'left' | 'right') {
  const zoomer = q<HTMLElement>('[data-zoomer]');
  const to = q<HTMLElement>(`[data-neigh="${side}"]`)?.dataset.to;
  if (!zoomer || !to || !open || floating) return;
  if (reduced()) return openSys(to);
  floating = true;
  if (picked) pick(null);
  // moving the camera left slides the scene right, and the other way round
  const shift = side === 'left' ? 460 : -460;
  zoomer
    .animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${shift}px)`, opacity: 0 }], {
      duration: 420,
      easing: 'cubic-bezier(0.6, 0, 0.4, 1)',
    })
    .finished.then(() => {
      openSys(to);
      return zoomer.animate([{ transform: `translateX(${-shift}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], {
        duration: 620,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
      }).finished;
    })
    .finally(() => (floating = false));
}

/** Fly to another system: out to the overview, across, and into it, landing on the given service. */
let travelling = 0;
function travel(g: string, target?: string) {
  clearTimeout(travelling);
  const quick = reduced();
  closeSys();
  travelling = window.setTimeout(() => {
    openSys(g);
    if (!target) return;
    travelling = window.setTimeout(() => {
      pick(target);
      bodies.get(target)?.el.focus({ preventScroll: true });
    }, quick ? 0 : 950);
  }, quick ? 0 : 750);
}

/** Back out to the overview, onto the sun of the system that was open. */
function closeSys() {
  const root = q<HTMLElement>('[data-lab]');
  if (!root || !open) return;
  const was = open;
  if (picked) pick(null);
  open = null;
  root.classList.remove('sys-open');
  root.querySelector('[data-wave]')!.toggleAttribute('data-wave-paused', false);
  q('[data-lab-intro]')?.classList.remove('dim');
  q<HTMLElement>('[data-sys-head]')!.hidden = true;
  q<HTMLElement>(`[data-sys="${was}"]`)?.focus({ preventScroll: true });
}

function applyStatus() {
  bodies.forEach((b) => {
    const s = statusOf(b.id);
    if (s && s.status !== 'running') b.el.dataset.status = s.status;
    else delete b.el.dataset.status;
  });
  // a sun says how many of its services are down
  document.querySelectorAll<HTMLElement>('[data-sys]').forEach((sun) => {
    const down = lab.nodes.filter((n) => n.group === sun.dataset.sys && (statusOf(n.id)?.status ?? 'running') !== 'running').length;
    const el = sun.querySelector<HTMLElement>('[data-sun-down]');
    if (!el) return;
    el.hidden = !down;
    el.textContent = down ? ` · ${down} down` : '';
  });
  // hover cards: how many of the system's services are up right now
  document.querySelectorAll<HTMLElement>('[data-card]').forEach((card) => {
    const list = lab.nodes.filter((n) => n.group === card.dataset.card);
    const down = list.filter((n) => (statusOf(n.id)?.status ?? 'running') !== 'running').length;
    const el = card.querySelector<HTMLElement>('[data-card-up]');
    if (!el || !live) return;
    el.textContent = `${list.length - down}/${list.length} up`;
    el.style.color = down ? 'var(--amber)' : '';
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
  optional('ram', h?.ramPct);
  optional('storage', h?.storagePct);
  const synced = q<HTMLElement>('.ambient [data-synced]');
  if (synced) synced.hidden = fresh;
}

const ago = (t: number) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
  if (m < 60) return m <= 1 ? 'just now' : `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};

/** Wide screens: the instruments on the left and the activity feed on the right. */
function fillSides(h: Stats['homelab'] | undefined, updatedAt: Date | null) {
  if (!h) return;
  const set = (sel: string, v: string) => {
    const el = q(sel);
    if (el) el.textContent = v;
  };
  const pct = h.containersTotal ? (h.containersUp / h.containersTotal) * 100 : 0;
  const ring = q<SVGCircleElement>('[data-g-ring]');
  if (ring) {
    ring.style.strokeDashoffset = String(100 - pct);
    ring.style.stroke = pct < 100 ? 'var(--amber)' : '';
  }
  set('[data-g-up]', `${h.containersUp}/${h.containersTotal}`);
  set('[data-g-days]', String(Math.round(h.uptimeDays)));
  (
    [
      ['cpu', h.cpuPct, 85],
      ['ram', h.ramPct, 90],
      ['storage', h.storagePct, 90],
    ] as const
  ).forEach(([k, v, hot]) => {
    const m = q<HTMLElement>(`[data-meter="${k}"]`);
    if (!m) return;
    m.hidden = typeof v !== 'number';
    if (typeof v !== 'number') return;
    m.querySelector<SVGPathElement>('[data-arc]')!.style.strokeDashoffset = String(100 - v);
    m.querySelector('[data-v]')!.textContent = String(Math.round(v));
    // a meter running hot turns amber
    if (v >= hot) m.style.setProperty('--c', 'var(--amber)');
  });

  // the feed: problems first, then what happened lately, newest first
  const nameOf = (id: string) => lab.nodes.find((n) => n.id === id)?.name;
  const colourOf = (id: string) => groups[groupOf(id)]?.color ?? '#5EEAD4';
  const svc = h.services
    .map((s) => ({ ...s, name: nameOf(s.id), t: s.upSince ? Date.parse(s.upSince) : NaN }))
    .filter((s) => s.name);
  const items: { text: string; t: number; c: string; warn?: boolean }[] = [];
  svc.filter((s) => s.status !== 'running').forEach((s) => items.push({ text: `${s.name} is ${s.status}`, t: Date.now(), c: '#F5C26B', warn: true }));
  // containers that came up together at the start are the lab booting; anything later is a restart
  const starts = svc.filter((s) => s.status === 'running' && Number.isFinite(s.t)).map((s) => s.t);
  const boot = starts.length ? Math.min(...starts) : NaN;
  if (Number.isFinite(boot)) items.push({ text: 'Lab came online', t: boot, c: '#E6FBFF' });
  svc
    .filter((s) => s.status === 'running' && s.t > boot + 15 * 6e4)
    .forEach((s) => items.push({ text: `${s.name} restarted`, t: s.t, c: colourOf(s.id) }));
  if (updatedAt) items.push({ text: 'Live stats synced', t: updatedAt.getTime(), c: '#5EEAD4' });
  items.sort((a, b) => Number(!!b.warn) - Number(!!a.warn) || b.t - a.t);
  const feed = q('[data-feed]');
  if (!feed) return;
  feed.replaceChildren(
    ...items.slice(0, 7).map((it) => {
      const li = document.createElement('li');
      if (it.warn) li.className = 'warn';
      li.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="feed-t"></span><span class="feed-ago mono"></span>';
      li.querySelector<HTMLElement>('.dot')!.style.setProperty('--c', it.c);
      li.querySelector('.feed-t')!.textContent = it.text;
      li.querySelector('.feed-ago')!.textContent = it.warn ? 'now' : ago(it.t);
      return li;
    }),
  );
}

// the overview drifts a little against the mouse, for depth (eased, and only while it's on screen)
let driftRaf = 0;
const drift = { x: 0, y: 0, tx: 0, ty: 0 };
function driftStep() {
  driftRaf = 0;
  const el = q<HTMLElement>('[data-drift]');
  if (!el) return;
  drift.x += (drift.tx - drift.x) * 0.06;
  drift.y += (drift.ty - drift.y) * 0.06;
  el.style.transform = `translate3d(${drift.x.toFixed(2)}px,${drift.y.toFixed(2)}px,0)`;
  if (Math.abs(drift.tx - drift.x) > 0.05 || Math.abs(drift.ty - drift.y) > 0.05) driftRaf = requestAnimationFrame(driftStep);
}

function init() {
  cleanup?.();
  cleanup = null;
  const root = q<HTMLElement>('[data-lab]');
  if (!root) return;
  picked = null;
  open = null;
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
  // hovering (or tabbing to) a sun brings up its card and steps the other suns back
  const systemsEl = root.querySelector<HTMLElement>('[data-systems]');
  const hover = (g: string | null) => {
    systemsEl?.classList.toggle('hovering', !!g);
    root.querySelectorAll<HTMLElement>('[data-sys]').forEach((el) => el.classList.toggle('hot', el.dataset.sys === g));
    root.querySelectorAll<HTMLElement>('[data-card]').forEach((el) => el.classList.toggle('show', el.dataset.card === g));
  };
  root.querySelectorAll<HTMLButtonElement>('[data-sys]').forEach((sun) => {
    sun.addEventListener('pointerenter', () => hover(sun.dataset.sys!), { signal });
    sun.addEventListener('pointerleave', () => hover(null), { signal });
    sun.addEventListener('focus', () => hover(sun.dataset.sys!), { signal });
    sun.addEventListener('blur', () => hover(null), { signal });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-sys]').forEach((sun) =>
    sun.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        openSys(sun.dataset.sys!);
        // keyboard users land on the system's first service
        if (e.detail === 0) setTimeout(() => active()[0]?.el.focus({ preventScroll: true }), reduced() ? 0 : 700);
      },
      { signal },
    ),
  );
  root.querySelectorAll<HTMLButtonElement>('[data-neigh]').forEach((el) =>
    el.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        float(el.dataset.neigh as 'left' | 'right');
      },
      { signal },
    ),
  );
  q('[data-sys-back]')?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      closeSys();
    },
    { signal },
  );
  // clicking empty space steps back: first off the picked service, then out of the system
  root.addEventListener(
    'click',
    (e) => {
      if ((e.target as Element).closest('[data-lab-panel],[data-node],[data-sys-head],[data-sys],[data-neigh]')) return;
      if (picked) pick(null);
      else closeSys();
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
      // ← / → float to the neighbouring system (not while typing, or while a service is open)
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && open && !picked && !(e.target as Element).closest('input,textarea')) {
        e.preventDefault();
        return float(e.key === 'ArrowLeft' ? 'left' : 'right');
      }
      if (e.key !== 'Escape') return;
      if (picked) {
        const prev = picked;
        pick(null);
        bodies.get(prev)?.el.focus({ preventScroll: true });
      } else if (open) closeSys();
    },
    { signal },
  );
  addEventListener(
    'pointermove',
    (e) => {
      if (open || reduced() || mobile() || e.pointerType !== 'mouse') return;
      drift.tx = -((e.clientX / innerWidth) * 2 - 1) * 16;
      drift.ty = -((e.clientY / innerHeight) * 2 - 1) * 10;
      if (!driftRaf) driftRaf = requestAnimationFrame(driftStep);
    },
    { signal, passive: true },
  );
  signal.addEventListener('abort', () => cancelAnimationFrame(driftRaf));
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
    if (res.fresh) fillSides(res.stats?.homelab, res.updatedAt);
    fillAmbient(res.fresh ? res.stats?.homelab : undefined, res.fresh);
    applyStatus();
  });
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = null;
});
