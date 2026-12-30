import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ShieldCheck, Play, Pause, RotateCcw, Quote, Lock } from 'lucide-react';
import { StatusBadge } from './StatusBadge';

const DEMO_STEPS = [
  {
    id: 0,
    label: '1. Input',
    caption: 'Raw client message enters the workspace.',
  },
  {
    id: 1,
    label: '2. Quote',
    caption: 'Candidate evidence quotes are located verbatim in the source.',
  },
  {
    id: 2,
    label: '3. Verify',
    caption: 'FastAPI verifies exact substring presence before any status is granted.',
  },
  {
    id: 3,
    label: '4. Output',
    caption: 'Only backend-verified quotes resolve to Confirmed; vague claims stay Unclear.',
  },
];

export function ProofLockDemo() {
  const prefersReducedMotion = useReducedMotion();
  const [step, setStep] = useState(prefersReducedMotion ? 3 : 0);
  const [isPlaying, setIsPlaying] = useState(!prefersReducedMotion);

  useEffect(() => {
    if (!isPlaying || prefersReducedMotion) return undefined;
    const timer = setInterval(() => {
      setStep((prev) => (prev + 1) % DEMO_STEPS.length);
    }, 2400);
    return () => clearInterval(timer);
  }, [isPlaying, prefersReducedMotion]);

  const showQuoteHighlight = step >= 1;
  const showVerifying = step === 2;
  const showResolved = step >= 3;

  return (
    <div style={{ position: 'relative' }}>
      {/* Subtle Ambient Light Behind Proof Lock Visual */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '-10% -6%',
          background:
            'radial-gradient(circle at 30% 25%, rgba(139, 124, 255, 0.22), transparent 55%), radial-gradient(circle at 75% 75%, rgba(108, 156, 255, 0.16), transparent 55%)',
          filter: 'blur(44px)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      <div
        className="glass-panel"
        style={{
          position: 'relative',
          zIndex: 1,
          padding: '20px',
          boxShadow: 'var(--shadow-lg), var(--shadow-glow)',
        }}
      >
        {/* Top Bar: Title + Playback Controls */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--border-color)',
            marginBottom: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '7px',
                background: 'var(--accent-primary-soft)',
                border: '1px solid var(--accent-primary-border)',
                color: 'var(--accent-lavender)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Lock size={13} aria-hidden="true" />
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.04em' }}>
              PROOF LOCK ENGINE
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause Proof Lock animation' : 'Play Proof Lock animation'}
              style={{ padding: '5px 9px' }}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              <span style={{ fontSize: '0.75rem' }}>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setStep(0);
                setIsPlaying(true);
              }}
              aria-label="Replay Proof Lock sequence"
              style={{ padding: '5px 8px' }}
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        {/* Step Indicator Pills */}
        <div
          role="tablist"
          aria-label="Proof Lock sequence steps"
          className="demo-tabs"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '6px',
            marginBottom: '16px',
          }}
        >
          {DEMO_STEPS.map((item) => {
            const active = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setIsPlaying(false);
                  setStep(item.id);
                }}
                style={{
                  padding: '6px 8px',
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${active ? 'var(--accent-primary-border)' : 'var(--border-color)'}`,
                  background: active ? 'var(--accent-primary-soft)' : 'rgba(255,255,255,0.02)',
                  color: active ? 'var(--text-main)' : 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.68rem',
                  fontWeight: active ? 600 : 500,
                  textAlign: 'center',
                  transition: 'all var(--transition-fast)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Client Message Box */}
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(9, 10, 18, 0.72)',
            border: '1px solid var(--border-color)',
            marginBottom: '14px',
          }}
        >
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
            CLIENT MESSAGE
          </div>
          <p style={{ fontSize: '0.88rem', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
            &ldquo;We need a website for PulseLab{' '}
            <span
              style={{
                transition: 'all 260ms ease',
                background: showQuoteHighlight ? 'rgba(251, 191, 36, 0.16)' : 'transparent',
                color: showQuoteHighlight ? 'var(--text-main)' : 'inherit',
                borderBottom: showQuoteHighlight ? '1.5px solid var(--status-unclear)' : 'none',
                borderRadius: '3px',
                padding: showQuoteHighlight ? '1px 3px' : 0,
              }}
            >
              before next month&apos;s launch event
            </span>
            . Members should{' '}
            <span
              style={{
                transition: 'all 260ms ease',
                background: showQuoteHighlight ? 'rgba(74, 222, 128, 0.16)' : 'transparent',
                color: showQuoteHighlight ? 'var(--text-main)' : 'inherit',
                borderBottom: showQuoteHighlight ? '1.5px solid var(--status-confirmed)' : 'none',
                borderRadius: '3px',
                padding: showQuoteHighlight ? '1px 3px' : 0,
              }}
            >
              book classes online and pay with Stripe
            </span>
            .&rdquo;
          </p>
        </div>

        {/* Verification & Output Cards */}
        <div style={{ display: 'grid', gap: '10px' }}>
          {/* Requirement 1: Verifiable */}
          <motion.div
            layout
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              border: `1px solid ${showResolved ? 'var(--status-confirmed-border)' : 'var(--border-color)'}`,
              transition: 'border-color 260ms ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Stripe class booking</span>
              <AnimatePresence mode="wait">
                {showResolved ? (
                  <StatusBadge key="confirmed" status="confirmed" quoteVerified={true} size="sm" />
                ) : showVerifying ? (
                  <motion.span
                    key="verifying"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.75rem',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--accent-lavender)',
                    }}
                  >
                    <ShieldCheck size={14} aria-hidden="true" />
                    Verifying quote...
                  </motion.span>
                ) : (
                  <motion.span
                    key="candidate"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    style={{
                      fontSize: '0.75rem',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    Candidate extracted
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            {showQuoteHighlight && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                style={{
                  marginTop: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <Quote size={12} style={{ color: 'var(--status-confirmed)', flexShrink: 0 }} aria-hidden="true" />
                <span>&ldquo;book classes online and pay with Stripe&rdquo;</span>
              </motion.div>
            )}
          </motion.div>

          {/* Requirement 2: Ambiguous (Never becomes Confirmed) */}
          <motion.div
            layout
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              border: `1px solid ${showResolved ? 'var(--status-unclear-border)' : 'var(--border-color)'}`,
              transition: 'border-color 260ms ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Exact launch deadline</span>
              <AnimatePresence mode="wait">
                {showResolved ? (
                  <StatusBadge key="unclear" status="unclear" quoteVerified={false} size="sm" />
                ) : (
                  <motion.span
                    key="pending"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    style={{
                      fontSize: '0.75rem',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {showVerifying ? 'Checking specificity...' : 'Candidate extracted'}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            {showQuoteHighlight && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                style={{
                  marginTop: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <Quote size={12} style={{ color: 'var(--status-unclear)', flexShrink: 0 }} aria-hidden="true" />
                <span>&ldquo;before next month&apos;s launch event&rdquo; — date unconfirmed</span>
              </motion.div>
            )}
          </motion.div>
        </div>

        {/* Live Step Caption */}
        <div
          style={{
            marginTop: '14px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-color)',
            fontSize: '0.8rem',
            color: 'var(--text-secondary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>{DEMO_STEPS[step].caption}</span>
        </div>
      </div>
    </div>
  );
}
