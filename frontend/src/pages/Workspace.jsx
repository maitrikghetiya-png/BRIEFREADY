import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, Trash2, ArrowRight, ShieldAlert, FileText } from 'lucide-react';
import { analyzeClientMessage } from '../services/api';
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
      setError(err.message || 'Failed to analyse the client message.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="page-shell" style={{ position: 'relative', overflow: 'hidden' }}>
      {/* Ambient Animated Background Orb */}
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, 24, -18, 0], y: [0, -16, 14, 0], scale: [1, 1.08, 0.96, 1] }}
        transition={{ repeat: Infinity, duration: 13, ease: 'easeInOut' }}
        style={{
          position: 'absolute',
          top: '-60px',
          right: '8%',
          width: '320px',
          height: '320px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(99,91,255,0.11) 0%, rgba(99,91,255,0) 70%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      <div className="container" style={{ maxWidth: '880px', position: 'relative', zIndex: 1 }}>
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          style={{ marginBottom: '22px' }}
        >
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
            Client Request Workspace
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '6px' }}>
            Paste the client&apos;s raw message below. BriefReady will extract candidate
            requirements and run backend Proof Lock verification.
          </p>

          {/* Animated 3-stage pipeline strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              marginTop: '14px',
            }}
          >
            {['1. Paste Message', '2. AI Candidate Extraction', '3. Backend Proof Lock'].map(
              (stage, i) => (
                <motion.span
                  key={stage}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.08 }}
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-pill)',
                    background: i === 0 ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
                    color: i === 0 ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: `1px solid ${i === 0 ? 'var(--accent-primary-border)' : 'var(--border-color)'}`,
                  }}
                >
                  {stage}
                </motion.span>
              )
            )}
          </div>
        </motion.div>

        <motion.form
          onSubmit={handleAnalyze}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.06 }}
          className="card"
          style={{ padding: '24px' }}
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
                gap: '7px',
                fontWeight: 700,
                fontSize: '0.95rem',
              }}
            >
              <FileText size={16} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
              Original Client Message
            </label>

            <div style={{ display: 'flex', gap: '8px' }}>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="btn btn-secondary btn-sm"
                onClick={handleLoadSample}
                disabled={isLoading}
              >
                <Sparkles size={14} aria-hidden="true" />
                Load sample message
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="btn btn-ghost btn-sm"
                onClick={handleClear}
                disabled={isLoading || message.length === 0}
              >
                <Trash2 size={14} aria-hidden="true" />
                Clear
              </motion.button>
            </div>
          </div>

          <textarea
            id="client-message-input"
            className="textarea"
            rows={10}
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
              height: '3px',
              width: '100%',
              background: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-pill)',
              overflow: 'hidden',
              marginTop: '10px',
            }}
          >
            <motion.div
              animate={{ width: `${Math.min((message.length / MAX_CHARS) * 100, 100)}%` }}
              transition={{ duration: 0.2 }}
              style={{
                height: '100%',
                background: trimmedLength >= 10 ? 'var(--accent-primary)' : 'var(--status-unclear)',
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
              marginTop: '10px',
            }}
          >
            <span
              id="workspace-char-count"
              style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}
            >
              {message.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
              {trimmedLength > 0 && trimmedLength < 10 && ' (enter at least 10 characters)'}
            </span>

            <motion.button
              type="submit"
              whileHover={isReady ? { y: -1, scale: 1.02 } : undefined}
              whileTap={isReady ? { scale: 0.97 } : undefined}
              className="btn btn-primary"
              disabled={!isReady}
            >
              {isLoading ? 'Analysing...' : 'Analyse Request'}
              <ArrowRight size={16} aria-hidden="true" />
            </motion.button>
          </div>

          <div
            id="workspace-privacy-note"
            style={{
              marginTop: '16px',
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-page)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '0.835rem',
              color: 'var(--text-secondary)',
            }}
          >
            <ShieldAlert
              size={16}
              style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: '2px' }}
              aria-hidden="true"
            />
            <span>
              <strong>Privacy &amp; Proof Lock notice:</strong> Your text is sent to the
              FastAPI backend and AI provider for candidate extraction. Only quotes
              independently verified by the backend can be marked Confirmed.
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
              <ErrorState message={error} onRetry={handleAnalyze} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
