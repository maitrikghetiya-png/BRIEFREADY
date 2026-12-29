import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck, Menu, X, FileText, MessageSquarePlus, LayoutDashboard, Download, Sparkles } from 'lucide-react';
import { useBrief } from '../context/BriefContext';

const NAV_ITEMS = [
  { path: '/workspace', label: 'Workspace', icon: Sparkles },
  { path: '/analysis', label: 'Analysis', icon: LayoutDashboard },
  { path: '/brief', label: 'Brief', icon: FileText },
  { path: '/reply-resolve', label: 'Reply-to-Resolve', icon: MessageSquarePlus },
  { path: '/export', label: 'Export', icon: Download },
];

export function Navbar() {
  const location = useLocation();
  const { analysis } = useBrief();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header
      className="no-print"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        height: 'var(--navbar-height)',
      }}
    >
      {/* Pryzm-style Progressive Masked Blur Backdrop */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '0 0 -28px 0',
          pointerEvents: 'none',
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          maskImage: 'linear-gradient(to bottom, black 45%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 45%, transparent 100%)',
          zIndex: -1,
        }}
      />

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
          <motion.span
            whileHover={{ rotate: [0, -8, 8, 0], scale: 1.08 }}
            transition={{ duration: 0.35 }}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: 'var(--btn-primary-bg)',
              color: 'var(--btn-primary-text)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldCheck size={17} strokeWidth={2.4} aria-hidden="true" />
          </motion.span>
          <span>BriefReady</span>
        </Link>

        {/* Desktop Navigation — all links always clickable */}
        <nav
          aria-label="Main navigation"
          className="desktop-only"
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = location.pathname === item.path;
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
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-sm)',
                  fontFamily: 'var(--font-heading)',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  letterSpacing: '-0.01em',
                  color: isActive ? '#ffffff' : 'rgba(255, 255, 255, 0.65)',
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
                      background: 'rgba(255, 255, 255, 0.1)',
                      border: '1px solid rgba(255, 255, 255, 0.12)',
                      zIndex: -1,
                    }}
                  />
                )}
                <Icon size={14} aria-hidden="true" />
                <span>{item.label}</span>
                {analysis && item.path === '/analysis' && (
                  <span
                    title="Analysis active"
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: 'var(--status-confirmed)',
                    }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="desktop-only">
            <Link to="/workspace" className="btn btn-primary btn-sm">
              Open Workspace
            </Link>
          </motion.div>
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
              background: 'var(--bg-surface)',
              borderBottom: '1px solid var(--border-color)',
              padding: '12px 16px 16px',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div style={{ display: 'grid', gap: '6px' }}>
              {NAV_ITEMS.map((item) => {
                const isActive = location.pathname === item.path;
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
                      background: isActive ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                      color: isActive ? '#ffffff' : 'var(--text-secondary)',
                      fontWeight: isActive ? 600 : 500,
                      fontSize: '0.92rem',
                    }}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
