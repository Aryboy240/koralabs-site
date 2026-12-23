// Pauses looping CSS animations while they are out of view ([data-off] in global.css). A single one running
// off screen makes the browser produce full main-thread frames 60 times a second, re-ticking every animation.
// Anything inside an animated parent (a moon on its orbit) pauses and resumes with that parent, so they stay in sync.
const loops = new Set<Element>();
let fresh: Element[] = [];
let queued = false;
let io: IntersectionObserver | null = null;

const inLoop = (el: Element) => {
  for (let p = el.parentElement; p; p = p.parentElement) if (loops.has(p)) return true;
  return false;
};

function watch() {
  queued = false;
  io ??= new IntersectionObserver(
    (entries) => entries.forEach((en) => en.target.toggleAttribute('data-off', !en.isIntersecting && !inLoop(en.target))),
    // glows and blurs reach past the box
    { rootMargin: '120px' },
  );
  // the whole batch is known by now, so only the outermost ones are observed
  fresh.forEach((el) => inLoop(el) || io!.observe(el));
  fresh = [];
}

function add(el: Element) {
  if (loops.has(el)) return;
  loops.add(el);
  fresh.push(el);
  if (!queued) setTimeout(watch);
  queued = true;
}

document.addEventListener('animationstart', (e) => {
  const el = e.target as Element;
  if (getComputedStyle(el, e.pseudoElement || null).animationIterationCount.includes('infinite')) add(el);
});
// the ones that started before this script ran
document.addEventListener('astro:page-load', () =>
  document.getAnimations().forEach((a) => {
    const effect = a.effect as KeyframeEffect | null;
    if (effect?.target && effect.getTiming().iterations === Infinity) add(effect.target);
  }),
);

document.addEventListener('astro:after-swap', () => {
  io?.disconnect();
  io = null;
  loops.clear();
  fresh = [];
});
