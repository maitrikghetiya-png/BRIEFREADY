import { motion } from 'framer-motion';
import { Award, Sparkles, ShieldCheck, Users, Layers } from 'lucide-react';

const HIGHLIGHTS = [
  { label: 'Round 2 Qualified', icon: Award },
  { label: 'AI-Powered Innovation', icon: Sparkles },
  { label: 'Proof Lock Development', icon: ShieldCheck },
  { label: 'Collaborative Engineering', icon: Users },
  { label: 'Building BriefReady', icon: Layers },
];

export function TeamHighlights() {
  return (
    <div
      className="team-highlights"
      aria-label="Team highlights"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: '12px',
        marginTop: '36px',
      }}
    >
      {HIGHLIGHTS.map((item, idx) => {
        const Icon = item.icon;
        return (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            whileHover={{ y: -2, borderColor: 'var(--accent-primary-border)' }}
            transition={{ duration: 0.28, delay: idx * 0.06 }}
            className="glass-panel"
            style={{
              padding: '10px 16px',
              borderRadius: 'var(--radius-pill)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.84rem',
              fontWeight: 500,
              color: 'var(--text-main)',
            }}
          >
            <Icon size={15} style={{ color: 'var(--accent-lavender)' }} aria-hidden="true" />
            <span>{item.label}</span>
          </motion.div>
        );
      })}
    </div>
  );
}
