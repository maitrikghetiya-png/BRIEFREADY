import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowRight, ShieldCheck, Users } from 'lucide-react';
import { TeamMemberCard } from '../components/TeamMemberCard';
import { TeamHighlights } from '../components/TeamHighlights';
import { ParallaxLayer, RevealSection, useIsParallaxEnabled } from '../components/ScrollPrimitives';

const TEAM_MEMBERS = [
  {
    id: 'maitrik',
    badge: 'MEMBER 01',
    name: 'Maitrik',
    role: 'Frontend & Product Experience',
    photo: '/images/team/maitrik.webp',
    contributions: [
      'React frontend development.',
      'UI/UX design.',
      'Design system and animations.',
      'Frontend/backend integration.',
    ],
    tags: ['React', 'JavaScript', 'UI/UX'],
  },
  {
    id: 'shubham',
    badge: 'MEMBER 02',
    name: 'Shubham',
    role: 'Gemini AI & Intelligence',
    photo: '/images/team/shubham.webp',
    contributions: [
      'Gemini AI integration.',
      'Prompt engineering.',
      'Requirement extraction.',
      'AI quality and evaluation.',
    ],
    tags: ['Gemini', 'AI', 'Prompt Engineering'],
  },
  {
    id: 'pratyush',
    badge: 'MEMBER 03',
    name: 'Pratyush Sharma',
    role: 'Backend & Proof Lock',
    photo: '/images/team/pratyush.webp',
    contributions: [
      'FastAPI backend.',
      'API architecture.',
      'Proof Lock verification.',
      'Question ranking and business logic.',
    ],
    tags: ['Python', 'FastAPI', 'Backend'],
  },
];

function PowerRangersEmblem() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '12px',
        padding: '10px 18px',
        borderRadius: 'var(--radius-pill)',
        background: 'rgba(23, 26, 41, 0.8)',
        border: '1px solid var(--accent-primary-border)',
        boxShadow: '0 8px 32px rgba(139, 124, 255, 0.16)',
        marginBottom: '24px',
      }}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pr-emblem" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B7CFF" />
            <stop offset="100%" stopColor="#6C9CFF" />
          </linearGradient>
        </defs>
        <path
          d="M16 2L28 9V23L16 30L4 23V9L16 2Z"
          stroke="url(#pr-emblem)"
          strokeWidth="2"
          fill="rgba(139, 124, 255, 0.12)"
        />
        <path
          d="M17.5 7.5L11 17H16L14.5 24.5L21 15H16L17.5 7.5Z"
          fill="url(#pr-emblem)"
        />
      </svg>
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.78rem',
          fontWeight: 700,
          letterSpacing: '0.1em',
          color: 'var(--text-main)',
        }}
      >
        TEAM POWER RANGERS
      </span>
    </motion.div>
  );
}

