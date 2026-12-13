// /anime "Hot takes": a canvas black hole you click to fall into, opening a draggable constellation of my Plex reviews.
import type { Stats } from '../lib/stats';

type Review = NonNullable<NonNullable<Stats['anime']>['reviews']>[number];

const safeCover = (p?: string): p is string => !!p && /^\/data\/covers\/[A-Za-z0-9_-]+\.(jpg|webp)$/.test(p);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** Plex stars ×2 -> "★★★½" style string, for labels */
const starText = (rating?: number) => {
  if (rating == null) return 'no stars';
  const v = rating / 2;
  return `${'★'.repeat(Math.floor(v))}${v % 1 ? '½' : ''} (${v}/5)`;
};

/* ------------------------------------------------------------------ */
/* Black hole: accretion disk particles on a tilted orbit, the far    */
/* side lensed into a halo over the top, a photon ring, a dark core.  */
/* ------------------------------------------------------------------ */
interface Mote {
  r: number;
  a: number;
  w: number;
  size: number;
  hue: number;
  light: number;
}

function blackHole(canvas: HTMLCanvasElement, host: HTMLElement, signal: AbortSignal) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let W = 0;
  let H = 0;
  let R = 0;
  let motes: Mote[] = [];
  let boost = 0;
  let target = 0;
  let raf = 0;
  let last = 0;
  let visible = true;
  const TILT = 0.23;

  const seed = () => {
    const n = W < 600 ? 700 : 1500;
    motes = Array.from({ length: n }, () => {
      const t = Math.pow(Math.random(), 1.5);
      const r = R * (1.32 + t * 2.7);
      return {
        r,
        a: Math.random() * Math.PI * 2,
        // Keplerian-ish: inner material laps the outer
        w: 0.9 * Math.pow(R / r, 1.5) * (0.85 + Math.random() * 0.3),
        size: 0.6 + Math.random() * 1.6,
        // hot cyan-white inside, violet then magenta further out
        hue: 190 + t * 120 + (Math.random() - 0.5) * 18,
        light: 88 - t * 30,
      };
    });
  };

  const resize = () => {
    const box = host.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = box.width;
    H = box.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.max(54, Math.min(128, W * 0.11, H * 0.2));
    host.style.setProperty('--hole-r', `${R}px`);
    seed();
  };

  const streak = (m: Mote, x: number, y: number, px: number, py: number, alpha: number) => {
    ctx.strokeStyle = `hsla(${m.hue}, 95%, ${m.light}%, ${alpha})`;
    ctx.lineWidth = m.size;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const draw = (dt: number) => {
    const cx = W / 2;
    const cy = H / 2;
    ctx.clearRect(0, 0, W, H);
    // faint violet haze around the whole thing: a flattened ellipse that fades out before any canvas edge
    const rh = Math.min(W / 2, R * 4.2);
    const sy = Math.min(0.6, (H / 2 / rh) * 0.95);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, sy);
    const haze = ctx.createRadialGradient(0, 0, R * 0.8, 0, 0, rh);
    haze.addColorStop(0, 'rgba(154,140,245,0.22)');
    haze.addColorStop(0.45, 'rgba(91,75,196,0.08)');
    haze.addColorStop(1, 'rgba(11,10,30,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(-rh, -rh, rh * 2, rh * 2);
    ctx.restore();

    const speed = 1 + boost * 2.2;
    const tail = 0.07 + boost * 0.05;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    // far half of the disk (behind the hole), plus its lensed image arching over the top
    for (const m of motes) {
      m.a = (m.a + m.w * dt * speed) % (Math.PI * 2);
      const s = Math.sin(m.a);
      if (s >= 0) continue;
      const c = Math.cos(m.a);
      const pa = m.a - tail * m.w * 3;
      const doppler = 0.45 + 0.55 * (0.5 - 0.5 * c);
      streak(m, cx + m.r * c, cy + m.r * s * TILT, cx + m.r * Math.cos(pa), cy + m.r * Math.sin(pa) * TILT, 0.55 * doppler);
      const rl = R * 1.1 + (m.r - R * 1.32) * 0.2;
      streak(m, cx + rl * c, cy + rl * s, cx + rl * Math.cos(pa), cy + rl * Math.sin(pa), 0.32 * doppler);
    }
    ctx.globalCompositeOperation = 'source-over';
    // the hole itself, with a soft dark shadow
    const shadow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.5);
    shadow.addColorStop(0, 'rgba(0,0,0,1)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    // photon ring
    ctx.globalCompositeOperation = 'lighter';
    const ring = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.16);
    ring.addColorStop(0, 'rgba(230,251,255,0)');
    ring.addColorStop(0.35, `rgba(230,251,255,${0.75 + boost * 0.25})`);
    ring.addColorStop(0.6, 'rgba(120,240,252,0.35)');
    ring.addColorStop(1, 'rgba(154,140,245,0)');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.16, 0, Math.PI * 2);
    ctx.arc(cx, cy, R * 0.98, 0, Math.PI * 2, true);
    ctx.fill();
    // near half of the disk, crossing in front of the hole
    for (const m of motes) {
      const s = Math.sin(m.a);
      if (s < 0) continue;
      const c = Math.cos(m.a);
      const pa = m.a - tail * m.w * 3;
      const doppler = 0.45 + 0.55 * (0.5 - 0.5 * c);
      streak(m, cx + m.r * c, cy + m.r * s * TILT, cx + m.r * Math.cos(pa), cy + m.r * Math.sin(pa) * TILT, 0.75 * doppler);
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  const frame = (t: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
    last = t;
    boost += (target - boost) * Math.min(1, dt * 4);
    draw(dt);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (!raf && visible && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };

  resize();
  if (reduced()) {
    draw(0);
  } else {
    wake();
    const io = new IntersectionObserver((e) => {
      visible = e.some((x) => x.isIntersecting);
      wake();
    });
    io.observe(host);
    signal.addEventListener('abort', () => io.disconnect());
    document.addEventListener('visibilitychange', wake, { signal });
  }
  const ro = new ResizeObserver(() => {
    resize();
    if (reduced()) draw(0);
  });
  ro.observe(host);
  signal.addEventListener('abort', () => {
    ro.disconnect();
    cancelAnimationFrame(raf);
  });
  const spin = (on: boolean) => () => {
    target = on ? 1 : 0;
  };
  host.addEventListener('pointerenter', spin(true), { signal });
  host.addEventListener('pointerleave', spin(false), { signal });
  host.addEventListener('focus', spin(true), { signal });
  host.addEventListener('blur', spin(false), { signal });
}

/* ------------------------------------------------------------------ */
/* Constellation: reviews as stars on a big plane you drag around.     */
/* ------------------------------------------------------------------ */
interface Star {
  r: Review;
  x: number;
  y: number;
  el: HTMLButtonElement;
}

function constellation(dialog: HTMLElement, reviews: Review[], signal: AbortSignal) {
  const space = dialog.querySelector<HTMLElement>('[data-tk-space]')!;
  const world = dialog.querySelector<HTMLElement>('[data-tk-world]')!;
  const lines = dialog.querySelector<SVGSVGElement>('[data-tk-lines]')!;
  const card = dialog.querySelector<HTMLElement>('[data-tk-card]')!;
  const far = dialog.querySelector<HTMLElement>('[data-tk-far]')!;
  const near = dialog.querySelector<HTMLElement>('[data-tk-near]')!;

  // Vogel spiral: even spacing, newest in the middle
  const GAP = 175;
  const stars: Star[] = reviews.map((r, i) => {
    const rad = GAP * Math.sqrt(i + 0.4);
    const th = i * 2.399963 + 0.6;
    const x = Math.round(rad * Math.cos(th) + Math.sin(i * 7.1) * 22);
    const y = Math.round(rad * Math.sin(th) * 0.78 + Math.cos(i * 5.3) * 22);
    const size = Math.round(40 + (r.rating ?? 5) * 4.4);
    const b = el('button', 'tk-star');
    b.type = 'button';
    b.style.cssText = `left:${x}px;top:${y}px;--s:${size}px;--tw:${(3 + (i % 5) * 0.7).toFixed(1)}s;--td:${(-i * 0.37).toFixed(2)}s`;
    b.setAttribute('aria-label', `${r.title}, ${starText(r.rating)}. Read my take`);
    const orb = el('span', 'tk-orb');
    if (safeCover(r.cover)) orb.style.backgroundImage = `url("${r.cover}")`;
    const name = el('span', 'tk-name', r.title);
    const rate = el('span', 'tk-rate', r.rating == null ? '' : `${r.rating / 2}★`);
    b.append(orb, name, rate);
    world.append(b);
    return { r, x, y, el: b };
  });

  // constellation lines: each star to its two nearest neighbours
  const seen = new Set<string>();
  const edges: [number, number][] = [];
  stars.forEach((s, i) => {
    stars
      .map((o, j) => ({ j, d: (o.x - s.x) ** 2 + (o.y - s.y) ** 2 }))
      .filter((o) => o.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .forEach(({ j }) => {
        const k = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (seen.has(k)) return;
        seen.add(k);
        edges.push([i, j]);
      });
  });
  const NS = 'http://www.w3.org/2000/svg';
  const lineEls = edges.map(([a, b]) => {
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', String(stars[a].x));
    l.setAttribute('y1', String(stars[a].y));
    l.setAttribute('x2', String(stars[b].x));
    l.setAttribute('y2', String(stars[b].y));
    lines.append(l);
    return { l, a, b };
  });
  const extent = stars.reduce((m, s) => Math.max(m, Math.abs(s.x), Math.abs(s.y)), 0) + 140;

  // camera
  let px = 0;
  let py = 0;
  let vx = 0;
  let vy = 0;
  let mx = 0;
  let my = 0;
  let raf = 0;
  let glide: { x: number; y: number } | null = null;
  const clamp = (v: number) => Math.max(-extent, Math.min(extent, v));
  const apply = () => {
    // layout size, not the on-screen box: the panel zooms in from a dot when it opens
    const width = space.offsetWidth;
    const height = space.offsetHeight;
    world.style.transform = `translate(${(width / 2 + px + mx * 14).toFixed(1)}px, ${(height / 2 + py + my * 14).toFixed(1)}px)`;
    far.style.transform = `translate(${(px * 0.12 + mx * 6).toFixed(1)}px, ${(py * 0.12 + my * 6).toFixed(1)}px)`;
    near.style.transform = `translate(${(px * 0.3 + mx * 10).toFixed(1)}px, ${(py * 0.3 + my * 10).toFixed(1)}px)`;
  };
  const tick = () => {
    raf = 0;
    if (glide) {
      px += (glide.x - px) * 0.14;
      py += (glide.y - py) * 0.14;
      if (Math.abs(glide.x - px) < 0.5 && Math.abs(glide.y - py) < 0.5) glide = null;
    } else if (!dragging && (Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05)) {
      px = clamp(px + vx);
      py = clamp(py + vy);
      vx *= 0.93;
      vy *= 0.93;
    }
    apply();
    if (glide || (!dragging && (Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05))) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const centreOn = (s: Star) => {
    glide = { x: clamp(-s.x), y: clamp(-s.y) };
    if (reduced()) {
      px = glide.x;
      py = glide.y;
      glide = null;
      apply();
    } else kick();
  };

  // dragging (mouse, pen or touch); a press that barely moves still counts as a click on a star
  let dragging = false;
  let moved = 0;
  let lx = 0;
  let ly = 0;
  let lt = 0;
  let pid = -1;
  space.addEventListener(
    'pointerdown',
    (e) => {
      if ((e.target as Element).closest('[data-tk-card]')) return;
      dragging = true;
      moved = 0;
      glide = null;
      vx = vy = 0;
      lx = e.clientX;
      ly = e.clientY;
      lt = performance.now();
      // capture only once it turns into a drag (below): capturing on press would retarget a plain click away from the star
      pid = e.pointerId;
    },
    { signal },
  );
  space.addEventListener(
    'pointermove',
    (e) => {
      const box = space.getBoundingClientRect();
      // gentle parallax towards wherever the pointer is
      mx = ((e.clientX - box.left) / box.width - 0.5) * -2;
      my = ((e.clientY - box.top) / box.height - 0.5) * -2;
      if (dragging) {
        const dx = e.clientX - lx;
        const dy = e.clientY - ly;
        const now = performance.now();
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 4 && pid !== -1 && !space.hasPointerCapture(pid)) {
          space.setPointerCapture(pid);
          space.classList.add('grabbing');
        }
        px = clamp(px + dx);
        py = clamp(py + dy);
        const dtm = Math.max(1, now - lt);
        vx = (dx / dtm) * 16;
        vy = (dy / dtm) * 16;
        lx = e.clientX;
        ly = e.clientY;
        lt = now;
      }
      if (!reduced()) apply();
    },
    { signal },
  );
  const release = () => {
    if (!dragging) return;
    dragging = false;
    pid = -1;
    space.classList.remove('grabbing');
    if (performance.now() - lt > 80 || reduced()) vx = vy = 0;
    kick();
  };
  space.addEventListener('pointerup', release, { signal });
  space.addEventListener('pointercancel', release, { signal });
  space.addEventListener(
    'click',
    (e) => {
      // the click that ends a drag isn't a click on a star; reset so the next (or a keyboard) click goes through
      if (moved > 6) {
        e.stopPropagation();
        e.preventDefault();
      }
      moved = 0;
    },
    { capture: true, signal },
  );
  space.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      glide = null;
      px = clamp(px - e.deltaX);
      py = clamp(py - e.deltaY);
      apply();
    },
    { passive: false, signal },
  );
  space.addEventListener(
    'keydown',
    (e) => {
      const step = 90;
      const k: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      const d = k[e.key];
      if (!d || (e.target as Element).closest('[data-tk-card]')) return;
      e.preventDefault();
      glide = { x: clamp(px + d[0]), y: clamp(py + d[1]) };
      kick();
    },
    { signal },
  );

  // reading a review
  let open: Star | null = null;
  const show = (s: Star | null) => {
    open = s;
    stars.forEach((o) => o.el.classList.toggle('on', o === s));
    lineEls.forEach(({ l, a, b }) => l.classList.toggle('on', !!s && (stars[a] === s || stars[b] === s)));
    card.hidden = !s;
    if (!s) return;
    const r = s.r;
    const poster = card.querySelector<HTMLElement>('[data-tk-poster]')!;
    poster.style.backgroundImage = safeCover(r.cover) ? `url("${r.cover}")` : '';
    card.querySelector('[data-tk-title]')!.textContent = r.title;
    const st = card.querySelector<HTMLElement>('[data-tk-stars]')!;
    st.replaceChildren();
    for (let i = 1; i <= 5; i++) {
      const v = (r.rating ?? 0) / 2;
      st.append(el('span', v >= i ? 'on' : v >= i - 0.5 ? 'half' : '', '★'));
    }
    st.setAttribute('aria-label', starText(r.rating));
    const text = card.querySelector<HTMLElement>('[data-tk-text]')!;
    text.textContent = r.text;
    text.classList.toggle('spoiler', !!r.spoilers);
    card.querySelector('[data-tk-date]')!.textContent = `${fmtDate(r.date)}${r.spoilers ? ' · spoilers: tap the text to reveal' : ''}`;
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';
    centreOn(s);
  };
  stars.forEach((s) =>
    s.el.addEventListener(
      'click',
      () => {
        show(open === s ? null : s);
      },
      { signal },
    ),
  );
  stars.forEach((s) => s.el.addEventListener('focus', () => centreOn(s), { signal }));
  card.querySelector('[data-tk-text]')?.addEventListener('click', (e) => (e.currentTarget as HTMLElement).classList.remove('spoiler'), { signal });
  card.querySelector('[data-tk-card-close]')?.addEventListener('click', () => show(null), { signal });

  // filters dim the stars outside the range
  dialog.querySelectorAll<HTMLButtonElement>('[data-tk-filter]').forEach((b) =>
    b.addEventListener(
      'click',
      () => {
        const f = b.dataset.tkFilter;
        dialog.querySelectorAll('[data-tk-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        stars.forEach((s) => {
          const v = (s.r.rating ?? 0) / 2;
          const inRange = f === 'high' ? v >= 4 : f === 'mid' ? v >= 3 && v < 4 : f === 'low' ? v < 3 : true;
          s.el.classList.toggle('dim', !inRange);
          s.el.tabIndex = inRange ? 0 : -1;
        });
      },
      { signal },
    ),
  );

  return {
    reset() {
      px = py = vx = vy = mx = my = 0;
      glide = null;
      show(null);
      apply();
    },
    closeCard() {
      if (!open) return false;
      show(null);
      return true;
    },
  };
}

