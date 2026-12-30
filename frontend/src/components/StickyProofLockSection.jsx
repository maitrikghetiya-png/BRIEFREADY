import { useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion';
import { Lock, Quote, ShieldCheck, AlertTriangle } from 'lucide-react';
import { StatusBadge } from './StatusBadge';

const STAGES = [
  {
    id: 0,
    eyebrow: 'STAGE 01',
    title: 'Client message enters',
    description:
      'Raw emails, Slack threads, or discovery notes are captured verbatim as the single source of truth.',
  },
  {
    id: 1,
    eyebrow: 'STAGE 02',
    title: 'Evidence quote highlights',
    description:
      'AI proposes candidate requirements and points to the exact words inside the client message.',
  },
  {
    id: 2,
    eyebrow: 'STAGE 03',
    title: 'Backend Proof Lock activates',
    description:
      'FastAPI independently checks every candidate quote against the original text—AI cannot bypass verification.',
  },
  {
    id: 3,
    eyebrow: 'STAGE 04',
    title: 'Confirmed resolves only with proof',
    description:
      'Verified quotes earn Confirmed. Vague or unspecific claims stay Unclear so nothing slips through unchecked.',
  },
];

export function StickyProofLockSection() {
  const containerRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const [activeStage, setActiveStage] = useState(prefersReducedMotion ? 3 : 0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start center', 'end center'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (prefersReducedMotion) return;
    const nextStage = Math.min(3, Math.max(0, Math.floor(latest * 4)));
    if (nextStage !== activeStage) {
      setActiveStage(nextStage);
    }
  });

  const showHighlight = activeStage >= 1;
  const isVerifying = activeStage === 2;
  const isResolved = activeStage >= 3;

  return (
    <section
      id="how-it-works"
      ref={containerRef}
      className="container"
      style={{ paddingTop: '24px', paddingBottom: '104px', scrollMarginTop: '84px' }}
    >
      <div style={{ marginBottom: '40px' }}>
        <span className="eyebrow">SCROLL-DRIVEN PROOF LOCK</span>
        <h2 style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.5rem)', fontWeight: 700, marginTop: '8px' }}>
          Evidence before assumptions
        </h2>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '580px', marginTop: '8px' }}>
          Scroll through how BriefReady verifies every requirement before it enters your brief.
        </p>
      </div>

      <div
        className="split-layout"
        style={{
          display: 'grid',
          gridTemplateColumns: '0.9fr 1.1fr',
          gap: '40px',
          alignItems: 'start',
        }}
      >
        {/* Left Scrolling Narrative Steps */}
        <div style={{ display: 'grid', gap: '20px' }}>
          {STAGES.map((stage) => {
            const active = activeStage === stage.id;
            return (
              <motion.button
                key={stage.id}
                type="button"
                onClick={() => setActiveStage(stage.id)}
                animate={{
                  opacity: active ? 1 : 0.55,
                  x: active ? 4 : 0,
                }}
                transition={{ duration: 0.25 }}
                className="glass-panel"
                style={{
                  textAlign: 'left',
                  padding: '24px',
                  borderColor: active ? 'var(--accent-primary-border)' : 'var(--border-color)',
                  boxShadow: active ? 'var(--shadow-md), var(--shadow-glow)' : 'var(--shadow-xs)',
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    letterSpacing: '0.08em',
                    color: active ? 'var(--accent-lavender)' : 'var(--text-muted)',
                  }}
                >
                  {stage.eyebrow}
                </span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: '6px', marginBottom: '6px' }}>
                  {stage.title}
                </h3>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {stage.description}
                </p>
              </motion.button>
            );
          })}
        </div>

        {/* Right Sticky Live Demonstration Panel */}
        <div
          className="sticky-panel glass-panel"
          style={{
            position: 'sticky',
            top: '96px',
            padding: '26px',
            boxShadow: 'var(--shadow-lg), var(--shadow-glow)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: '14px',
              borderBottom: '1px solid var(--border-color)',
              marginBottom: '18px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-mono)', fontSize: '0.76rem', fontWeight: 600 }}>
              <Lock size={14} style={{ color: 'var(--accent-lavender)' }} aria-hidden="true" />
              PROOF LOCK SEQUENCE
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--accent-lavender)' }}>
              {STAGES[activeStage].eyebrow}
            </span>
          </div>

          {/* Client Message */}
          <div
            style={{
              padding: '16px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(9, 10, 18, 0.78)',
              border: '1px solid var(--border-color)',
              marginBottom: '16px',
            }}
          >
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
              ORIGINAL CLIENT MESSAGE
            </div>
            <p style={{ fontSize: '0.92rem', lineHeight: 1.7, color: 'var(--text-secondary)' }}>
              &ldquo;We need a modern studio site{' '}
              <span
                style={{
                  transition: 'all 280ms ease',
                  background: showHighlight ? 'rgba(251, 191, 36, 0.16)' : 'transparent',
                  color: showHighlight ? 'var(--text-main)' : 'inherit',
                  borderBottom: showHighlight ? '1.5px solid var(--status-unclear)' : 'none',
                  borderRadius: '3px',
                  padding: showHighlight ? '1px 4px' : 0,
                }}
              >
                before next month&apos;s launch event
              </span>
              . Members should{' '}
              <span
                style={{
                  transition: 'all 280ms ease',
                  background: showHighlight ? 'rgba(74, 222, 128, 0.16)' : 'transparent',
                  color: showHighlight ? 'var(--text-main)' : 'inherit',
                  borderBottom: showHighlight ? '1.5px solid var(--status-confirmed)' : 'none',
                  borderRadius: '3px',
                  padding: showHighlight ? '1px 4px' : 0,
                }}
              >
                book classes online and pay with Stripe
              </span>
              .&rdquo;
            </p>
          </div>

          {/* Requirement Resolution Cards */}
          <div style={{ display: 'grid', gap: '12px' }}>
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-secondary)',
                border: `1px solid ${isResolved ? 'var(--status-confirmed-border)' : 'var(--border-color)'}`,
                transition: 'border-color 280ms ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <strong style={{ fontSize: '0.94rem' }}>Stripe class booking</strong>
                <AnimatePresence mode="wait">
                  {isResolved ? (
                    <StatusBadge key="confirmed" status="confirmed" quoteVerified={true} size="sm" />
                  ) : isVerifying ? (
                    <motion.span
                      key="verify"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.74rem',
                        color: 'var(--accent-lavender)',
                      }}
                    >
                      <ShieldCheck size={14} aria-hidden="true" />
                      Verifying quote...
                    </motion.span>
                  ) : (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {showHighlight ? 'Quote located' : 'Pending'}
                    </span>
                  )}
                </AnimatePresence>
              </div>
              {showHighlight && (
                <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <Quote size={12} style={{ color: 'var(--status-confirmed)', flexShrink: 0 }} aria-hidden="true" />
                  <span>&ldquo;book classes online and pay with Stripe&rdquo;</span>
                </div>
              )}
            </div>

            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-secondary)',
                border: `1px solid ${isResolved ? 'var(--status-unclear-border)' : 'var(--border-color)'}`,
                transition: 'border-color 280ms ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <strong style={{ fontSize: '0.94rem' }}>Exact launch deadline</strong>
                <AnimatePresence mode="wait">
                  {isResolved ? (
                    <StatusBadge key="unclear" status="unclear" quoteVerified={false} size="sm" />
                  ) : (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {isVerifying ? 'Checking specificity...' : showHighlight ? 'Ambiguous phrase' : 'Pending'}
                    </span>
                  )}
                </AnimatePresence>
              </div>
              {showHighlight && (
                <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <AlertTriangle size={12} style={{ color: 'var(--status-unclear)', flexShrink: 0 }} aria-hidden="true" />
                  <span>&ldquo;before next month&apos;s launch event&rdquo; — exact date missing</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
