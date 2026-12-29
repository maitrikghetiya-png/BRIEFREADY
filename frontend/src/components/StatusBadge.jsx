import { CheckCircle2, AlertTriangle, XCircle, UserCheck } from 'lucide-react';
import { motion } from 'framer-motion';

const STATUS_CONFIG = {
  confirmed: {
    label: 'Confirmed',
    icon: CheckCircle2,
    color: 'var(--status-confirmed)',
    bg: 'var(--status-confirmed-bg)',
    border: 'var(--status-confirmed-border)',
  },
  unclear: {
    label: 'Unclear',
    icon: AlertTriangle,
    color: 'var(--status-unclear)',
    bg: 'var(--status-unclear-bg)',
    border: 'var(--status-unclear-border)',
  },
  missing: {
    label: 'Missing',
    icon: XCircle,
    color: 'var(--status-missing)',
    bg: 'var(--status-missing-bg)',
    border: 'var(--status-missing-border)',
  },
  added_by_you: {
    label: 'Added by you',
    icon: UserCheck,
    color: 'var(--status-user)',
    bg: 'var(--status-user-bg)',
    border: 'var(--status-user-border)',
  },
};

/**
 * Displays an authoritative requirement status badge with icon + text label.
 * Enforces Proof Lock: if status is "confirmed" but quoteVerified is false,
 * it never displays Confirmed and instead renders Unclear.
 */
export function StatusBadge({ status = 'unclear', quoteVerified = true, size = 'md' }) {
  const effectiveStatus =
    status === 'confirmed' && quoteVerified === false ? 'unclear' : status;
  const config = STATUS_CONFIG[effectiveStatus] || STATUS_CONFIG.unclear;
  const Icon = config.icon;
  const isSmall = size === 'sm';

  return (
    <motion.span
      key={effectiveStatus}
      initial={{ scale: 0.86, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={{ scale: 1.04 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: isSmall ? '5px' : '6px',
        padding: isSmall ? '3px 9px' : '4px 11px',
        borderRadius: 'var(--radius-pill)',
        fontSize: isSmall ? '0.75rem' : '0.8125rem',
        fontWeight: 600,
        color: config.color,
        backgroundColor: config.bg,
        border: `1px solid ${config.border}`,
        lineHeight: 1.3,
        whiteSpace: 'nowrap',
      }}
      aria-label={`Status: ${config.label}`}
    >
      <Icon size={isSmall ? 13 : 15} strokeWidth={2.2} aria-hidden="true" />
      <span>{config.label}</span>
    </motion.span>
  );
}
