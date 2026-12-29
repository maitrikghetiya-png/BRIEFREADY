import { useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Pryzm-inspired dark surface card with subtle ambient glow bleed and hover lift.
 */
export function SpotlightCard({
  children,
  className = 'card',
  style = {},
  delay = 0,
  glowColor = 'rgba(255, 255, 255, 0.06)',
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.16 }}
      whileHover={{ y: -3, borderColor: 'rgba(255, 255, 255, 0.22)' }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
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
          filter: 'blur(40px)',
          opacity: hovered ? 1 : 0.45,
          transition: 'opacity 300ms ease',
          zIndex: 0,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </motion.div>
  );
}
