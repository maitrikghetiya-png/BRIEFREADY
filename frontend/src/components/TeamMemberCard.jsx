import { useState } from 'react';
import { motion } from 'framer-motion';

export function TeamMemberCard({ member, index = 0 }) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.article
      tabIndex={0}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.35, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className="glass-panel"
      style={{
        position: 'relative',
        overflow: 'hidden',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        borderColor: hovered ? 'var(--accent-primary-border)' : 'var(--border-color)',
        boxShadow: hovered ? 'var(--shadow-md), var(--shadow-glow)' : 'var(--shadow-sm)',
        transition: 'border-color var(--transition-base), box-shadow var(--transition-base)',
      }}
    >
      {/* Subtle Violet Ambient Lighting on Hover */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '-25% -10% auto -10%',
          height: '220px',
          background: 'radial-gradient(circle at 50% 30%, rgba(139, 124, 255, 0.2), transparent 70%)',
          filter: 'blur(36px)',
          opacity: hovered ? 1 : 0.25,
          transition: 'opacity 280ms ease',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      {/* Portrait Frame with Staggered Reveal */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.48, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
        style={{
          position: 'relative',
          zIndex: 1,
          borderRadius: 'var(--radius-md)',
          overflow: 'hidden',
          aspectRatio: '4 / 4.3',
          backgroundColor: 'var(--bg-secondary)',
          border: `1px solid ${hovered ? 'rgba(182, 169, 255, 0.32)' : 'var(--border-color)'}`,
          marginBottom: '18px',
          transition: 'border-color var(--transition-base)',
        }}
      >
        <img
          src={member.photo}
          alt={`${member.name} — ${member.role}`}
          loading="lazy"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center 18%',
            display: 'block',
            transform: hovered ? 'scale(1.03)' : 'scale(1)',
            transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </motion.div>

      {/* Member Info */}
      <div style={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', flexDirection: 'column' }}>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.68rem',
            fontWeight: 600,
            letterSpacing: '0.08em',
            color: 'var(--accent-lavender)',
            marginBottom: '4px',
          }}
        >
          {member.badge}
        </span>

        <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '4px' }}>
          {member.name}
        </h3>

        <p
          style={{
            fontSize: '0.88rem',
            fontWeight: 600,
            color: 'var(--accent-blue)',
            marginBottom: '12px',
          }}
        >
          {member.role}
        </p>

        {Array.isArray(member.contributions) && member.contributions.length > 0 ? (
          <ul
            style={{
              margin: '0 0 16px 0',
              paddingLeft: '18px',
              display: 'grid',
              gap: '6px',
              fontSize: '0.86rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.5,
            }}
          >
            {member.contributions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <p
            style={{
              fontSize: '0.86rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.55,
              marginBottom: '16px',
            }}
          >
            {member.description}
          </p>
        )}

        {/* Technology Tags */}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: '14px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px',
          }}
        >
          {member.tags.map((tag) => (
            <span
              key={tag}
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.7rem',
                padding: '3px 9px',
                borderRadius: 'var(--radius-pill)',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </motion.article>
  );
}
