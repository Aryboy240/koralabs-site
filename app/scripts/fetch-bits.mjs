// React Bits components are kept out of git (MIT + Commons Clause: no redistributing the components).
// This downloads them into src/components/bits/ and adds the licence header. Run from app/:
//   node scripts/fetch-bits.mjs
// Set REACT_BITS_REF to a commit hash to pin the version (defaults to main).
import { mkdir, writeFile } from 'node:fs/promises';

const REF = process.env.REACT_BITS_REF ?? 'main';
const BASE = `https://raw.githubusercontent.com/DavidHDev/react-bits/${REF}`;
const OUT = 'src/components/bits';
const HEADER = `/*!
 * Copied from React Bits (https://reactbits.dev, https://github.com/DavidHDev/react-bits)
 * Copyright (c) 2026 David Haz. MIT + Commons Clause License Condition v1.0, see ../LICENSE.md.
 * Used as part of this website only; not for resale or redistribution as a component.
 */
`;
const FILES = [
  ['src/ts-default/Backgrounds/LiquidEther/LiquidEther.tsx', 'LiquidEther/LiquidEther.tsx'],
  ['src/ts-default/Backgrounds/LiquidEther/LiquidEther.css', 'LiquidEther/LiquidEther.css'],
  ['src/ts-default/Animations/MetaBalls/MetaBalls.tsx', 'MetaBalls/MetaBalls.tsx'],
  ['src/ts-default/Animations/MetaBalls/MetaBalls.css', 'MetaBalls/MetaBalls.css'],
  ['LICENSE.md', 'LICENSE.md'],
];

for (const [src, dest] of FILES) {
  const res = await fetch(`${BASE}/${src}`);
  if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
  let text = await res.text();
  if (dest.endsWith('.tsx')) text = HEADER + text.replace(/^'use client';\r?\n\r?\n/, '');
  const path = `${OUT}/${dest}`;
  await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  await writeFile(path, text);
  console.log('wrote', path);
}
