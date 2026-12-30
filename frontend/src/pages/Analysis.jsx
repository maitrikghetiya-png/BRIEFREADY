import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ShieldCheck,
  FileText,
  Plus,
  ArrowRight,
  MessageSquarePlus,
} from 'lucide-react';
import { useBrief } from '../context/BriefContext';
import { QuoteHighlight } from '../components/QuoteHighlight';
import { RequirementCard } from '../components/RequirementCard';
import { ProofLockModal } from '../components/ProofLockModal';
import { EmptyState } from '../components/StateViews';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'unclear', label: 'Unclear' },
  { key: 'missing', label: 'Missing' },
];

export function Analysis() {
  const {
    analysis,
    originalMessage,
    requirements,
    customItems,
    updateRequirementStatus,
    addCustomRequirement,
  } = useBrief();

  const [filter, setFilter] = useState('all');
  const [activeRequirement, setActiveRequirement] = useState(null);
  const [inspectingRequirement, setInspectingRequirement] = useState(null);
  const [newItemName, setNewItemName] = useState('');

  const counts = useMemo(() => {
    const result = { confirmed: 0, unclear: 0, missing: 0 };
    requirements.forEach((req) => {
      const effective =
        req.status === 'confirmed' && req.quote_verified !== true ? 'unclear' : req.status;
      if (effective === 'confirmed') result.confirmed += 1;
      else if (effective === 'missing') result.missing += 1;
      else result.unclear += 1;
    });
    return result;
  }, [requirements]);

  const filteredRequirements = useMemo(() => {
    if (filter === 'all') return requirements;
    return requirements.filter((req) => {
      const effective =
        req.status === 'confirmed' && req.quote_verified !== true ? 'unclear' : req.status;
      return effective === filter;
    });
  }, [requirements, filter]);

  if (!analysis) {
    return (
      <div className="page-shell container">
        <EmptyState
          title="No analysis loaded yet"
          description="Paste a client request in the Workspace to run AI extraction and backend Proof Lock verification."
          action={
            <Link to="/workspace" className="btn btn-primary">
              Go to Workspace
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          }
        />
      </div>
    );
  }

  const handleAddCustom = (e) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    addCustomRequirement(newItemName);
    setNewItemName('');
  };

  return (
    <div className="page-shell">
      <div className="container">
        {/* Top Bar */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '26px',
          }}
        >
          <div>
            <span className="eyebrow" style={{ marginBottom: '6px' }}>
              <ShieldCheck size={13} aria-hidden="true" />
              PROOF LOCK DASHBOARD
            </span>
            <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.15rem)', fontWeight: 700 }}>
              Requirements &amp; Evidence
            </h1>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to="/reply-resolve" className="btn btn-secondary btn-sm">
              <MessageSquarePlus size={15} aria-hidden="true" />
              Reply-to-Resolve
            </Link>
            <Link to="/brief" className="btn btn-primary btn-sm">
              <FileText size={15} aria-hidden="true" />
              Edit Project Brief &amp; Questions
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </motion.div>

        {/* Split Layout: Original Message (Left) + Extracted Requirements (Right) */}
        <div
          className="split-layout"
          style={{
            display: 'grid',
            gridTemplateColumns: '0.92fr 1.08fr',
            gap: '24px',
            alignItems: 'start',
          }}
        >
          {/* Left Sticky Panel */}
          <aside
            className="glass-panel sticky-panel"
            style={{
              padding: '22px',
              position: 'sticky',
              top: 'calc(var(--navbar-height) + 20px)',
              maxHeight: 'calc(100vh - 110px)',
              overflowY: 'auto',
            }}
            aria-label="Original client message"
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px',
                paddingBottom: '12px',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  SOURCE TEXT
                </span>
                <h2 style={{ fontSize: '0.98rem', fontWeight: 600 }}>Original Client Message</h2>
              </div>
              {activeRequirement?.quote && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setActiveRequirement(null)}
                >
                  Clear highlight
                </button>
              )}
            </div>

            <QuoteHighlight
              text={originalMessage}
              activeQuote={activeRequirement?.quote || ''}
              activeStatus={activeRequirement?.status || 'unclear'}
            />
          </aside>

          {/* Right Panel */}
          <section aria-label="Extracted requirements">
            {/* Summary Counts & Filters */}
            <div
              className="glass-panel"
              style={{
                padding: '14px 16px',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {FILTERS.map((f) => {
                  const isActive = filter === f.key;
                  const count =
                    f.key === 'all' ? requirements.length : counts[f.key];
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFilter(f.key)}
                      className={isActive ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                    >
                      {f.label} ({count})
                    </button>
                  );
                })}
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Click any quote to highlight
              </span>
            </div>

            {/* Requirements List */}
            <div style={{ display: 'grid', gap: '14px' }}>
              <AnimatePresence mode="popLayout">
                {filteredRequirements.map((req, idx) => (
                  <RequirementCard
                    key={req.id}
                    requirement={req}
                    index={idx}
                    isHighlighted={activeRequirement?.id === req.id}
                    onHighlightQuote={(item) => setActiveRequirement(item)}
                    onInspectProofLock={(item) => setInspectingRequirement(item)}
                  />
                ))}

                {customItems.map((item, idx) => (
                  <RequirementCard
                    key={item.id}
                    requirement={item}
                    index={idx}
                  />
                ))}
              </AnimatePresence>
            </div>

            {/* Add User-Created Requirement ("Added by you") */}
            <form
              onSubmit={handleAddCustom}
              className="glass-panel"
              style={{
                marginTop: '16px',
                padding: '16px',
                display: 'flex',
                gap: '10px',
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: '220px' }}
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Add your own requirement (labelled 'Added by you')..."
                aria-label="Add your own requirement"
              />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={!newItemName.trim()}>
                <Plus size={15} aria-hidden="true" />
                Add Item
              </button>
            </form>
          </section>
        </div>
      </div>

      <ProofLockModal
        requirement={inspectingRequirement}
        originalMessage={originalMessage}
        onClose={() => setInspectingRequirement(null)}
        onUpdateStatus={updateRequirementStatus}
      />
    </div>
  );
}
