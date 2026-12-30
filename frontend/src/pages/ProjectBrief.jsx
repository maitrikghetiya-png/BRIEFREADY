import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Copy, Check, ArrowRight, FileText, ListOrdered, Lock } from 'lucide-react';
import { useBrief } from '../context/BriefContext';
import { BRIEF_SECTIONS } from '../constants/sampleData';
import { StatusBadge } from '../components/StatusBadge';
import { QuestionCard } from '../components/QuestionCard';
import { EmptyState } from '../components/StateViews';

const IMPACT_WEIGHT = { cost: 3, timeline: 2, scope: 1 };

export function ProjectBrief() {
  const { analysis, requirements, briefFields, updateBriefField } = useBrief();
  const [copiedAll, setCopiedAll] = useState(false);

  const topQuestions = useMemo(() => {
    const withQuestions = requirements.filter(
      (req) => req.status !== 'confirmed' && Boolean(req.question)
    );
    return [...withQuestions]
      .sort((a, b) => {
        const scoreA = (a.impact || []).reduce((acc, t) => acc + (IMPACT_WEIGHT[t?.toLowerCase()] || 1), 0);
        const scoreB = (b.impact || []).reduce((acc, t) => acc + (IMPACT_WEIGHT[t?.toLowerCase()] || 1), 0);
        return scoreB - scoreA;
      })
      .slice(0, 5);
  }, [requirements]);

  if (!analysis) {
    return (
      <div className="page-shell container">
        <EmptyState
          title="No project brief yet"
          description="Analyse a client message in the Workspace to generate an editable brief and ranked client questions."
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

  const handleCopyAllQuestions = async () => {
    if (topQuestions.length === 0) return;
    const text = topQuestions
      .map((q, idx) => `${idx + 1}. ${q.question}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      // Clipboard fallback ignored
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
              <FileText size={13} aria-hidden="true" />
              EDITABLE BRIEF &amp; TOP QUESTIONS
            </span>
            <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.15rem)', fontWeight: 700 }}>
              Project Brief
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Lock size={14} style={{ color: 'var(--accent-lavender)' }} aria-hidden="true" />
              Edits here are labelled &ldquo;Added by you&rdquo; and never alter the original client message.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to="/reply-resolve" className="btn btn-secondary btn-sm">
              Reply-to-Resolve
            </Link>
            <Link to="/export" className="btn btn-primary btn-sm">
              Export Brief
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </motion.div>

        <div
          className="split-layout"
          style={{
            display: 'grid',
            gridTemplateColumns: '1.15fr 0.85fr',
            gap: '24px',
            alignItems: 'start',
          }}
        >
          {/* Editorial 12-Section Brief */}
          <section className="glass-panel" style={{ padding: '26px' }} aria-label="Editable project brief">
            <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '18px' }}>
              Structured Brief Document
            </h2>

            <div style={{ display: 'grid', gap: '18px' }}>
              {BRIEF_SECTIONS.map((section, idx) => {
                const field = briefFields[section.key] || { value: 'To be confirmed', source: 'pending' };
                const isPending = field.value === 'To be confirmed' || !field.value.trim();

                return (
                  <motion.div
                    key={section.key}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(idx * 0.025, 0.25) }}
                    style={{
                      paddingBottom: '16px',
                      borderBottom: idx === BRIEF_SECTIONS.length - 1 ? 'none' : '1px solid var(--border-color)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '8px',
                        gap: '8px',
                      }}
                    >
                      <label
                        htmlFor={`brief-${section.key}`}
                        style={{ fontSize: '0.9rem', fontWeight: 600 }}
                      >
                        {section.label}
                      </label>
                      {field.source === 'added_by_you' && (
                        <StatusBadge status="added_by_you" size="sm" />
                      )}
                      {isPending && (
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            color: 'var(--status-unclear)',
                          }}
                        >
                          To be confirmed
                        </span>
                      )}
                    </div>
                    <textarea
                      id={`brief-${section.key}`}
                      className="textarea"
                      rows={2}
                      value={field.value}
                      onChange={(e) => updateBriefField(section.key, e.target.value)}
                      placeholder={section.placeholder}
                    />
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* Top 5 Impact-Ranked Questions */}
          <aside aria-label="Impact-ranked client questions">
            <div
              className="glass-panel"
              style={{
                padding: '18px 20px',
                marginBottom: '14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ListOrdered size={17} style={{ color: 'var(--accent-lavender)' }} aria-hidden="true" />
                  Top {topQuestions.length} Client Questions
                </h2>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  Ranked by Cost, Timeline, and Scope impact.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCopyAllQuestions}
                disabled={topQuestions.length === 0}
              >
                {copiedAll ? (
                  <>
                    <Check size={14} style={{ color: 'var(--status-confirmed)' }} aria-hidden="true" />
                    Copied All
                  </>
                ) : (
                  <>
                    <Copy size={14} aria-hidden="true" />
                    Copy All
                  </>
                )}
              </button>
            </div>

            {topQuestions.length === 0 ? (
              <div className="glass-panel" style={{ padding: '24px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                All extracted requirements are confirmed with no open clarification questions.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {topQuestions.map((item, idx) => (
                  <QuestionCard key={item.id} item={item} rank={idx + 1} index={idx} />
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
