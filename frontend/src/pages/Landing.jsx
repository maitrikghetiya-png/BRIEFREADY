import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  MessageSquarePlus,
  ListOrdered,
  FileCheck2,
  Lock,
  Sparkles,
  Move,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { SpotlightCard } from '../components/SpotlightCard';

const MOODBOARD_CARDS = [
  {
    id: 'm1',
    title: 'Stripe class booking',
    tag: 'PROOF LOCK · VERIFIED',
    status: 'confirmed',
    verified: true,
    quote: '“book classes online and pay with Stripe”',
    style: { top: '14%', left: '8%', width: '235px' },
    glow: 'rgba(74, 222, 128, 0.16)',
  },
  {
    id: 'm2',
    title: 'Launch deadline',
    tag: 'FLAGGED · TIMELINE',
    status: 'unclear',
    verified: false,
    quote: '“before next month’s launch event”',
    style: { top: '10%', left: '38%', width: '220px' },
    glow: 'rgba(251, 191, 36, 0.16)',
  },
  {
    id: 'm3',
    title: 'Hosting & maintenance',
    tag: 'MISSING · SCOPE',
    status: 'missing',
    verified: false,
    quote: 'No owner or budget specified',
    style: { top: '16%', right: '8%', width: '230px' },
    glow: 'rgba(248, 113, 113, 0.16)',
  },
  {
    id: 'm4',
    title: 'Mobile responsiveness',
    tag: 'PROOF LOCK · VERIFIED',
    status: 'confirmed',
    verified: true,
    quote: '“most of our clients book from their phones”',
    style: { top: '42%', left: '22%', width: '240px' },
    glow: 'rgba(74, 222, 128, 0.14)',
  },
  {
    id: 'm5',
    title: 'Mindbody vs Stripe',
    tag: 'REPLY-TO-RESOLVE · CONTRADICTION',
    status: 'unclear',
    verified: false,
    quote: '“embed Mindbody instead of custom Stripe”',
    style: { top: '40%', right: '18%', width: '245px' },
    glow: 'rgba(165, 180, 252, 0.16)',
  },
];

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Proof Lock Verification',
    tags: ['Quote Match', 'Backend Truth'],
    glow: 'rgba(74, 222, 128, 0.15)',
    description:
      'Every Confirmed requirement must have an exact supporting quote verified by the backend against the original client message.',
  },
  {
    icon: ListOrdered,
    title: 'Impact-Ranked Questions',
    tags: ['Cost', 'Timeline', 'Scope'],
    glow: 'rgba(251, 191, 36, 0.15)',
    description:
      'Surface the five highest-priority unanswered questions automatically ranked by Cost, Timeline, and Scope impact.',
  },
  {
    icon: MessageSquarePlus,
    title: 'Reply-to-Resolve',
    tags: ['Old vs New', 'Contradictions'],
    glow: 'rgba(165, 180, 252, 0.15)',
    description:
      'Paste the client’s follow-up reply, compare old and new evidence side-by-side, and review contradictions before applying.',
  },
];

const FAQS = [
  {
    q: 'Why does BriefReady enforce "No quote, no Confirmed"?',
    a: 'AI models often infer requirements that a client never actually stated. Proof Lock guarantees that only requirements backed by an exact backend-verified quote can be marked Confirmed.',
  },
  {
    q: 'Does the frontend ever decide if a requirement is Confirmed?',
    a: 'Never. The AI extracts candidate items, Pratyush’s FastAPI backend verifies quotes against the original message, and the frontend strictly renders the authoritative backend status.',
  },
  {
    q: 'What happens when I edit the project brief myself?',
    a: 'Your edits never overwrite the original client message. Any requirement or brief field you add or update is transparently badged as "Added by you".',
  },
  {
    q: 'How does Reply-to-Resolve handle client contradictions?',
    a: 'When a client’s follow-up reply conflicts with their initial message (for example switching from Stripe to Mindbody), BriefReady flags the contradiction and requires your explicit review before updating.',
  },
];

