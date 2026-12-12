import { useEffect, useState } from 'react';
import Galaxy from '../bits/Galaxy/Galaxy';
import { useRichMotion } from './useRichMotion';

// Home hero background: a slowly turning starfield in the logo's cyans and violets.
// Stars drift away from the cursor; a click sends them into a short warp.
export default function HeroGalaxy() {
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
    <Galaxy
      starColors={['#E6FBFF', '#78F0FC', '#30D8F0', '#9A8CF5', '#D4CCFF']}
      density={1.1}
      starSpeed={0.35}
      speed={0.8}
      rotationSpeed={0.04}
      glowIntensity={0.45}
      twinkleIntensity={0.5}
      saturation={0.6}
      hueShift={190}
      mouseRepulsion
      repulsionStrength={2.2}
      clickWarp
      transparent
      dpr={1.5}
      style={{ opacity: shown ? 0.9 : 0, transition: 'opacity 1.6s ease' }}
    />
  );
}
