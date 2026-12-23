// Draws the glowing waves and the homelab bridge dashes. As SVG animations they made the browser
// restyle and repaint the page 60 times a second; from a worker the page does nothing per frame.
export interface WaveLine {
  /** the two shapes it sways between: SVG paths with the same commands (one M, one C) */
  from: string;
  to: string;
  color: string;
  width: number;
  opacity: number;
  /** drop-shadow radius */
  glow?: number;
  /** seconds for from -> to -> from */
  dur: number;
}
export interface DashLine {
  d: string;
  /** seconds for the dashes to travel 40 units */
  dur: number;
  /** seconds until it fades in */
  delay: number;
}
export type Drawing = { box: [number, number]; waves?: WaveLine[]; dashes?: DashLine[] };
export type Size = { width: number; height: number; dpr: number };
export type WaveMessage =
  | { type: 'add'; id: number; canvas: OffscreenCanvas; drawing: Drawing; size: Size }
  | { type: 'size'; id: number; size: Size }
  | { type: 'visible'; id: number; visible: boolean };

/** Room around the drawing for the glow, in CSS px (.wave-box canvas in global.css). */
const BLEED = 28;
const DASH = { color: '#30d8f0', width: 1.6, opacity: 0.4, pattern: [4, 16], fade: 0.8 };

type Item = {
  ctx: OffscreenCanvasRenderingContext2D;
  drawing: Drawing;
  size: Size;
  shapes: [number[], number[]][];
  paths: Path2D[];
  visible: boolean;
  t: number;
};
const items = new Map<number, Item>();
const numbers = (d: string) => d.match(/-?[\d.]+/g)!.map(Number);

function draw({ ctx, drawing, size, shapes, paths, t }: Item) {
  const { canvas } = ctx;
  const [w, h] = drawing.box;
  const place = () =>
    ctx.setTransform((size.width * size.dpr) / w, 0, 0, (size.height * size.dpr) / h, BLEED * size.dpr, BLEED * size.dpr);
  const unplace = () => ctx.setTransform(1, 0, 0, 1, 0, 0);
  unplace();
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawing.waves?.forEach((line, i) => {
    const [a, b] = shapes[i];
    const k = 1 - Math.abs(((t / line.dur) % 1) * 2 - 1);
    const p = a.map((n, j) => n + (b[j] - n) * k);
    place();
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let j = 2; j < p.length; j += 6) ctx.bezierCurveTo(p[j], p[j + 1], p[j + 2], p[j + 3], p[j + 4], p[j + 5]);
    ctx.strokeStyle = line.color;
    ctx.lineWidth = line.width;
    if (!line.glow) {
      ctx.globalAlpha = line.opacity;
      ctx.stroke();
      return;
    }
    // line and glow fade as one, like SVG opacity: drawn solid first (so a glowing line goes first), then faded.
    // canvas blur is twice the deviation that CSS drop-shadow takes, and ignores the transform
    ctx.globalAlpha = 1;
    ctx.shadowColor = line.color;
    ctx.shadowBlur = line.glow * 2 * size.dpr;
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    unplace();
    ctx.globalAlpha = line.opacity;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  });

  if (!drawing.dashes) return;
  place();
  ctx.strokeStyle = DASH.color;
  ctx.lineWidth = DASH.width;
  ctx.lineCap = 'round';
  ctx.setLineDash(DASH.pattern);
  drawing.dashes.forEach((line, i) => {
    const p = Math.min(1, Math.max(0, (t - line.delay) / DASH.fade));
    if (!p) return;
    ctx.globalAlpha = DASH.opacity * (1 - (1 - p) ** 3);
    ctx.lineDashOffset = -40 * ((t / line.dur) % 1);
    ctx.stroke(paths[i]);
  });
}

function resize(it: Item, size: Size) {
  it.size = size;
  it.ctx.canvas.width = Math.max(1, Math.round((size.width + 2 * BLEED) * size.dpr));
  it.ctx.canvas.height = Math.max(1, Math.round((size.height + 2 * BLEED) * size.dpr));
}

let raf = 0;
let last = 0;
function frame(now: number) {
  raf = 0;
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  items.forEach((it) => {
    if (!it.visible) return;
    it.t += dt;
    draw(it);
  });
  wake();
}
function wake() {
  if (raf) return;
  if ([...items.values()].some((it) => it.visible)) raf = requestAnimationFrame(frame);
  else last = 0;
}

addEventListener('message', ({ data }: MessageEvent<WaveMessage>) => {
  if (data.type === 'add') {
    const ctx = data.canvas.getContext('2d');
    if (!ctx) return;
    const { waves = [], dashes = [] } = data.drawing;
    const it: Item = {
      ctx,
      drawing: data.drawing,
      size: data.size,
      shapes: waves.map((l) => [numbers(l.from), numbers(l.to)]),
      paths: dashes.map((l) => new Path2D(l.d)),
      visible: true,
      t: 0,
    };
    resize(it, data.size);
    draw(it);
    items.set(data.id, it);
    postMessage(data.id);
  } else {
    const it = items.get(data.id);
    if (!it) return;
    if (data.type === 'visible') it.visible = data.visible;
    else {
      resize(it, data.size);
      draw(it);
    }
  }
  wake();
});
