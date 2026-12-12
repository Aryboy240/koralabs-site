import { useEffect, useState } from 'react';
import LiquidEther from '../bits/LiquidEther/LiquidEther';
import { useRichMotion } from './useRichMotion';

// Home hero background: logo cyans flowing over deep violet/teal, reacting to the cursor.
export default function HeroLiquid() {
  const ok = useRichMotion();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!ok) return setShown(false);
    // fade in once the first frames are drawn so the swap from the CSS blobs is soft
    const t = setTimeout(() => setShown(true), 120);
    return () => clearTimeout(t);
  }, [ok]);
  if (!ok) return null;
  return (
    <LiquidEther
      // deeper palette (no near-white cyan) and gentler forces so it reads as a slow glow, not smoke
      colors={['#1A1240', '#2E1F7A', '#0E5F70', '#30D8F0']}
      intensity={1.1}
      mouseForce={14}
      cursorSize={90}
      persistence={0.85}
      resolution={0.45}
      autoDemo
      autoSpeed={0.28}
      autoIntensity={1.4}
      maxDevicePixelRatio={1.5}
      style={{ opacity: shown ? 0.5 : 0, transition: 'opacity 1.6s ease' }}
    />
  );
}
