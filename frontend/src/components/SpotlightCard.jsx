import { useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Refined frosted-glass surface with subtle ambient bloom on hover.
 */
export function SpotlightCard({
  children,
  className = 'glass-panel',
  style = {},
  delay = 0,
  glowColor = 'rgba(139, 124, 255, 0.14)',
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.16 }}
      whileHover={{ y: -2, borderColor: 'rgba(245, 245, 250, 0.2)' }}
      transition={{ duration: 0.34, delay, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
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
          inset: '-20%',
          pointerEvents: 'none',
          background: `radial-gradient(circle at 50% 0%, ${glowColor}, transparent 68%)`,
          filter: 'blur(38px)',
          opacity: hovered ? 1 : 0.45,
          transition: 'opacity 280ms ease',
          zIndex: 0,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </motion.div>
  );
}
