import { motion } from 'framer-motion';

/**
 * Subtle Pryzm-inspired atmospheric lighting + film grain layer.
 * Lightweight CSS radial blooms with gentle desktop motion; respects reduced-motion.
 */
export function AtmosphericBackground() {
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
      {/* Top-right Violet Bloom */}
      <motion.div
        className="ambient-animated-orb"
        animate={{ x: [0, 28, -16, 0], y: [0, -18, 14, 0], scale: [1, 1.06, 0.96, 1] }}
        transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }}
        style={{
          position: 'absolute',
          top: '-14%',
          right: '4%',
          width: '620px',
          height: '620px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(139, 124, 255, 0.14) 0%, rgba(139, 124, 255, 0) 68%)',
        }}
      />

      {/* Mid-left Electric Blue Bloom */}
      <motion.div
        className="ambient-animated-orb"
        animate={{ x: [0, -22, 18, 0], y: [0, 22, -14, 0] }}
        transition={{ repeat: Infinity, duration: 22, ease: 'easeInOut' }}
        style={{
          position: 'absolute',
          top: '28%',
          left: '-10%',
          width: '540px',
          height: '540px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(108, 156, 255, 0.1) 0%, rgba(108, 156, 255, 0) 70%)',
        }}
      />

      {/* Bottom Soft Lavender Bloom */}
      <div
        style={{
          position: 'absolute',
          bottom: '-18%',
          right: '24%',
          width: '520px',
          height: '520px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(182, 169, 255, 0.08) 0%, rgba(182, 169, 255, 0) 70%)',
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
