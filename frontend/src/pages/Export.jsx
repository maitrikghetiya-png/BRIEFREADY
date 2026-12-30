import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Copy, Check, Printer, CheckCircle2, ArrowRight } from 'lucide-react';
import { useBrief } from '../context/BriefContext';
import { BRIEF_SECTIONS } from '../constants/sampleData';
import { EmptyState } from '../components/StateViews';
import { StatusBadge } from '../components/StatusBadge';

export function Export() {
  const { analysis, requirements, briefFields, customItems } = useBrief();
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const topQuestions = useMemo(
    () =>
      requirements
        .filter((r) => r.status !== 'confirmed' && Boolean(r.question))
        .slice(0, 5),
    [requirements]
  );

  if (!analysis) {
    return (
      <div className="page-shell container">
        <EmptyState
          title="Nothing to export yet"
          description="Analyse a client request first to generate a verified brief and client questions."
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

  const buildBriefMarkdown = () => {
    const lines = ['# BriefReady Project Brief', ''];
    BRIEF_SECTIONS.forEach((sec) => {
      const val = briefFields[sec.key]?.value || 'To be confirmed';
      const tag = briefFields[sec.key]?.source === 'added_by_you' ? ' [Added by you]' : '';
      lines.push(`## ${sec.label}${tag}`);
      lines.push(val);
      lines.push('');
    });
    if (customItems.length > 0) {
      lines.push('## Additional Items (Added by you)');
      customItems.forEach((item) => lines.push(`- ${item.name}`));
    }
    return lines.join('\n');
  };

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(buildBriefMarkdown());
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyQuestions = async () => {
    if (topQuestions.length === 0) return;
    const text = topQuestions.map((q, i) => `${i + 1}. ${q.question}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadPdf = () => {
    window.print();
  };

  return (
    <div className="page-shell">
      <div className="container" style={{ maxWidth: '900px' }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel no-print"
          style={{
            padding: '24px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            borderColor: 'var(--status-confirmed-border)',
            background: 'var(--status-confirmed-bg)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <CheckCircle2 size={26} style={{ color: 'var(--status-confirmed)', flexShrink: 0 }} aria-hidden="true" />
            <div>
              <h1 style={{ fontSize: '1.3rem', fontWeight: 700 }}>Brief Ready for Handoff</h1>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Copy the complete brief, share the top 5 client questions, or print to PDF.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyBrief}>
              {copiedBrief ? <Check size={14} /> : <Copy size={14} />}
              {copiedBrief ? 'Brief Copied' : 'Copy Complete Brief'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCopyQuestions}
              disabled={topQuestions.length === 0}
            >
              {copiedQuestions ? <Check size={14} /> : <Copy size={14} />}
              {copiedQuestions ? 'Questions Copied' : 'Copy Top 5 Questions'}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadPdf}>
              <Printer size={14} aria-hidden="true" />
              Download PDF
            </button>
          </div>
        </motion.div>

        {/* Printable Brief Summary */}
        <article className="glass-panel" style={{ padding: '30px' }}>
          <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '16px', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 700 }}>BriefReady Project Brief</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Verified by Proof Lock — No quote, no Confirmed.
            </p>
          </div>

          <div style={{ display: 'grid', gap: '16px' }}>
            {BRIEF_SECTIONS.map((sec, idx) => {
              const field = briefFields[sec.key] || { value: 'To be confirmed', source: 'pending' };
              return (
                <div
                  key={sec.key}
                  style={{
                    paddingBottom: '14px',
                    borderBottom: idx === BRIEF_SECTIONS.length - 1 ? 'none' : '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
                    <strong style={{ fontSize: '0.94rem' }}>{sec.label}</strong>
                    {field.source === 'added_by_you' && <StatusBadge status="added_by_you" size="sm" />}
                  </div>
                  <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                    {field.value}
                  </p>
                </div>
              );
            })}
          </div>
        </article>
      </div>
    </div>
  );
}
