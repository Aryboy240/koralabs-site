// Builds the transparent logo + favicon set from the original logo on black.
// Run from app/: `node scripts/make-icons.mjs`
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const SRC = '../koralabs-site-handoff/design-reference/assets/KoraLabs-BBlack.png';
const OUT = 'public/brand';
await mkdir(OUT, { recursive: true });

// Alpha from brightness: a = max(r,g,b); colour is un-premultiplied so the glow stays cyan, not grey.
const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const px = info.width * info.height;
const rgba = Buffer.alloc(px * 4);
for (let i = 0; i < px; i++) {
  const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
  const a = Math.max(r, g, b);
  // drop near-black noise from the background
  const alpha = a < 10 ? 0 : a;
  const k = alpha ? 255 / alpha : 0;
  rgba[i * 4] = Math.min(255, Math.round(r * k));
  rgba[i * 4 + 1] = Math.min(255, Math.round(g * k));
  rgba[i * 4 + 2] = Math.min(255, Math.round(b * k));
  rgba[i * 4 + 3] = alpha;
}
const transparent = await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
  .trim({ threshold: 4 })
  .png()
  .toBuffer();

await sharp(transparent).resize({ width: 600 }).png({ compressionLevel: 9 }).toFile(`${OUT}/kl-logo.png`);
await sharp(transparent).resize({ width: 240 }).webp({ quality: 90 }).toFile(`${OUT}/kl-logo-240.webp`);

// Square icons: logo centred on the page black with a little padding.
const square = async (size, pad, bg) => {
  const inner = Math.round(size * (1 - pad * 2));
  const logo = await sharp(transparent).resize({ width: inner, height: inner, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: logo, gravity: 'center' }])
    .png({ compressionLevel: 9 });
};
const black = { r: 3, g: 3, b: 10, alpha: 1 };
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
await (await square(32, 0.04, clear)).toFile(`${OUT}/favicon-32.png`);
await (await square(180, 0.14, black)).toFile(`${OUT}/apple-touch-icon.png`);
await (await square(192, 0.14, black)).toFile(`${OUT}/icon-192.png`);
await (await square(512, 0.14, black)).toFile(`${OUT}/icon-512.png`);

console.log('icons written to', OUT);
