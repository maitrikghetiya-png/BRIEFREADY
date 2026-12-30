import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ShieldCheck, ShieldAlert, Info } from 'lucide-react';
import { StatusBadge } from './StatusBadge';

export function ProofLockModal({
  requirement,
  originalMessage,
  onClose,
  onUpdateStatus,
}) {
  useEffect(() => {
    if (!requirement) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [requirement, onClose]);

  return (
    <AnimatePresence>
      {requirement && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.48)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 100,
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="prooflock-title"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '580px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '26px',
              background: 'var(--bg-secondary)',
              boxShadow: 'var(--shadow-lg), var(--shadow-glow)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
              <div>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: 'var(--accent-primary)',
                    letterSpacing: '0.04em',
                  }}
                >
                  PROOF LOCK EVIDENCE DETAIL
                </span>
                <h2 id="prooflock-title" style={{ fontSize: '1.2rem', fontWeight: 800, marginTop: '4px' }}>
                  {requirement.name}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClose}
                aria-label="Close Proof Lock detail"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '14px', flexWrap: 'wrap' }}>
              <StatusBadge
                status={requirement.status}
                quoteVerified={requirement.quote_verified}
              />
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.835rem',
                  fontWeight: 600,
                  color: requirement.quote_verified ? 'var(--status-confirmed)' : 'var(--status-unclear)',
                }}
              >
                {requirement.quote_verified ? (
                  <>
                    <ShieldCheck size={16} aria-hidden="true" />
                    Backend verified quote in original message
                  </>
                ) : (
                  <>
                    <ShieldAlert size={16} aria-hidden="true" />
                    Quote not verified by backend — cannot be Confirmed
                  </>
                )}
              </span>
            </div>

            {/* Candidate Quote */}
            <div style={{ marginTop: '18px' }}>
              <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                CANDIDATE QUOTE
              </div>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.9375rem',
                }}
              >
                {requirement.quote ? `“${requirement.quote}”` : 'No quote extracted.'}
              </div>
            </div>

            {/* Original Message Snippet */}
            <div style={{ marginTop: '16px' }}>
              <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                ORIGINAL CLIENT MESSAGE
              </div>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.875rem',
                  maxHeight: '150px',
                  overflowY: 'auto',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {originalMessage}
              </div>
            </div>

            {/* Epistemic Caveat */}
            <div
              style={{
                marginTop: '16px',
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-primary-soft)',
                border: '1px solid var(--accent-primary-border)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                fontSize: '0.84rem',
              }}
            >
              <Info size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: '2px' }} />
              <span>
                <strong>Proof Lock principle:</strong> Quote matching proves the words exist in
                the original message, not that the AI&apos;s interpretation is necessarily correct.
                You can downgrade or correct this status below.
              </span>
            </div>

            {/* User Review Actions */}
            <div
              style={{
                marginTop: '20px',
                paddingTop: '16px',
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <span style={{ fontSize: '0.835rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                Downgrade or correct status:
              </span>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onUpdateStatus?.(requirement.id, 'unclear');
                    onClose?.();
                  }}
                >
                  Mark as Unclear
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onUpdateStatus?.(requirement.id, 'missing');
                    onClose?.();
                  }}
                >
                  Mark as Missing
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