export function Landing() {
  const navigate = useNavigate();

  return (
    <div style={{ background: '#000000', color: '#fafafa' }}>
      {/* 1. Interactive Draggable Moodboard Hero */}
      <section
        style={{
          position: 'relative',
          minHeight: 'calc(100vh - var(--navbar-height))',
          display: 'flex',
          alignItems: 'flex-end',
          overflow: 'hidden',
        }}
      >
        {/* Draggable Canvas Layer */}
        <motion.div
          drag
          dragConstraints={{ left: -140, right: 140, top: -90, bottom: 90 }}
          dragElastic={0.12}
          whileTap={{ cursor: 'grabbing' }}
          style={{
            position: 'absolute',
            inset: 0,
            cursor: 'grab',
            userSelect: 'none',
            zIndex: 1,
          }}
          aria-label="Interactive draggable Proof Lock cards"
        >
          {MOODBOARD_CARDS.map((card, idx) => (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 + idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ scale: 1.04, y: -4 }}
              className="desktop-only"
              style={{
                position: 'absolute',
                ...card.style,
                padding: '14px',
                borderRadius: '14px',
                background: 'rgba(20, 20, 20, 0.92)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                boxShadow: '0 16px 44px rgba(0, 0, 0, 0.65)',
                overflow: 'hidden',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: '-20%',
                  background: `radial-gradient(circle at 30% 20%, ${card.glow}, transparent 68%)`,
                  filter: 'blur(28px)',
                  pointerEvents: 'none',
                }}
              />
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <StatusBadge status={card.status} quoteVerified={card.verified} size="sm" />
                </div>
                <p style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.78)', lineHeight: 1.45 }}>
                  {card.quote}
                </p>
                <div
                  style={{
                    marginTop: '10px',
                    paddingTop: '8px',
                    borderTop: '1px solid rgba(255,255,255,0.08)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.68rem',
                    color: 'rgba(255,255,255,0.55)',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{card.title}</span>
                  <span>{card.tag}</span>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Bottom Scrim & Masked Blur */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: '40% 0 0 0',
            background: 'linear-gradient(to top, #000000 18%, rgba(0,0,0,0.82) 58%, transparent 100%)',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            maskImage: 'linear-gradient(to top, black 48%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to top, black 48%, transparent 100%)',
            pointerEvents: 'none',
            zIndex: 2,
          }}
        />

        {/* Pryzm-style 2-Column Bottom Hero Lockup */}
        <div
          className="container"
          style={{
            position: 'relative',
            zIndex: 3,
            paddingBottom: '56px',
            paddingTop: '80px',
            pointerEvents: 'none',
          }}
        >
          <div
            className="split-layout"
            style={{
              display: 'grid',
              gridTemplateColumns: '1.25fr 0.75fr',
              gap: '32px',
              alignItems: 'end',
            }}
          >
            <div style={{ pointerEvents: 'auto' }}>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '5px 12px',
                  borderRadius: 'var(--radius-pill)',
                  background: 'rgba(20, 20, 20, 0.75)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  backdropFilter: 'blur(8px)',
                  fontSize: '0.78rem',
                  fontFamily: 'var(--font-mono)',
                  color: 'rgba(255, 255, 255, 0.85)',
                  marginBottom: '16px',
                }}
              >
                <Lock size={12} aria-hidden="true" />
                <span>No quote, no Confirmed ·</span>
                <span className="desktop-only" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'rgba(255,255,255,0.55)' }}>
                  <Move size={11} aria-hidden="true" /> Drag canvas
                </span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  fontSize: 'clamp(2.2rem, 4.4vw, 3.35rem)',
                  fontWeight: 600,
                  lineHeight: 1.06,
                  letterSpacing: '-0.025em',
                  maxWidth: '680px',
                }}
              >
                Stop Guessing. Start Building What&apos;s Actually Requested.
              </motion.h1>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
              style={{ pointerEvents: 'auto', maxWidth: '340px', justifySelf: 'end' }}
            >
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.96rem', marginBottom: '18px' }}>
                AI extracts candidate requirements. FastAPI verifies every quote. You make the final decision.
              </p>
              <div className="hero-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <motion.button
                  type="button"
                  whileHover={{ y: -1, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="btn btn-primary"
                  onClick={() => navigate('/workspace')}
                >
                  Open Workspace
                  <ArrowRight size={16} aria-hidden="true" />
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ y: -1, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="btn btn-secondary"
                  onClick={() => navigate('/workspace?sample=true')}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  Try Sample
                </motion.button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. macOS Studio Showcase Frame */}
      <section className="container" style={{ paddingTop: '48px', paddingBottom: '88px' }}>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="card"
          style={{ overflow: 'hidden', borderRadius: '18px' }}
        >
          {/* Window Chrome */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              borderBottom: '1px solid var(--border-color)',
              background: '#111111',
            }}
          >
            <div style={{ display: 'flex', gap: '7px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(255,255,255,0.16)' }} />
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(255,255,255,0.16)' }} />
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(255,255,255,0.16)' }} />
            </div>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              briefready.app/analysis — proof-lock-engine
            </span>
            <span style={{ width: '36px' }} />
          </div>

          {/* Animated Preview Split Inside Frame */}
          <div
            className="grid-2"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '24px',
              padding: '28px',
              background: '#0b0b0b',
            }}
          >
            <div
              style={{
                padding: '18px',
                borderRadius: '12px',
                background: '#141414',
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                ORIGINAL CLIENT MESSAGE
              </div>
              <p style={{ fontSize: '0.9rem', color: 'rgba(255,255,255,0.82)', lineHeight: 1.7 }}>
                &ldquo;We need a modern website for PulseLab before next month&apos;s launch event.
                Members should{' '}
                <mark className="quote-highlight-mark quote-highlight-mark--confirmed">
                  book classes online and pay with Stripe
                </mark>
                . Not sure yet about hosting.&rdquo;
              </p>
            </div>

            <div style={{ display: 'grid', gap: '10px' }}>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#141414',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Stripe class booking</span>
                <StatusBadge status="confirmed" quoteVerified={true} size="sm" />
              </div>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#141414',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Exact launch date</span>
                <StatusBadge status="unclear" quoteVerified={false} size="sm" />
              </div>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#141414',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Hosting &amp; maintenance</span>
                <StatusBadge status="missing" quoteVerified={false} size="sm" />
              </div>
            </div>
          </div>
        </motion.div>
        <div style={{ textAlign: 'center', marginTop: '14px' }}>
          <Link
            to="/workspace?sample=true"
            style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            Try the Workspace with sample data <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 3. Pryzm-Style Flow Node Graph Section */}
      <section className="container" style={{ paddingBottom: '96px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '28px',
          }}
        >
          <div>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
              FLOW
            </span>
            <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.3rem)', fontWeight: 600, marginTop: '6px' }}>
              Deterministic verification, step by step
            </h2>
          </div>
          <Link to="/analysis" className="btn btn-secondary btn-sm">
            Open Analysis <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="card flow-dot-bg"
          style={{
            padding: '32px',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            className="grid-2"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '32px',
              alignItems: 'center',
              position: 'relative',
            }}
          >
            {/* Left Stacked Nodes */}
            <div style={{ display: 'grid', gap: '14px', position: 'relative', zIndex: 2 }}>
              {[
                { name: 'Client Message', role: 'SOURCE', detail: 'Raw email, Slack, or brief' },
                { name: 'Gemini Extraction', role: 'CANDIDATE', detail: 'Extracts unverified items' },
                { name: 'FastAPI Quote Check', role: 'PROOF LOCK', detail: 'Verifies substring in source' },
              ].map((node, i) => (
                <motion.div
                  key={node.name}
                  initial={{ opacity: 0, x: -14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  whileHover={{ x: 4, borderColor: 'rgba(255,255,255,0.28)' }}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    background: '#141414',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.92rem' }}>{node.name}</strong>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      {node.role}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    {node.detail}
                  </p>
                </motion.div>
              ))}
            </div>

            {/* Animated SVG Connector Lines (Desktop) */}
            <svg
              aria-hidden="true"
              className="desktop-only"
              viewBox="0 0 200 240"
              style={{
                position: 'absolute',
                left: '44%',
                top: '50%',
                transform: 'translateY(-50%)',
                width: '12%',
                height: '200px',
                pointerEvents: 'none',
                zIndex: 1,
              }}
            >
              <path d="M 0 30 C 80 30, 120 120, 200 120" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" className="flow-edge-animated" />
              <path d="M 0 120 L 200 120" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" className="flow-edge-animated" />
              <path d="M 0 210 C 80 210, 120 120, 200 120" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" className="flow-edge-animated" />
            </svg>

            {/* Right Output Preview Node */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              style={{
                padding: '22px',
                borderRadius: '14px',
                background: '#141414',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                boxShadow: 'var(--shadow-lg)',
                position: 'relative',
                zIndex: 2,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>Authoritative Output</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--status-confirmed)' }}>
                  VERIFIED
                </span>
              </div>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                If <code style={{ fontFamily: 'var(--font-mono)', color: '#fafafa' }}>quote_verified</code> is false, BriefReady never renders Confirmed.
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <StatusBadge status="confirmed" quoteVerified={true} size="sm" />
                <StatusBadge status="unclear" quoteVerified={false} size="sm" />
                <StatusBadge status="missing" quoteVerified={false} size="sm" />
              </div>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* 4. Ambient Glow Feature Grid */}
      <section className="container" style={{ paddingBottom: '96px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '28px',
          }}
        >
          <div>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
              CAPABILITIES
            </span>
            <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.3rem)', fontWeight: 600, marginTop: '6px' }}>
              Never start from a blank brief
            </h2>
          </div>
          <Link to="/brief" className="btn btn-secondary btn-sm">
            View Brief Editor <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
          {FEATURES.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <SpotlightCard
                key={feature.title}
                delay={idx * 0.08}
                glowColor={feature.glow}
                style={{ padding: '24px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid var(--border-color)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={19} aria-hidden="true" />
                  </div>
                  <ArrowUpRight size={16} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                </div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '8px' }}>
                  {feature.title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '16px' }}>
                  {feature.description}
                </p>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {feature.tags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.7rem',
                        padding: '3px 8px',
                        borderRadius: 'var(--radius-pill)',
                        background: 'rgba(255,255,255,0.06)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </section>

      {/* 5. Asymmetric Open FAQ */}
      <section className="container" style={{ paddingBottom: '96px' }}>
        <div
          className="split-layout"
          style={{
            display: 'grid',
            gridTemplateColumns: '0.75fr 1.25fr',
            gap: '48px',
            alignItems: 'start',
          }}
        >
          <div className="sticky-panel" style={{ position: 'sticky', top: '96px' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
              FAQ
            </span>
            <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.3rem)', fontWeight: 600, marginTop: '6px' }}>
              Good questions, answered.
            </h2>
          </div>

          <dl style={{ margin: 0 }}>
            {FAQS.map((item, idx) => (
              <motion.div
                key={item.q}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06 }}
                style={{
                  padding: '22px 0',
                  borderTop: idx === 0 ? '1px solid var(--border-color)' : 'none',
                  borderBottom: '1px solid var(--border-color)',
                }}
              >
                <dt style={{ fontWeight: 600, fontSize: '1rem', marginBottom: '8px' }}>
                  {item.q}
                </dt>
                <dd style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  {item.a}
                </dd>
              </motion.div>
            ))}
          </dl>
        </div>
      </section>

      {/* 6. Final CTA & Footer */}
      <section className="container" style={{ textAlign: 'center', paddingBottom: '80px' }}>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 style={{ fontSize: 'clamp(2rem, 4vw, 2.9rem)', fontWeight: 600, marginBottom: '20px' }}>
            Your next brief is a minute away.
          </h2>
          <div style={{ display: 'inline-flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => navigate('/workspace')}>
              Open Workspace <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => navigate('/workspace?sample=true')}>
              Try Sample Project
            </button>
          </div>
        </motion.div>
      </section>

      <footer className="container" style={{ borderTop: '1px solid var(--border-color)', padding: '28px 24px 48px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            fontSize: '0.84rem',
            color: 'var(--text-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileCheck2 size={15} aria-hidden="true" />
            <span>
              <strong>BriefReady</strong> — Team Power Rangers. Client messages are sent to the configured AI provider via FastAPI.
            </span>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>No quote, no Confirmed.</span>
        </div>
      </footer>
    </div>
  );
}
