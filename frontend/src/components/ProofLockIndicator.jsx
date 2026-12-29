import { ShieldCheck, ShieldAlert, ShieldOff, Info } from 'lucide-react';
import { motion } from 'framer-motion';

/**
 * Displays the backend Proof Lock verification state for a requirement or analysis.
 */
export function ProofLockIndicator({
  verified,
  status,
  compact = false,
  onClick,
}) {
  const isLockedVerified = verified === true && status === 'confirmed';
  const isFailed = verified === false && Boolean(status);

  let Icon = ShieldAlert;
  let label = 'Awaiting evidence';
  let color = 'var(--status-unclear)';
  let bg = 'var(--status-unclear-bg)';
  let border = 'var(--status-unclear-border)';

  if (isLockedVerified) {
    Icon = ShieldCheck;
    label = 'Proof Lock Verified';
    color = 'var(--status-confirmed)';
    bg = 'var(--status-confirmed-bg)';
    border = 'var(--status-confirmed-border)';
  } else if (status === 'missing') {
    Icon = ShieldOff;
    label = 'No client quote';
    color = 'var(--status-missing)';
    bg = 'var(--status-missing-bg)';
    border = 'var(--status-missing-border)';
  } else if (isFailed) {
    Icon = ShieldAlert;
    label = 'Quote unverified';
    color = 'var(--status-unclear)';
    bg = 'var(--status-unclear-bg)';
    border = 'var(--status-unclear-border)';
  }

  const Tag = onClick ? motion.button : motion.div;

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      whileHover={onClick ? { scale: 1.02 } : undefined}
      whileTap={onClick ? { scale: 0.98 } : undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: compact ? '3px 8px' : '5px 11px',
        borderRadius: 'var(--radius-sm)',
        fontSize: compact ? '0.75rem' : '0.8125rem',
        fontWeight: 600,
        color,
        backgroundColor: bg,
        border: `1px solid ${border}`,
        cursor: onClick ? 'pointer' : 'default',
      }}
      title="No quote, no Confirmed. Verified by backend Proof Lock."
    >
      <Icon size={compact ? 13 : 15} strokeWidth={2.2} aria-hidden="true" />
      <span>{label}</span>
      {!compact && onClick && (
        <Info size={13} style={{ opacity: 0.75 }} aria-hidden="true" />
      )}
    </Tag>
  );
}