/* ------------------------------------------------------------------ */
export function initHotTakes(reviews: Review[], signal: AbortSignal) {
  const section = document.querySelector<HTMLElement>('[data-takes-section]');
  const hole = document.querySelector<HTMLButtonElement>('[data-hole]');
  const canvas = document.querySelector<HTMLCanvasElement>('[data-hole-canvas]');
  const dialog = document.querySelector<HTMLElement>('[data-takes]');
  if (!section || !hole || !canvas || !dialog) return;
  section.hidden = !reviews.length;
  if (!reviews.length) return;
  // the page content sits in transformed (parallax) layers, which would trap a fixed overlay: lift it out to <body>
  if (dialog.parentElement !== document.body) document.body.append(dialog);
  const count = document.querySelector('[data-hole-count]');
  if (count) count.textContent = `${reviews.length} reviews inside · click to fall in`;

  blackHole(canvas, hole, signal);
  const sky = constellation(dialog, reviews, signal);
  const root = document.documentElement;

  const open = () => {
    if (!dialog.hidden) return;
    hole.classList.add('falling');
    const go = () => {
      dialog.hidden = false;
      root.classList.add('tk-open');
      sky.reset();
      dialog.querySelector<HTMLElement>('[data-tk-space]')?.focus({ preventScroll: true });
    };
    if (reduced()) go();
    else setTimeout(go, 380);
  };
  const close = () => {
    if (dialog.hidden) return;
    dialog.classList.add('closing');
    const done = () => {
      dialog.hidden = true;
      dialog.classList.remove('closing');
      root.classList.remove('tk-open');
      hole.classList.remove('falling');
      hole.focus({ preventScroll: true });
    };
    if (reduced()) done();
    else setTimeout(done, 280);
  };
  hole.addEventListener('click', open, { signal });
  dialog.querySelector('[data-tk-close]')?.addEventListener('click', close, { signal });
  // a click on the blurred backdrop (outside the panel) closes it
  dialog.addEventListener(
    'click',
    (e) => {
      if (e.target === dialog) close();
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (dialog.hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!sky.closeCard()) close();
      }
      // keep Tab inside the dialog
      if (e.key === 'Tab') {
        const f = [...dialog.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]), [tabindex="0"]')].filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    { signal },
  );
  // leaving the page with it open: don't keep the scroll lock
  signal.addEventListener('abort', () => root.classList.remove('tk-open'));
}
