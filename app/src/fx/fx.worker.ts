// The two WebGL effects, drawn off the main thread: the page itself does no work per frame.
import { container, emit, resized, seen, view, win } from './worker-dom';
import { mount } from './react-shim';
import Galaxy from '../components/bits/Galaxy/Galaxy';
import MetaBalls from '../components/bits/MetaBalls/MetaBalls';

const EFFECTS = {
  // Home hero background: a slowly turning starfield in the logo's cyans and violets.
  // The cursor doesn't distort it; a click sends the stars into a short warp.
  galaxy: (canvas: OffscreenCanvas) => {
    const render = mount(Galaxy, { div: container, canvas });
    return (level: number) =>
      render({
        starColors: ['#E6FBFF', '#78F0FC', '#30D8F0', '#9A8CF5', '#D4CCFF'],
        density: 1.1,
        starSpeed: 0.35,
        speed: 0.8,
        rotationSpeed: 0.04,
        glowIntensity: 0.45,
        twinkleIntensity: 0.5,
        saturation: 0.6,
        hueShift: 190,
        mouseInteraction: false,
        mouseRepulsion: false,
        clickWarp: true,
        transparent: true,
        dpr: level ? 1 : 1.5,
        layers: level ? 3 : 4,
      });
  },
  // Anime: soft violet metaballs drifting behind the "now watching" orb.
  metaballs: (canvas: OffscreenCanvas) => {
    const render = mount(MetaBalls, { div: container, canvas });
    return () =>
      render({
        color: '#7A6AE0',
        cursorBallColor: '#30D8F0',
        cursorBallSize: 2,
        ballCount: 12,
        animationSize: 34,
        speed: 0.25,
        motion: 'lava',
        clumpFactor: 1.1,
        enableTransparency: true,
        clickBurst: false,
        // it is blurred by CSS anyway, so rendering above 1x is invisible cost
        dpr: 1,
      });
  },
};
export type EffectName = keyof typeof EFFECTS;

/** A software (no GPU) WebGL renderer can't afford a full-screen shader. */
function noGpu() {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl');
  if (!gl) return true;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(renderer);
}

/* Adaptive quality: counts the frames the effect draws and steps down if the device struggles.
   0 = full, 1 = reduced (lower resolution / fewer layers), 2 = off (CSS fallback shows).
   It only ever steps down, so it never flickers back and forth. */
const TARGET_FPS = 45;
let level = 0;
let render: (level: number) => void;
let frames = 0;
let since = 0;

/** Starts counting afresh, ignoring the first second: shader compile and first uploads aren't representative. */
function restartJudge() {
  frames = 0;
  since = performance.now() + 1000;
}
function judge(t: number) {
  if (t < since) return;
  if (!frames++) since = t;
  if (t - since < 2500) return;
  const fps = ((frames - 1) * 1000) / (t - since);
  frames = 0;
  if (fps >= TARGET_FPS) return;
  if (++level >= 2) return postMessage('off');
  restartJudge();
  render(level);
}

const raf = requestAnimationFrame.bind(globalThis);
let last = 0;
globalThis.requestAnimationFrame = (fn) =>
  raf((t) => {
    // a long gap means a hidden tab, not a slow device
    if (t - last > 1000) restartJudge();
    last = t;
    judge(t);
    fn(t);
  });

export type Rect = { left: number; top: number; width: number; height: number };
export type FxMessage =
  | { type: 'init'; effect: EffectName; canvas: OffscreenCanvas; rect: Rect; dpr: number }
  | { type: 'size'; rect: Rect }
  | { type: 'visible'; visible: boolean }
  | { type: 'pointer'; name: string; event: Record<string, unknown>; rect: Rect };

addEventListener('message', ({ data }: MessageEvent<FxMessage>) => {
  if (data.type === 'init') {
    if (noGpu()) return postMessage('unsupported');
    Object.assign(view, data.rect);
    win.devicePixelRatio = data.dpr;
    render = EFFECTS[data.effect](data.canvas);
    restartJudge();
    render(0);
    postMessage('ready');
  } else if (data.type === 'size') {
    Object.assign(view, data.rect);
    resized();
  } else if (data.type === 'visible') {
    restartJudge();
    seen(data.visible);
  } else {
    Object.assign(view, data.rect);
    emit(data.name, data.event);
  }
});
