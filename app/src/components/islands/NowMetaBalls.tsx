import MetaBalls from '../bits/MetaBalls/MetaBalls';
import { useAdaptiveLevel, useRichMotion } from './useRichMotion';

// Anime: soft violet metaballs drifting behind the "now watching" orb, contained in its stage.
export default function NowMetaBalls() {
  const ok = useRichMotion();
  // switched off (CSS blobs show instead) if the device can't keep up
  const level = useAdaptiveLevel(ok);
  if (!ok || level >= 2) return null;
  return (
    <MetaBalls
      color="#7A6AE0"
      cursorBallColor="#30D8F0"
      cursorBallSize={2}
      ballCount={12}
      animationSize={34}
      speed={0.25}
      motion="lava"
      clumpFactor={1.1}
      enableTransparency
      clickBurst={false}
      // it is blurred by CSS anyway, so rendering above 1x is invisible cost
      dpr={1}
      style={{ opacity: 0.7, filter: 'blur(3px)' }}
    />
  );
}
