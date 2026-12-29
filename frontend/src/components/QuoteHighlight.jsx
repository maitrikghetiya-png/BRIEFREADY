import { useEffect, useRef } from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * Renders the original client message and highlights the active quote when selected.
 * Case-insensitive substring search is used purely for UI highlighting;
 * authoritative verification always comes from the backend.
 */
export function QuoteHighlight({ text = '', activeQuote = '', activeStatus = 'unclear' }) {
  const markRef = useRef(null);

  const trimmedQuote = activeQuote?.trim() || '';
  let matchIndex = -1;
  if (trimmedQuote && text) {
    matchIndex = text.toLowerCase().indexOf(trimmedQuote.toLowerCase());
  }

  useEffect(() => {
    if (markRef.current) {
      markRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [trimmedQuote, matchIndex]);

  if (!text) {
    return (
      <p style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
        No original message available.
      </p>
    );
  }

  if (!trimmedQuote || matchIndex === -1) {
    return (
      <div>
        {trimmedQuote && matchIndex === -1 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--status-unclear-bg)',
              border: '1px solid var(--status-unclear-border)',
              color: 'var(--status-unclear)',
              fontSize: '0.8125rem',
              marginBottom: '12px',
            }}
          >
            <AlertCircle size={15} aria-hidden="true" />
            <span>
              Exact quote &ldquo;{trimmedQuote}&rdquo; was not found verbatim in the original text.
            </span>
          </div>
        )}
        <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.9375rem', lineHeight: 1.7 }}>
          {text}
        </div>
      </div>
    );
  }

  const before = text.slice(0, matchIndex);
  const match = text.slice(matchIndex, matchIndex + trimmedQuote.length);
  const after = text.slice(matchIndex + trimmedQuote.length);

  const markVariant =
    activeStatus === 'confirmed'
      ? 'quote-highlight-mark quote-highlight-mark--confirmed'
      : 'quote-highlight-mark quote-highlight-mark--unclear';

  return (
    <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.9375rem', lineHeight: 1.7 }}>
      {before}
      <mark ref={markRef} className={markVariant}>
        {match}
      </mark>
      {after}
    </div>
  );
}
