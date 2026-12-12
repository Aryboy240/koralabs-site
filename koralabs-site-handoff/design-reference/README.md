# Design reference: koralabs.uk mockups

These are the approved mockups for the site, exported from a design canvas. Treat them as the **visual and motion spec**: match their layout, colours, type, spacing, animations and timings as closely as you can. `../BRIEF.md` says what the real build adds on top: real data, WebGL backgrounds, Astro View Transitions and mobile layouts.

## Pages

| File | Route |
|---|---|
| `pages/Main.dc.html` | `/` (Home) |
| `pages/Projects.dc.html` | `/projects` |
| `pages/Homelab.dc.html` | `/homelab` |
| `pages/Anime.dc.html` | `/anime` |
| `pages/Markets.dc.html` | `/markets` |
| `pages/Music.dc.html` | `/music` |
| `pages/About.dc.html` | `/about` |

Assets: `assets/kl-logo.png` is the transparent logo used in the mockups. `assets/KoraLabs-BBlack.png` is the original logo on black. Make a clean SVG and a favicon set from these.

## How to read the files

They are written in a small template format and won't open as normal web pages. Read them as source:

- **Markup** sits inside `<x-dc> … </x-dc>`. Inline `style="…"` holds the exact values, and the `<helmet><style>` block holds the keyframes and shared classes: `.blob`, `.glass`, `.liquid-text`, `[data-reveal]`, `.drip`, `.crack` and so on. Copy these values.
- **`{{name}}`** is a value computed in the `renderVals()` method of the `<script type="text/x-dc">` block at the bottom of each file. Turn it into a prop, state, or computed value.
- **`<sc-for list="{{items}}" as="item">`** is a loop, and **`<sc-if value="{{x}}">`** is a conditional. Turn these into `.map()` and `&&` in React or Astro.
- **`onClick="{{fn}}"` and `ref="{{rX}}"`** are event handlers and DOM refs, defined in `renderVals()`.
- **`href="Anime.dc.html"`** means a link to `/anime`.
- **The class at the bottom** contains logic you should port:
  - `scr()`: the ASCII scramble that types in each page's main title and subtitle.
  - the `requestAnimationFrame` loop: the blob cursor and three-layer parallax.
  - `startWarp()` / `arriveAt()`: the planet "fling" page transition.
  - `revealSetup()`: scroll reveal with IntersectionObserver.
  - the Homelab, Hall of fame and Markets galaxy zoom transforms.
  - the About carousel ring maths.
  - the Markets compound-interest calculator.
- Text in **[square brackets]** is a placeholder for real data or my own words. Don't invent it. Wire it to `stats.json` or the `src/data/*.json` files from the brief, or leave a clear TODO.

## What the real build should improve

- Swap the CSS blob backgrounds for the WebGL versions in the brief (React Bits: Liquid Ether and similar). Keep the CSS versions as the fallback for phones and reduced motion.
- Use real View Transitions for the planet fling, so there's no white flash between pages.
- Use a force-directed layout for the Homelab map so nodes can be dragged.
- Add mobile layouts. The mockups are desktop-first at 1440px wide.
