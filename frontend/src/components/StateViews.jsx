import { motion } from 'framer-motion';
import { AlertCircle, Inbox, ShieldCheck, RefreshCw } from 'lucide-react';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'Start by analysing a client message in the workspace.',
  action,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="card"
      style={{
        padding: '48px 24px',
        textAlign: 'center',
        maxWidth: '520px',
        margin: '32px auto',
      }}
    >
      <motion.div
        animate={{ y: [0, -5, 0] }}
        transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
        style={{
          width: '54px',
          height: '54px',
          borderRadius: '14px',
          background: 'var(--accent-primary-soft)',
          color: 'var(--accent-primary)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '16px',
        }}
      >
        <Icon size={25} aria-hidden="true" />
      </motion.div>
      <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '8px' }}>
        {title}
      </h2>
      <p
        style={{
          color: 'var(--text-secondary)',
          fontSize: '0.9375rem',
          marginBottom: action ? '20px' : '0',
        }}
      >
        {description}
      </p>
      {action}
    </motion.div>
  );
}

export function LoadingState({
  title = 'Analysing client message...',
  subtitle = 'Extracting candidate requirements and running backend Proof Lock verification.',
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="card"
      role="status"
      aria-live="polite"
      style={{ padding: '28px 24px', overflow: 'hidden', position: 'relative' }}
    >
      {/* Animated top scanner bar */}
      <motion.div
        animate={{ x: ['-100%', '200%'] }}
        transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '45%',
          height: '3px',
          background: 'linear-gradient(90deg, transparent, var(--accent-primary), transparent)',
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '20px' }}>
        <motion.div
          animate={{ scale: [1, 1.12, 1], rotate: [0, 6, -6, 0] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '11px',
            background: 'var(--accent-primary-soft)',
            color: 'var(--accent-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ShieldCheck size={21} aria-hidden="true" />
        </motion.div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem' }}>{title}</div>
          <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            {subtitle}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gap: '12px' }}>
        <div className="skeleton-line" style={{ width: '78%' }} />
        <div className="skeleton-line" style={{ width: '94%' }} />
        <div className="skeleton-line" style={{ width: '62%' }} />
      </div>
    </motion.div>
  );
}

export function ErrorState({
  title = 'Could not reach the analysis service',
  message,
  onRetry,
  action,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: [0, -5, 5, -3, 3, 0] }}
      transition={{ duration: 0.42 }}
      role="alert"
      className="card"
      style={{
        padding: '24px',
        borderColor: 'var(--status-missing-border)',
        backgroundColor: 'var(--status-missing-bg)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
        <motion.div
          animate={{ scale: [1, 1.12, 1] }}
          transition={{ repeat: Infinity, duration: 2.2 }}
        >
          <AlertCircle
            size={20}
            style={{ color: 'var(--status-missing)', flexShrink: 0, marginTop: '2px' }}
            aria-hidden="true"
          />
        </motion.div>
        <div style={{ flex: 1 }}>
          <h3
            style={{
              fontSize: '0.98rem',
              fontWeight: 700,
              color: 'var(--status-missing)',
              marginBottom: '4px',
            }}
          >
            {title}
          </h3>
          <p style={{ fontSize: '0.875rem', color: 'rgba(248, 113, 113, 0.9)', marginBottom: onRetry || action ? '14px' : 0 }}>
            {message || 'Please check that the FastAPI backend is running and try again.'}
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {onRetry && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="btn btn-secondary btn-sm"
                onClick={onRetry}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Try again
              </motion.button>
            )}
            {action}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
