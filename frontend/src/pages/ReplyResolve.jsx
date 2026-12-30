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
import { formatApiError, resolveClientReply } from '../services/api';
import { SAMPLE_CLIENT_REPLY } from '../constants/sampleData';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function ReplyResolve() {
  const {
    analysis,
    originalMessage,
    proofToken,
    signedRequirements,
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
        requirements: signedRequirements,
        proofToken,
      });
      setReplyResolutions(Array.isArray(data?.resolutions) ? data.resolutions : []);
    } catch (err) {
      setError(formatApiError(err, 'Could not process the client reply.'));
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
            marginBottom: '26px',
          }}
        >
          <div>
            <span className="eyebrow" style={{ marginBottom: '6px' }}>
              <MessageSquarePlus size={13} aria-hidden="true" />
              REPLY-TO-RESOLVE
            </span>
            <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.15rem)', fontWeight: 700 }}>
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
          <form onSubmit={handleResolve} className="glass-panel" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '10px', flexWrap: 'wrap' }}>
              <label htmlFor="client-reply-input" style={{ fontWeight: 600, fontSize: '0.95rem' }}>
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
              rows={9}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Paste the client's follow-up email or message here..."
              disabled={isLoading}
            />

            <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {unresolved.length} unresolved item(s) open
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
                <ErrorState
                  title={error.title}
                  message={error.message}
                  onRetry={error.canRetry ? handleResolve : undefined}
                  action={
                    error.needsReanalysis ? (
                      <Link to="/workspace" className="btn btn-primary btn-sm">
                        Rerun Analysis
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    ) : undefined
                  }
                />
              </div>
            )}
          </form>

          {/* Resolution Review Panel */}
          <section aria-label="Reply resolution results">
            <div className="glass-panel" style={{ padding: '18px 20px', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 600 }}>
                Proposed Evidence Updates
              </h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Original and new evidence are displayed separately. Contradictions require your explicit approval before applying.
              </p>
            </div>

            {replyResolutions.length === 0 ? (
              <div className="glass-panel" style={{ padding: '24px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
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
                    className="glass-panel"
                    style={{
                      padding: '20px',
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
                          marginTop: '12px',
                          padding: '11px 13px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--status-missing-bg)',
                          border: '1px solid var(--status-missing-border)',
                          color: 'var(--status-missing)',
                          fontSize: '0.84rem',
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

                    <div style={{ display: 'grid', gap: '8px', marginTop: '12px', fontSize: '0.86rem' }}>
                      <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'rgba(9, 10, 18, 0.65)', border: '1px solid var(--border-color)' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                          ORIGINAL EVIDENCE:{' '}
                        </span>
                        {item.old_quote ? `“${item.old_quote}”` : 'None'}
                      </div>
                      <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--accent-primary-soft)', border: '1px solid var(--accent-primary-border)' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-lavender)', fontSize: '0.72rem' }}>
                          NEW REPLY EVIDENCE:{' '}
                        </span>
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