export function About() {
  const heroRef = useRef(null);
  const parallaxEnabled = useIsParallaxEnabled();
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const smoothHero = useSpring(heroScroll, { stiffness: 120, damping: 24, mass: 0.4 });
  const heroY = useTransform(smoothHero, [0, 1], [0, -36]);
  const heroOpacity = useTransform(smoothHero, [0, 0.9], [1, 0.35]);

  return (
    <div className="page-shell">
      {/* 1. Scroll-Driven Editorial Team Hero */}
      <section ref={heroRef} className="container" style={{ paddingTop: '24px', paddingBottom: '56px' }}>
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          style={{
            textAlign: 'center',
            maxWidth: '760px',
            margin: '0 auto',
            y: parallaxEnabled ? heroY : 0,
            opacity: parallaxEnabled ? heroOpacity : 1,
          }}
        >
          <div>
            <PowerRangersEmblem />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <span className="eyebrow">
              <Users size={13} aria-hidden="true" />
              MEET THE PEOPLE BEHIND BRIEFREADY
            </span>
          </div>

          <h1
            style={{
              fontSize: 'clamp(2.25rem, 4.5vw, 3.35rem)',
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              marginBottom: '16px',
            }}
          >
            Three Minds.{' '}
            <span
              style={{
                background: 'linear-gradient(120deg, #F5F5FA 20%, var(--accent-lavender) 75%, var(--accent-blue) 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              One Mission.
            </span>
          </h1>

          <p
            style={{
              fontSize: '1.12rem',
              fontWeight: 500,
              color: 'var(--text-main)',
              marginBottom: '14px',
            }}
          >
            We are Team Power Rangers — building smarter experiences through AI, engineering and
            creativity.
          </p>

          <p
            style={{
              fontSize: '0.98rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.7,
              maxWidth: '660px',
              margin: '0 auto',
            }}
          >
            Different strengths, one shared vision. Together, we&apos;re building BriefReady to
            make client requirements clearer, project decisions smarter and collaboration more
            reliable.
          </p>
        </motion.div>
      </section>

      {/* 2. Team Profiles */}
      <section className="container" style={{ paddingBottom: '24px' }} aria-label="Team members">
        <div
          className="team-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '22px',
          }}
        >
          {TEAM_MEMBERS.map((member, idx) => (
            <ParallaxLayer key={member.id} offset={idx === 1 ? 18 : 8}>
              <TeamMemberCard member={member} index={idx} />
            </ParallaxLayer>
          ))}
        </div>

        {/* 3. Team Highlights */}
        <TeamHighlights />
      </section>

      {/* 4. Our Mission */}
      <section className="container" style={{ paddingTop: '56px', paddingBottom: '56px' }}>
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4 }}
          className="glass-panel"
          style={{
            padding: '44px 32px',
            position: 'relative',
            overflow: 'hidden',
            textAlign: 'center',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '-30% 10%',
              background:
                'radial-gradient(circle at 50% 50%, rgba(139, 124, 255, 0.16), transparent 65%)',
              filter: 'blur(42px)',
              pointerEvents: 'none',
            }}
          />
          <div style={{ position: 'relative', zIndex: 1, maxWidth: '720px', margin: '0 auto' }}>
            <span className="eyebrow" style={{ marginBottom: '12px' }}>
              <ShieldCheck size={13} aria-hidden="true" />
              OUR MISSION
            </span>
            <h2
              style={{
                fontSize: 'clamp(1.6rem, 3vw, 2.2rem)',
                fontWeight: 700,
                marginBottom: '14px',
              }}
            >
              Not just building a product. Building trust into every requirement.
            </h2>
            <p
              style={{
                fontSize: '0.98rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.7,
                marginBottom: '24px',
              }}
            >
              We believe every successful project starts with clear communication. BriefReady
              combines AI-powered extraction with independent evidence verification to help teams
              make better decisions.
            </p>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 20px',
                borderRadius: 'var(--radius-pill)',
                background: 'rgba(9, 10, 18, 0.78)',
                border: '1px solid var(--accent-primary-border)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.86rem',
                fontWeight: 600,
                color: 'var(--accent-lavender)',
              }}
            >
              Gemini proposes. Proof Lock verifies. You decide.
            </div>
          </div>
        </motion.div>
      </section>

      {/* 5. Team Closing Section */}
      <section className="container" style={{ textAlign: 'center', paddingBottom: '48px' }}>
        <RevealSection style={{ padding: '32px 16px' }}>
          <span className="eyebrow" style={{ marginBottom: '10px' }}>
            TEAM POWER RANGERS
          </span>
          <h2
            style={{
              fontSize: 'clamp(2rem, 4vw, 2.8rem)',
              fontWeight: 700,
              marginBottom: '22px',
            }}
          >
            Build. Verify. Deliver.
          </h2>
          <Link to="/" className="btn btn-primary btn-lg">
            Explore BriefReady
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </RevealSection>
      </section>

      <footer className="container" style={{ borderTop: '1px solid var(--border-color)', padding: '28px 24px 12px' }}>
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
          <span>
            <strong>BriefReady</strong> — Built by <strong style={{ color: 'var(--text-main)' }}>Team Power Rangers</strong> (Maitrik, Shubham &amp; Pratyush Sharma).
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>No quote, no Confirmed.</span>
        </div>
      </footer>
    </div>
  );
}
