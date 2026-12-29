import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ShieldCheck,
  MessageSquarePlus,
  ListOrdered,
  FileCheck2,
  Lock,
  Sparkles,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] },
  }),
};

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Proof Lock Verification',
    description:
      'Every Confirmed requirement must have an exact supporting quote verified by the backend against the original client message. No quote, no Confirmed.',
  },
  {
    icon: ListOrdered,
    title: 'Impact-Ranked Questions',
    description:
      'Stop sending messy follow-ups. Surface the five highest-priority unanswered questions tagged by Cost, Timeline, or Scope impact.',
  },
  {
    icon: MessageSquarePlus,
    title: 'Reply-to-Resolve',
    description:
      'Paste the client’s reply in a separate workspace. Compare old and new evidence side-by-side and catch contradictions before updating the brief.',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Paste the Client Request',
    description: 'Drop in raw emails, Slack threads, or discovery notes without cleaning them up first.',
  },
  {
    num: '02',
    title: 'Verify Evidence with Proof Lock',
    description: 'AI extracts candidate items while the FastAPI backend checks every quote against the source text.',
  },
  {
    num: '03',
    title: 'Review, Ask & Export',
    description: 'Edit the structured brief, copy top client questions, resolve replies, and export with confidence.',
  },
];

export function Landing() {
  const navigate = useNavigate();

  return (
    <div className="page-shell" style={{ position: 'relative', overflow: 'hidden' }}>
      {/* Ambient Floating Background Orbs */}
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, 30, -15, 0], y: [0, -20, 15, 0], scale: [1, 1.08, 0.96, 1] }}
        transition={{ repeat: Infinity, duration: 14, ease: 'easeInOut' }}
        style={{
          position: 'absolute',
          top: '-80px',
          right: '6%',
          width: '340px',
          height: '340px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(99,91,255,0.12) 0%, rgba(99,91,255,0) 70%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, -25, 20, 0], y: [0, 25, -10, 0] }}
        transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }}
        style={{
          position: 'absolute',
          top: '180px',
          left: '-60px',
          width: '280px',
          height: '280px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(21,128,61,0.08) 0%, rgba(21,128,61,0) 70%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      {/* Hero Section */}
      <section className="container" style={{ position: 'relative', zIndex: 1, paddingTop: '28px', paddingBottom: '56px' }}>
        <div
          className="split-layout"
          style={{
            display: 'grid',
            gridTemplateColumns: '1.15fr 0.85fr',
            gap: '40px',
            alignItems: 'center',
          }}
        >
          <div>
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={0}
              whileHover={{ scale: 1.03 }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
                fontSize: '0.8125rem',
                fontWeight: 600,
                marginBottom: '18px',
              }}
            >
              <Lock size={14} aria-hidden="true" />
              <span>No quote, no Confirmed.</span>
            </motion.div>

            <motion.h1
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={1}
              style={{
                fontSize: 'clamp(2rem, 4vw, 3.1rem)',
                fontWeight: 800,
                lineHeight: 1.12,
                letterSpacing: '-0.03em',
                marginBottom: '18px',
              }}
            >
              Stop Guessing. Start Building What&apos;s Actually Requested.
            </motion.h1>

            <motion.p
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={2}
              style={{
                fontSize: '1.08rem',
                color: 'var(--text-secondary)',
                maxWidth: '580px',
                marginBottom: '28px',
              }}
            >
              BriefReady turns vague client messages into evidence-backed project briefs.
              AI extracts candidate requirements, the backend verifies every quote, and you
              make the final decision.
            </motion.p>

            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={3}
              className="hero-actions"
              style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}
            >
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className="btn btn-primary btn-lg"
                onClick={() => navigate('/workspace')}
              >
                Analyse a Client Request
                <ArrowRight size={18} aria-hidden="true" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className="btn btn-secondary btn-lg"
                onClick={() => navigate('/workspace?sample=true')}
              >
                <Sparkles size={17} aria-hidden="true" />
                Try Sample Project
              </motion.button>
            </motion.div>
          </div>

          {/* Animated Visual Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: [0, -6, 0], scale: 1 }}
            transition={{
              opacity: { duration: 0.5, delay: 0.18 },
              scale: { duration: 0.5, delay: 0.18 },
              y: { repeat: Infinity, duration: 5, ease: 'easeInOut', delay: 0.7 },
            }}
            className="card"
            style={{
              padding: '22px',
              boxShadow: 'var(--shadow-lg)',
              borderColor: 'var(--border-color)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {/* Subtle Proof Lock scan shimmer */}
            <motion.div
              aria-hidden="true"
              animate={{ x: ['-100%', '220%'] }}
              transition={{ repeat: Infinity, duration: 3.5, ease: 'easeInOut', repeatDelay: 1.5 }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '40%',
                height: '2px',
                background: 'linear-gradient(90deg, transparent, var(--accent-primary), transparent)',
              }}
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: '14px',
                borderBottom: '1px solid var(--border-color)',
                marginBottom: '14px',
              }}
            >
              <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                PROOF LOCK PREVIEW
              </span>
              <motion.span
                animate={{ opacity: [0.8, 1, 0.8] }}
                transition={{ repeat: Infinity, duration: 2.2 }}
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--status-confirmed)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <ShieldCheck size={14} aria-hidden="true" />
                Backend Verified
              </motion.span>
            </div>

            <div style={{ display: 'grid', gap: '12px' }}>
              <motion.div
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 }}
                whileHover={{ x: 4, borderColor: 'var(--status-confirmed-border)' }}
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '0.9rem' }}>Stripe class booking</strong>
                  <StatusBadge status="confirmed" quoteVerified={true} size="sm" />
                </div>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                  &ldquo;book classes online and pay with Stripe&rdquo;
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.42 }}
                whileHover={{ x: 4, borderColor: 'var(--status-unclear-border)' }}
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '0.9rem' }}>Launch deadline</strong>
                  <StatusBadge status="unclear" quoteVerified={false} size="sm" />
                </div>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={13} style={{ color: 'var(--status-unclear)' }} aria-hidden="true" />
                  &ldquo;before next month&apos;s launch event&rdquo; — exact date missing
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.54 }}
                whileHover={{ x: 4, borderColor: 'var(--status-missing-border)' }}
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '0.9rem' }}>Hosting &amp; maintenance</strong>
                  <StatusBadge status="missing" quoteVerified={false} size="sm" />
                </div>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <XCircle size={13} style={{ color: 'var(--status-missing)' }} aria-hidden="true" />
                  No owner or budget specified
                </p>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Problem & Solution */}
      <section className="container" style={{ position: 'relative', zIndex: 1, paddingBottom: '56px' }}>
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="card grid-2"
          style={{
            padding: '28px',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '24px',
          }}
        >
          <div>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--status-missing)', letterSpacing: '0.04em' }}>
              THE PROBLEM
            </span>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '6px', marginBottom: '8px' }}>
              Vague client messages hide scope traps
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9375rem' }}>
              Freelancers and small agencies often assume what &ldquo;modern website&rdquo; or
              &ldquo;quickly&rdquo; means—leading to unpaid revisions, missed deadlines, and
              contradictions mid-build.
            </p>
          </div>
          <div>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--status-confirmed)', letterSpacing: '0.04em' }}>
              THE SOLUTION
            </span>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '6px', marginBottom: '8px' }}>
              Evidence-locked briefs before you commit
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9375rem' }}>
              BriefReady separates verified client facts from assumptions. Anything without a
              backend-verified quote is flagged Unclear or Missing so you ask the right questions early.
            </p>
          </div>
        </motion.div>
      </section>

      {/* Core Features */}
      <section className="container" style={{ position: 'relative', zIndex: 1, paddingBottom: '56px' }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          style={{ marginBottom: '24px' }}
        >
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
            Built for clarity, not AI guesswork
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginTop: '6px' }}>
            Every screen keeps the original client message and human review in control.
          </p>
        </motion.div>

        <div
          className="grid-3"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}
        >
          {FEATURES.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                whileHover={{ y: -5, boxShadow: 'var(--shadow-lg)' }}
                transition={{ duration: 0.32, delay: idx * 0.08 }}
                className="card"
                style={{ padding: '24px' }}
              >
                <motion.div
                  whileHover={{ rotate: [0, -8, 8, 0], scale: 1.08 }}
                  transition={{ duration: 0.35 }}
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    background: 'var(--accent-primary-soft)',
                    color: 'var(--accent-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '14px',
                  }}
                >
                  <Icon size={21} aria-hidden="true" />
                </motion.div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '8px' }}>
                  {feature.title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9125rem' }}>
                  {feature.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Three-step Workflow */}
      <section className="container" style={{ position: 'relative', zIndex: 1, paddingBottom: '56px' }}>
        <div className="card" style={{ padding: '32px' }}>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, marginBottom: '22px' }}>
            How BriefReady works in 3 steps
          </h2>
          <div
            className="grid-3"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}
          >
            {STEPS.map((step, idx) => (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                whileHover={{ y: -3, borderColor: 'var(--accent-primary-border)' }}
                transition={{ duration: 0.3, delay: idx * 0.1 }}
                style={{
                  padding: '18px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <span
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    color: 'var(--accent-primary)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  STEP {step.num}
                </span>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginTop: '6px', marginBottom: '6px' }}>
                  {step.title}
                </h3>
                <p style={{ fontSize: '0.8875rem', color: 'var(--text-secondary)' }}>
                  {step.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy Notice & Footer */}
      <footer className="container" style={{ position: 'relative', zIndex: 1, borderTop: '1px solid var(--border-color)', paddingTop: '28px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            fontSize: '0.85rem',
            color: 'var(--text-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileCheck2 size={16} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
            <span>
              <strong>BriefReady</strong> — Team Power Rangers. Client messages are sent to the
              configured AI provider via FastAPI for candidate extraction.
            </span>
          </div>
          <span>No quote, no Confirmed.</span>
        </div>
      </footer>
    </div>
  );
}
