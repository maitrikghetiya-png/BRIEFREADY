import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  MessageSquarePlus,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { useBrief } from '../context/BriefContext';
import { resolveClientReply } from '../services/api';
import { SAMPLE_CLIENT_REPLY } from '../constants/sampleData';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function ReplyResolve() {
  const {
    analysis,
    originalMessage,
    requirements,
    replyResolutions,
    setReplyResolutions,
    applyReplyResolution,
  } = useBrief();

  const [replyText, setReplyText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!analysis) {
    return (
      <div className="page-shell container">
        <EmptyState
          title="No active analysis to resolve"
          description="Analyse an initial client request first before pasting a follow-up reply."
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

  const unresolved = requirements.filter((r) => r.status !== 'confirmed');

  const handleResolve = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) return;

    setIsLoading(true);
    setError(null);
    try {
      const data = await resolveClientReply({
        analysisId: analysis.analysis_id,
        originalMessage,
        replyMessage: replyText.trim(),
        requirements,
      });
      setReplyResolutions(Array.isArray(data?.resolutions) ? data.resolutions : []);
    } catch (err) {
      setError(err.message || 'Could not process the client reply.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="container">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '22px',
          }}
        >
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--accent-primary)', fontSize: '0.8125rem', fontWeight: 700 }}>
              <MessageSquarePlus size={15} aria-hidden="true" />
              REPLY-TO-RESOLVE
            </div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.02em', marginTop: '4px' }}>
              Resolve Open Questions from Client Reply
            </h1>
          </div>

          <Link to="/export" className="btn btn-primary btn-sm">
            Continue to Export
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </motion.div>

        <div
          className="split-layout"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '24px',
            alignItems: 'start',
          }}
        >
          {/* Reply Input */}
          <form onSubmit={handleResolve} className="card" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '10px', flexWrap: 'wrap' }}>
              <label htmlFor="client-reply-input" style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                Client&apos;s New Reply
              </label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setReplyText(SAMPLE_CLIENT_REPLY)}
                disabled={isLoading}
              >
                <Sparkles size={14} aria-hidden="true" />
                Load sample reply
              </button>
            </div>

            <textarea
              id="client-reply-input"
              className="textarea"
              rows={8}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Paste the client's follow-up email or message here..."
              disabled={isLoading}
            />

            <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                {unresolved.length} unresolved requirement(s) open
              </span>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isLoading || replyText.trim().length < 5}
              >
                {isLoading ? 'Checking Reply...' : 'Check Against Open Items'}
              </button>
            </div>

            {isLoading && (
              <div style={{ marginTop: '18px' }}>
                <LoadingState
                  title="Comparing reply with open requirements..."
                  subtitle="Checking for verified new evidence and potential contradictions."
                />
              </div>
            )}

            {error && !isLoading && (
              <div style={{ marginTop: '18px' }}>
                <ErrorState message={error} onRetry={handleResolve} />
              </div>
            )}
          </form>

          {/* Resolution Review Panel */}
          <section aria-label="Reply resolution results">
            <div className="card" style={{ padding: '18px 20px', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>
                Proposed Evidence Updates
              </h2>
              <p style={{ fontSize: '0.835rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Old and new evidence are shown separately. Contradictions require your explicit review before applying.
              </p>
            </div>

            {replyResolutions.length === 0 ? (
              <div className="card" style={{ padding: '24px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Submit a client reply on the left to see which Unclear or Missing items can be resolved.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '14px' }}>
                {replyResolutions.map((item, idx) => (
                  <motion.article
                    key={item.requirement_id || idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="card"
                    style={{
                      padding: '18px',
                      borderColor: item.contradiction
                        ? 'var(--status-missing-border)'
                        : 'var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.98rem' }}>{item.requirement_name}</strong>
                      <StatusBadge
                        status={item.proposed_status || 'unclear'}
                        quoteVerified={item.quote_verified}
                        size="sm"
                      />
                    </div>

                    {item.contradiction && (
                      <div
                        style={{
                          marginTop: '10px',
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--status-missing-bg)',
                          border: '1px solid var(--status-missing-border)',
                          color: 'var(--status-missing)',
                          fontSize: '0.835rem',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '8px',
                        }}
                      >
                        <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>
                          <strong>Contradiction detected:</strong> {item.contradiction_reason || 'New reply conflicts with the original message.'}
                        </span>
                      </div>
                    )}

                    <div style={{ display: 'grid', gap: '8px', marginTop: '12px', fontSize: '0.85rem' }}>
                      <div style={{ padding: '9px 11px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-page)', border: '1px solid var(--border-color)' }}>
                        <span style={{ fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.75rem' }}>OLD EVIDENCE: </span>
                        {item.old_quote ? `“${item.old_quote}”` : 'None'}
                      </div>
                      <div style={{ padding: '9px 11px', borderRadius: 'var(--radius-sm)', background: 'var(--accent-primary-soft)', border: '1px solid var(--accent-primary-border)' }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.75rem' }}>NEW REPLY EVIDENCE: </span>
                        {item.new_quote ? `“${item.new_quote}”` : 'No direct quote'}
                      </div>
                    </div>

                    <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end' }}>
                      {item.applied ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--status-confirmed)', fontWeight: 600, fontSize: '0.85rem' }}>
                          <CheckCircle2 size={16} aria-hidden="true" />
                          Applied to Brief
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => applyReplyResolution(item)}
                        >
                          {item.contradiction ? (
                            <>
                              <AlertTriangle size={14} aria-hidden="true" />
                              Review &amp; Apply Update
                            </>
                          ) : (
                            'Apply Update'
                          )}
                        </button>
                      )}
                    </div>
                  </motion.article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
