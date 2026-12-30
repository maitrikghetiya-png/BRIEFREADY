import { motion } from 'framer-motion';
import { Quote, HelpCircle, ShieldCheck, Search } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { ProofLockIndicator } from './ProofLockIndicator';

export function RequirementCard({
  requirement,
  isHighlighted,
  onHighlightQuote,
  onInspectProofLock,
  index = 0,
}) {
  const {
    name,
    status,
    quote,
    quote_verified: quoteVerified,
    question,
    impact = [],
    source,
    user_reviewed: userReviewed,
  } = requirement;

  const isUserCreated = source === 'added_by_you';

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, y: -8 }}
      whileHover={{ y: -2, boxShadow: 'var(--shadow-md)' }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.045, 0.25), ease: [0.22, 1, 0.36, 1] }}
      className="glass-panel"
      style={{
        padding: '20px 22px',
        borderColor: isHighlighted ? 'var(--accent-primary-border)' : 'var(--border-color)',
        boxShadow: isHighlighted ? '0 0 0 2px rgba(139, 124, 255, 0.25), var(--shadow-md)' : 'var(--shadow-sm)',
      }}
    >
      {/* Top Row: Name + Status */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, lineHeight: 1.35 }}>{name}</h3>
          {userReviewed && (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Reviewed by you
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <StatusBadge
            status={isUserCreated ? 'added_by_you' : status}
            quoteVerified={quoteVerified}
          />
          {!isUserCreated && (
            <ProofLockIndicator
              verified={quoteVerified}
              status={status}
              compact
              onClick={() => onInspectProofLock?.(requirement)}
            />
          )}
        </div>
      </div>

      {/* Impact Tags */}
      {Array.isArray(impact) && impact.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
          {impact.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: '0.72rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                padding: '2px 8px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Evidence Quote */}
      {quote ? (
        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onClick={() => onHighlightQuote?.(requirement)}
          style={{
            marginTop: '12px',
            width: '100%',
            textAlign: 'left',
            padding: '11px 13px',
            borderRadius: 'var(--radius-sm)',
            background: isHighlighted ? 'var(--accent-primary-soft)' : 'rgba(9, 10, 18, 0.65)',
            border: `1px solid ${isHighlighted ? 'var(--accent-primary-border)' : 'var(--border-color)'}`,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '10px',
            color: 'var(--text-main)',
          }}
          title="Click to highlight this quote in the original message"
        >
          <span style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.875rem' }}>
            <Quote
              size={14}
              style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: '3px' }}
              aria-hidden="true"
            />
            <span>&ldquo;{quote}&rdquo;</span>
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.75rem',
              fontWeight: 600,
              color: 'var(--accent-primary)',
              flexShrink: 0,
            }}
          >
            <Search size={12} aria-hidden="true" />
            Locate
          </span>
        </motion.button>
      ) : (
          <div
            style={{
              marginTop: '12px',
              padding: '10px 13px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(9, 10, 18, 0.5)',
              border: '1px dashed var(--border-strong)',
              fontSize: '0.835rem',
              color: 'var(--text-secondary)',
            }}
          >
          No supporting quote found in client message.
        </div>
      )}

      {/* Clarification Question */}
      {question && (
        <div
          style={{
            marginTop: '10px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '7px',
            fontSize: '0.865rem',
            color: 'var(--text-secondary)',
          }}
        >
          <HelpCircle
            size={15}
            style={{ color: 'var(--status-unclear)', flexShrink: 0, marginTop: '2px' }}
            aria-hidden="true"
          />
          <span>
            <strong style={{ color: 'var(--text-main)' }}>Clarify:</strong> {question}
          </span>
        </div>
      )}

      {/* Review Action */}
      {!isUserCreated && (
        <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.97 }}
            className="btn btn-ghost btn-sm"
            onClick={() => onInspectProofLock?.(requirement)}
          >
            <ShieldCheck size={14} aria-hidden="true" />
            Inspect Proof Lock
          </motion.button>
        </div>
      )}
    </motion.article>
  );
}
