import { useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  MessageSquarePlus,
  ListOrdered,
  FileCheck2,
  Lock,
} from 'lucide-react';
import { ProofLockDemo } from '../components/ProofLockDemo';
import { SpotlightCard } from '../components/SpotlightCard';
import { StickyProofLockSection } from '../components/StickyProofLockSection';
import { ParallaxLayer, RevealSection, useIsParallaxEnabled } from '../components/ScrollPrimitives';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Proof Lock Verification',
    tags: ['Quote Match', 'Backend Authority'],
    glow: 'rgba(74, 222, 128, 0.14)',
    description:
      'Every Confirmed requirement must carry a supporting quote independently verified by the FastAPI backend against the original client message.',
  },
  {
    icon: ListOrdered,
    title: 'Impact-Ranked Questions',
    tags: ['Cost', 'Timeline', 'Scope'],
    glow: 'rgba(251, 191, 36, 0.14)',
    description:
      'Surface the five highest-priority unanswered questions automatically ranked by Cost, Timeline, and Scope impact.',
  },
  {
    icon: MessageSquarePlus,
    title: 'Reply-to-Resolve',
    tags: ['Old vs New', 'Contradictions'],
    glow: 'rgba(139, 124, 255, 0.16)',
    description:
      'Paste the client’s follow-up reply, compare old and new evidence side-by-side, and review contradictions before applying updates.',
  },
];

const FAQS = [
  {
    q: 'Why does BriefReady enforce "No quote, no Confirmed"?',
    a: 'AI models frequently infer requirements a client never stated. Proof Lock ensures only items backed by an exact backend-verified quote can resolve to Confirmed.',
  },
  {
    q: 'Can the frontend independently mark an item Confirmed?',
    a: 'Never. The AI extracts candidate items, the FastAPI backend verifies quotes against the source text, and the frontend strictly renders the authoritative backend status.',
  },
  {
    q: 'How are my own edits distinguished from client statements?',
    a: 'Your edits never alter the original client message. Any brief field or requirement you add is clearly badged as "Added by you".',
  },
  {
    q: 'What happens if a client contradicts themselves in a reply?',
    a: 'Reply-to-Resolve compares the original evidence against the new reply, flags contradictions explicitly, and requires your approval before updating the brief.',
  },
];

