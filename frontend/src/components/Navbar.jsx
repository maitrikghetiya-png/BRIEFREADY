import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { ShieldCheck, Menu, X, Home, Sparkles, Layers, Users, ArrowRight } from 'lucide-react';
import { useBrief } from '../context/BriefContext';

const NAV_ITEMS = [
  { path: '/', label: 'Home', icon: Home },
  { path: '/workspace', label: 'Workspace', icon: Sparkles },
  { path: '/#features', label: 'Features', icon: Layers, hash: '#features' },
  { path: '/about', label: 'About', icon: Users },
];

export function Navbar() {
  const location = useLocation();
  const { analysis } = useBrief();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, 'change', (latest) => {
    const next = latest > 24;
    if (next !== scrolled) {
      setScrolled(next);
    }
  });

  return (
    <header
      className="no-print"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        height: 'var(--navbar-height)',
        backgroundColor: scrolled ? 'rgba(9, 10, 18, 0.78)' : 'transparent',
        backdropFilter: scrolled ? 'blur(16px)' : 'none',
        WebkitBackdropFilter: scrolled ? 'blur(16px)' : 'none',
        borderBottom: scrolled ? '1px solid var(--border-color)' : '1px solid transparent',
        transition: 'background-color 240ms ease, backdrop-filter 240ms ease, border-color 240ms ease',
      }}
    >

      <div
        className="container"
        style={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            fontFamily: 'var(--font-heading)',
            fontWeight: 700,
            fontSize: '1.1rem',
            letterSpacing: '-0.02em',
            color: 'var(--text-main)',
          }}
        >
          <span
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background: 'linear-gradient(135deg, var(--accent-violet), var(--accent-blue))',
              color: '#090A12',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(139, 124, 255, 0.28)',
            }}
          >
            <ShieldCheck size={17} strokeWidth={2.4} aria-hidden="true" />
          </span>
          <span>BriefReady</span>
        </Link>

        {/* Desktop Navigation */}
        <nav
          aria-label="Main navigation"
          className="desktop-only"
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = item.hash
              ? location.pathname === '/' && location.hash === item.hash
              : item.path === '/'
                ? location.pathname === '/' && !location.hash
                : location.pathname === item.path;
            const Icon = item.icon;

            return (
              <Link
                key={item.path}
                to={item.path}
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 13px',
                  borderRadius: 'var(--radius-sm)',
                  fontFamily: 'var(--font-heading)',
                  fontSize: '0.88rem',
                  fontWeight: 500,
                  color: isActive ? 'var(--text-main)' : 'var(--text-secondary)',
                  transition: 'color var(--transition-fast)',
                  whiteSpace: 'nowrap',
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(139, 124, 255, 0.14)',
                      border: '1px solid rgba(139, 124, 255, 0.28)',
                      zIndex: -1,
                    }}
                  />
                )}
                <Icon size={14} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {analysis && (
            <Link
              to="/analysis"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: 'var(--radius-sm)',
                fontFamily: 'var(--font-heading)',
                fontSize: '0.85rem',
                fontWeight: 500,
                color: location.pathname === '/analysis' ? 'var(--text-main)' : 'var(--status-confirmed)',
                whiteSpace: 'nowrap',
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: 'var(--status-confirmed)',
                }}
              />
              <span>Active Analysis</span>
            </Link>
          )}
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/workspace" className="btn btn-primary btn-sm desktop-only">
            Get Started
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-sm mobile-only"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            aria-label="Mobile navigation"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            style={{
              background: 'var(--bg-glass-strong)',
              backdropFilter: 'blur(16px)',
              borderBottom: '1px solid var(--border-color)',
              padding: '12px 16px 16px',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div style={{ display: 'grid', gap: '6px' }}>
              {NAV_ITEMS.map((item) => {
                const isActive = item.hash
                  ? location.pathname === '/' && location.hash === item.hash
                  : item.path === '/'
                    ? location.pathname === '/' && !location.hash
                    : location.pathname === item.path;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: isActive ? 'rgba(139, 124, 255, 0.14)' : 'transparent',
                      color: isActive ? 'var(--text-main)' : 'var(--text-secondary)',
                      fontWeight: isActive ? 600 : 500,
                      fontSize: '0.92rem',
                    }}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
              <Link
                to="/workspace"
                onClick={() => setMobileOpen(false)}
                className="btn btn-primary btn-sm"
                style={{ marginTop: '6px', justifyContent: 'center' }}
              >
                Get Started
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
