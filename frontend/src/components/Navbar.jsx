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
        backgroundColor: 'rgba(255, 255, 255, 0.86)',
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid var(--border-color)',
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
            fontWeight: 800,
            fontSize: '1.08rem',
            letterSpacing: '-0.02em',
          }}
        >
          <motion.span
            whileHover={{ rotate: [0, -8, 8, 0], scale: 1.08 }}
            transition={{ duration: 0.35 }}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: 'var(--accent-primary)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'var(--shadow-accent)',
            }}
          >
            <ShieldCheck size={19} strokeWidth={2.4} aria-hidden="true" />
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
                  padding: '7px 12px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.875rem',
                  fontWeight: isActive ? 600 : 500,
                  color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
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
                      background: 'var(--accent-primary-soft)',
                      zIndex: -1,
                    }}
                  />
                )}
                <Icon size={15} aria-hidden="true" />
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
              Analyse Request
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
                      background: isActive ? 'var(--accent-primary-soft)' : 'transparent',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-main)',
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
