import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, formatApiError } from '../services/api.js';

test('formatApiError distinguishes 401, 403, 429 (with Retry-After), and 503', () => {
  const err401 = formatApiError(new ApiError('Missing', { status: 401 }));
  assert.equal(err401.status, 401);
  assert.equal(err401.canRetry, false);
  assert.equal(err401.needsReanalysis, true);
  assert.match(err401.message, /rerun analysis/i);

  const err403 = formatApiError(new ApiError('Invalid signature', { status: 403 }));
  assert.equal(err403.status, 403);
  assert.equal(err403.canRetry, false);
  assert.equal(err403.needsReanalysis, true);

  const err429 = formatApiError(
    new ApiError('Rate limited', { status: 429, retryAfter: '45' })
  );
  assert.equal(err429.status, 429);
  assert.equal(err429.canRetry, true);
  assert.match(err429.message, /45 seconds/);

  const err503 = formatApiError(new ApiError('Unavailable', { status: 503 }));
  assert.equal(err503.status, 503);
  assert.equal(err503.canRetry, true);
  assert.match(err503.message, /temporarily unavailable/i);
});

test('local fallback analyzeClientMessage returns proofToken: null and requirements', async () => {
  const { analyzeClientMessage, resolveClientReply } = await import('../services/api.js');
  const analysis = await analyzeClientMessage(
    'We need a modern website with Stripe booking before next month.'
  );
  assert.ok(analysis.analysis_id);
  assert.ok(Array.isArray(analysis.requirements));
  assert.equal(analysis.proofToken, null);

  const reply = await resolveClientReply({
    analysisId: analysis.analysis_id,
    originalMessage: 'We need a modern website with Stripe booking before next month.',
    replyMessage: 'Launch date is May 10 and budget is $3,500.',
    requirements: analysis.requirements,
    proofToken: analysis.proofToken,
  });
  assert.ok(Array.isArray(reply.resolutions));
});
