import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { useIsParallaxEnabled } from './ScrollPrimitives';

/**
 * Multi-layer Pryzm-inspired atmospheric parallax lighting + subtle film grain.
 * Each radial bloom moves at a distinct scroll speed on desktop; static on mobile/reduced-motion.
 */
export function AtmosphericBackground() {
  const parallaxEnabled = useIsParallaxEnabled();
  const { scrollYProgress } = useScroll();

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 26,
    mass: 0.5,
  });

  const violetY = useTransform(smoothProgress, [0, 1], [0, -160]);
  const violetX = useTransform(smoothProgress, [0, 1], [0, -50]);
  const blueY = useTransform(smoothProgress, [0, 1], [0, 130]);
  const blueX = useTransform(smoothProgress, [0, 1], [0, 45]);
  const lavenderY = useTransform(smoothProgress, [0, 1], [0, -90]);

  return (
    <div
      aria-hidden="true"
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
        overflow: 'hidden',
      }}
    >
      {/* Layer 1: Top-right Violet Bloom */}
      <motion.div
        style={{
          position: 'absolute',
          top: '-14%',
          right: '2%',
          width: '660px',
          height: '660px',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(139, 124, 255, 0.16) 0%, rgba(139, 124, 255, 0) 68%)',
          y: parallaxEnabled ? violetY : 0,
          x: parallaxEnabled ? violetX : 0,
          willChange: parallaxEnabled ? 'transform' : 'auto',
        }}
      />

      {/* Layer 2: Mid-left Electric Blue Bloom */}
      <motion.div
        style={{
          position: 'absolute',
          top: '22%',
          left: '-12%',
          width: '580px',
          height: '580px',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(108, 156, 255, 0.12) 0%, rgba(108, 156, 255, 0) 70%)',
          y: parallaxEnabled ? blueY : 0,
          x: parallaxEnabled ? blueX : 0,
          willChange: parallaxEnabled ? 'transform' : 'auto',
        }}
      />

      {/* Layer 3: Bottom Soft Lavender Bloom */}
      <motion.div
        style={{
          position: 'absolute',
          bottom: '-18%',
          right: '20%',
          width: '540px',
          height: '540px',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(182, 169, 255, 0.1) 0%, rgba(182, 169, 255, 0) 70%)',
          y: parallaxEnabled ? lavenderY : 0,
          willChange: parallaxEnabled ? 'transform' : 'auto',
        }}
      />

      {/* Fine Film Grain */}
      <div
        className="film-grain"
        style={{
          position: 'absolute',
          inset: 0,
        }}
      />
    </div>
  );
}