export function Landing() {
  const navigate = useNavigate();
  const heroRef = useRef(null);
  const parallaxEnabled = useIsParallaxEnabled();

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const smoothHero = useSpring(heroScroll, { stiffness: 120, damping: 24, mass: 0.4 });

  const heroTextY = useTransform(smoothHero, [0, 1], [0, -48]);
  const heroTextOpacity = useTransform(smoothHero, [0, 0.85], [1, 0.25]);
  const heroVisualScale = useTransform(smoothHero, [0, 1], [1, 0.94]);
  const heroVisualY = useTransform(smoothHero, [0, 1], [0, -24]);

  return (
    <div style={{ position: 'relative' }}>
      {/* 1. Scroll-Driven Editorial Hero + Proof Lock Visual */}
      <section
        ref={heroRef}
        className="container"
        style={{
          paddingTop: '56px',
          paddingBottom: '92px',
        }}
      >
        <div
          className="split-layout"
          style={{
            display: 'grid',
            gridTemplateColumns: '1.02fr 0.98fr',
            gap: '48px',
            alignItems: 'center',
          }}
        >
          <motion.div
            style={{
              y: parallaxEnabled ? heroTextY : 0,
              opacity: parallaxEnabled ? heroTextOpacity : 1,
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="eyebrow"
              style={{
                padding: '6px 12px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--accent-primary-soft)',
                border: '1px solid var(--accent-primary-border)',
                marginBottom: '22px',
              }}
            >
              <Lock size={12} aria-hidden="true" />
              <span>No quote, no Confirmed.</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
              style={{
                fontSize: 'clamp(2.4rem, 4.8vw, 3.65rem)',
                fontWeight: 700,
                lineHeight: 1.07,
                letterSpacing: '-0.03em',
                marginBottom: '20px',
              }}
            >
              Every project starts with{' '}
              <span
                style={{
                  background:
                    'linear-gradient(120deg, #F5F5FA 20%, var(--accent-lavender) 70%, var(--accent-blue) 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                clarity.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.14 }}
              style={{
                fontSize: '1.08rem',
                color: 'var(--text-secondary)',
                maxWidth: '520px',
                marginBottom: '32px',
                lineHeight: 1.65,
              }}
            >
              Turn scattered client messages into verified requirements, clear decisions, and a
              project brief you can trust.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.22 }}
              className="hero-actions"
              style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}
            >
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => navigate('/workspace')}
              >
                Analyze a Client Brief
                <ArrowRight size={17} aria-hidden="true" />
              </button>
              <a href="#how-it-works" className="btn btn-secondary btn-lg">
                See How It Works
              </a>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.32 }}
              style={{
                marginTop: '32px',
                paddingTop: '22px',
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                gap: '24px',
                flexWrap: 'wrap',
                fontSize: '0.82rem',
                color: 'var(--text-muted)',
              }}
            >
              <span>AI extracts candidates</span>
              <span>FastAPI verifies quotes</span>
              <span>You make the final call</span>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            style={{
              scale: parallaxEnabled ? heroVisualScale : 1,
              y: parallaxEnabled ? heroVisualY : 0,
            }}
          >
            <ProofLockDemo />
          </motion.div>
        </div>
      </section>

      {/* 2. Sticky Scroll-Driven Proof Lock Experience */}
      <StickyProofLockSection />

      {/* 3. Scroll-Driven Feature Cards */}
      <section
        id="features"
        className="container"
        style={{ paddingBottom: '104px', scrollMarginTop: '84px' }}
      >
        <RevealSection style={{ marginBottom: '32px' }}>
          <span className="eyebrow">CAPABILITIES</span>
          <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.35rem)', fontWeight: 600, marginTop: '8px' }}>
            Built for precision, not guesswork
          </h2>
        </RevealSection>

        <div className="grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
          {FEATURES.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <ParallaxLayer key={feature.title} offset={idx === 1 ? 18 : 8}>
                <SpotlightCard
                  delay={idx * 0.08}
                  glowColor={feature.glow}
                  style={{ padding: '26px', height: '100%' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '11px',
                        background: 'var(--accent-primary-soft)',
                        border: '1px solid var(--accent-primary-border)',
                        color: 'var(--accent-lavender)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={20} aria-hidden="true" />
                    </div>
                    <ArrowUpRight size={16} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                  </div>
                  <h3 style={{ fontSize: '1.08rem', fontWeight: 600, marginBottom: '8px' }}>
                    {feature.title}
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '18px' }}>
                    {feature.description}
                  </p>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {feature.tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.7rem',
                          padding: '3px 9px',
                          borderRadius: 'var(--radius-pill)',
                          background: 'rgba(255, 255, 255, 0.05)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </SpotlightCard>
              </ParallaxLayer>
            );
          })}
        </div>
      </section>

      {/* 4. Asymmetric Open FAQ */}
      <section className="container" style={{ paddingBottom: '96px' }}>
        <div
          className="split-layout"
          style={{
            display: 'grid',
            gridTemplateColumns: '0.78fr 1.22fr',
            gap: '48px',
            alignItems: 'start',
          }}
        >
          <RevealSection className="sticky-panel" style={{ position: 'sticky', top: '96px' }}>
            <span className="eyebrow">TRUST &amp; CLARITY</span>
            <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.3rem)', fontWeight: 600, marginTop: '8px' }}>
              Good questions, answered.
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '10px' }}>
              Every status in BriefReady is auditable back to the client&apos;s own words.
            </p>
          </RevealSection>

          <dl style={{ margin: 0 }}>
            {FAQS.map((item, idx) => (
              <motion.div
                key={item.q}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.36, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  padding: '22px 0',
                  borderTop: idx === 0 ? '1px solid var(--border-color)' : 'none',
                  borderBottom: '1px solid var(--border-color)',
                }}
              >
                <dt style={{ fontWeight: 600, fontSize: '1.02rem', marginBottom: '8px' }}>
                  {item.q}
                </dt>
                <dd style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
                  {item.a}
                </dd>
              </motion.div>
            ))}
          </dl>
        </div>
      </section>

      {/* 5. Final CTA & Footer */}
      <section className="container" style={{ textAlign: 'center', paddingBottom: '84px' }}>
        <RevealSection className="glass-panel" style={{ padding: '48px 24px', maxWidth: '780px', margin: '0 auto' }}>
          <h2 style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.65rem)', fontWeight: 700, marginBottom: '14px' }}>
            Start with evidence, not assumptions.
          </h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '480px', margin: '0 auto 26px', fontSize: '0.96rem' }}>
            Paste your next client inquiry and get a Proof Lock verified brief in seconds.
          </p>
          <div style={{ display: 'inline-flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => navigate('/workspace')}>
              Analyze a Client Brief <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => navigate('/workspace?sample=true')}>
              Try Sample Project
            </button>
          </div>
        </RevealSection>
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
            <FileCheck2 size={15} style={{ color: 'var(--accent-lavender)' }} aria-hidden="true" />
            <span>
              <strong>BriefReady</strong> — Built by{' '}
              <Link to="/about" style={{ color: 'var(--text-main)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                Team Power Rangers
              </Link>
              . Client messages are sent to the configured AI provider via FastAPI.
            </span>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>No quote, no Confirmed.</span>
        </div>
      </footer>
    </div>
  );
}
