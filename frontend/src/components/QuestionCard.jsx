import { useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Check, HelpCircle } from 'lucide-react';

const IMPACT_EXPLANATIONS = {
  cost: 'Directly affects pricing, third-party fees, or development hours.',
  timeline: 'Impacts launch dates, milestone sequencing, or delivery speed.',
  scope: 'Defines what features or deliverables are in or out of scope.',
};

export function QuestionCard({ item, rank, index = 0 }) {
  const [copied, setCopied] = useState(false);
  const impacts = Array.isArray(item.impact) && item.impact.length > 0 ? item.impact : ['scope'];
  const primaryImpact = impacts[0]?.toLowerCase();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.question);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: index * 0.05 }}
      className="card"
      style={{ padding: '16px 18px' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--accent-primary)',
              background: 'var(--accent-primary-soft)',
              padding: '2px 8px',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            #{rank}
          </span>
          {impacts.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                padding: '2px 8px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--status-unclear-bg)',
                color: 'var(--status-unclear)',
                border: '1px solid var(--status-unclear-border)',
              }}
            >
              {tag}
            </span>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleCopy}
          aria-label={`Copy question ${rank}`}
        >
          {copied ? (
            <>
              <Check size={14} style={{ color: 'var(--status-confirmed)' }} aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy size={14} aria-hidden="true" />
              Copy
            </>
          )}
        </button>
      </div>

      <p style={{ fontWeight: 600, fontSize: '0.96rem', marginTop: '10px', lineHeight: 1.45 }}>
        {item.question}
      </p>

      <div
        style={{
          marginTop: '8px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '0.8125rem',
          color: 'var(--text-secondary)',
        }}
      >
        <HelpCircle size={14} aria-hidden="true" />
        <span>
          <strong>Why it matters ({item.name}):</strong>{' '}
          {IMPACT_EXPLANATIONS[primaryImpact] || IMPACT_EXPLANATIONS.scope}
        </span>
      </div>
    </motion.article>
  );
}
