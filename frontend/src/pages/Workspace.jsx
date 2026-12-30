import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, Trash2, ArrowRight, ShieldAlert, FileText } from 'lucide-react';
import { analyzeClientMessage, formatApiError } from '../services/api';
import { SAMPLE_CLIENT_MESSAGE } from '../constants/sampleData';
import { useBrief } from '../context/BriefContext';
import { ErrorState, LoadingState } from '../components/StateViews';

const MAX_CHARS = 12000;

export function Workspace() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { originalMessage, loadAnalysisResult, clearWorkspace } = useBrief();

  const [message, setMessage] = useState(
    () => originalMessage || (searchParams.get('sample') === 'true' ? SAMPLE_CLIENT_MESSAGE : '')
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const trimmedLength = message.trim().length;
  const isReady = trimmedLength >= 10 && !isLoading;

  const handleLoadSample = () => {
    setError(null);
    setMessage(SAMPLE_CLIENT_MESSAGE);
  };

  const handleClear = () => {
    setError(null);
    setMessage('');
    clearWorkspace();
  };

  const handleAnalyze = async (e) => {
    e?.preventDefault();
    if (!isReady) return;

    setIsLoading(true);
    setError(null);
    try {
      const result = await analyzeClientMessage(message.trim());
      loadAnalysisResult(message.trim(), result);
      navigate('/analysis');
    } catch (err) {
      setError(formatApiError(err, 'Failed to analyse the client message.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="container" style={{ maxWidth: '880px' }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          style={{ marginBottom: '24px' }}
        >
          <span className="eyebrow" style={{ marginBottom: '8px' }}>
            WORKSPACE
          </span>
          <h1 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.2rem)', fontWeight: 700 }}>
            Client Request Input
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '6px', maxWidth: '640px' }}>
            Paste a raw client email, chat thread, or inquiry. BriefReady extracts candidate
            requirements and runs backend Proof Lock verification.
          </p>
        </motion.div>

        <motion.form
          onSubmit={handleAnalyze}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.06 }}
          className="glass-panel"
          style={{ padding: '26px' }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '12px',
            }}
          >
            <label
              htmlFor="client-message-input"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 600,
                fontSize: '0.94rem',
              }}
            >
              <FileText size={16} style={{ color: 'var(--accent-lavender)' }} aria-hidden="true" />
              Original Client Message
            </label>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleLoadSample}
                disabled={isLoading}
              >
                <Sparkles size={14} aria-hidden="true" />
                Load sample message
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClear}
                disabled={isLoading || message.length === 0}
              >
                <Trash2 size={14} aria-hidden="true" />
                Clear
              </button>
            </div>
          </div>

          <textarea
            id="client-message-input"
            className="textarea"
            rows={11}
            maxLength={MAX_CHARS}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste an email, Slack message, or project inquiry here..."
            disabled={isLoading}
            aria-describedby="workspace-char-count workspace-privacy-note"
          />

          <div
            style={{
              height: '2px',
              width: '100%',
              background: 'rgba(255, 255, 255, 0.06)',
              borderRadius: 'var(--radius-pill)',
              overflow: 'hidden',
              marginTop: '12px',
            }}
          >
            <motion.div
              animate={{ width: `${Math.min((message.length / MAX_CHARS) * 100, 100)}%` }}
              transition={{ duration: 0.2 }}
              style={{
                height: '100%',
                background: trimmedLength >= 10 ? 'var(--accent-violet)' : 'var(--status-unclear)',
              }}
            />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginTop: '12px',
            }}
          >
            <span
              id="workspace-char-count"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-muted)' }}
            >
              {message.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
              {trimmedLength > 0 && trimmedLength < 10 && ' · minimum 10 chars'}
            </span>

            <button type="submit" className="btn btn-primary" disabled={!isReady}>
              {isLoading ? 'Analyzing...' : 'Analyze Request'}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>

          <div
            id="workspace-privacy-note"
            className="surface-panel"
            style={{
              marginTop: '18px',
              padding: '13px 15px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '0.835rem',
              color: 'var(--text-secondary)',
            }}
          >
            <ShieldAlert
              size={16}
              style={{ color: 'var(--accent-lavender)', flexShrink: 0, marginTop: '2px' }}
              aria-hidden="true"
            />
            <span>
              <strong style={{ color: 'var(--text-main)' }}>Privacy &amp; Proof Lock notice:</strong>{' '}
              Your message is sent to the configured AI provider via the FastAPI backend for candidate
              extraction. Only quotes independently verified by the backend can be marked Confirmed.
            </span>
          </div>
        </motion.form>

        <AnimatePresence mode="wait">
          {isLoading && (
            <motion.div
              key="loading"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              style={{ marginTop: '20px' }}
            >
              <LoadingState />
            </motion.div>
          )}

          {error && !isLoading && (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              style={{ marginTop: '20px' }}
            >
              <ErrorState
                title={error.title}
                message={error.message}
                onRetry={error.canRetry ? handleAnalyze : undefined}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
