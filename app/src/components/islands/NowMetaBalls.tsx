import MetaBalls from '../bits/MetaBalls/MetaBalls';
import { useRichMotion } from './useRichMotion';

// Anime: soft violet metaballs drifting behind the "now watching" orb, contained in its stage.
export default function NowMetaBalls() {
  const ok = useRichMotion();
  if (!ok) return null;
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
      style={{ opacity: 0.7, filter: 'blur(3px)' }}
    />
  );
}
