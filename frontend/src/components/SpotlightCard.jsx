import { useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Interactive card with mouse-tracking radial spotlight glow and spring hover lift.
 */
export function SpotlightCard({
  children,
  className = 'card',
  style = {},
  delay = 0,
}) {
  const [coords, setCoords] = useState({ x: 0, y: 0, active: false });

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      whileHover={{ y: -5, boxShadow: 'var(--shadow-lg)' }}
      transition={{ duration: 0.36, delay, ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setCoords((c) => ({ ...c, active: false }))}
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        ...style,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: coords.active ? 1 : 0,
          transition: 'opacity 250ms ease',
          background: `radial-gradient(360px circle at ${coords.x}px ${coords.y}px, rgba(99, 91, 255, 0.1), transparent 70%)`,
          zIndex: 0,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </motion.div>
  );
}
