import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ApiError,
  PROOF_HEADER_NAME,
  analyzeClientMessage,
  isBackendConfigured,
  mergeRequestHeaders,
  resolveClientReply,
} from '../api.js';
import {
  appendCustomItem,
  applyResolutionToMutableRequirements,
  applyStatusUpdate,
  buildProofAnalysisState,
  buildReplyResolvePayload,
  createEmptyProofState,
} from '../proofState.js';
import { formatApiError } from '../errorMessages.js';

function makeJsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    async json() {
      return body;
    },
  };
}

describe('Proof token API service handoff', () => {
  it('captures X-BriefReady-Proof from POST /api/analyze alongside response contract', async () => {
    const sampleToken = 'signed-payload.hmac-signature';
    const capturedCalls = [];
    const mockFetch = async (url, init) => {
      capturedCalls.push({ url, init });
      return makeJsonResponse(
        {
          analysis_id: 'an_123',
          requirements: [
            {
              id: 'req_1',
              name: 'Launch deadline',
              status: 'unclear',
              quote: 'Launch soon',
              quote_verified: true,
              question: 'Exact date?',
              impact: ['timeline'],
              source: 'original_message',
            },
          ],
        },
        {
          status: 200,
          headers: { 'x-briefready-proof': `  ${sampleToken}  ` },
        }
      );
    };

    const result = await analyzeClientMessage('We want to launch soon.', {
      baseUrl: 'https://api.briefready.test/',
      fetchImpl: mockFetch,
    });

    assert.equal(capturedCalls.length, 1);
    assert.equal(capturedCalls[0].url, 'https://api.briefready.test/api/analyze');
    assert.equal(capturedCalls[0].init.method, 'POST');
    assert.equal(capturedCalls[0].init.headers['content-type'], 'application/json');
    assert.equal(result.analysis_id, 'an_123');
    assert.equal(result.requirements.length, 1);
    assert.equal(result.proofToken, sampleToken);
  });

  it('returns proofToken: null when backend omits X-BriefReady-Proof header', async () => {
    const mockFetch = async () =>
      makeJsonResponse({ analysis_id: 'an_456', requirements: [] }, { status: 200 });

    const result = await analyzeClientMessage('Build a marketing site.', {
      baseUrl: 'https://api.briefready.test',
      fetchImpl: mockFetch,
    });

    assert.equal(result.analysis_id, 'an_456');
    assert.equal(result.proofToken, null);
  });

  it('forwards X-BriefReady-Proof and preserves Content-Type on POST /api/reply-resolve', async () => {
    const sampleToken = 'proof-abc.sig-xyz';
    const reqSnapshot = [
      {
        id: 'req_1',
        name: 'Budget',
        status: 'unclear',
        quote: 'Flexible budget',
        quote_verified: true,
        question: 'What budget?',
        impact: ['cost'],
        source: 'original_message',
      },
    ];
    let captured;
    const mockFetch = async (url, init) => {
      captured = { url, init };
      return makeJsonResponse({ resolutions: [] }, { status: 200 });
    };

    const data = await resolveClientReply(
      {
        analysisId: 'an_123',
        originalMessage: 'Flexible budget.',
        replyMessage: 'Budget is $5,000.',
        requirements: reqSnapshot,
        proofToken: sampleToken,
      },
      { baseUrl: 'https://api.briefready.test', fetchImpl: mockFetch }
    );

    assert.deepEqual(data, { resolutions: [] });
    assert.equal(captured.url, 'https://api.briefready.test/api/reply-resolve');
    assert.equal(captured.init.headers['content-type'], 'application/json');
    assert.equal(captured.init.headers['x-briefready-proof'], sampleToken);
    assert.deepEqual(JSON.parse(captured.init.body), {
      analysis_id: 'an_123',
      original_message: 'Flexible budget.',
      reply_message: 'Budget is $5,000.',
      requirements: reqSnapshot,
    });
  });

  it('omits X-BriefReady-Proof header when proofToken is missing or blank', async () => {
    let captured;
    const mockFetch = async (_url, init) => {
      captured = init;
      return makeJsonResponse({ detail: 'Missing evidence proof token.' }, { status: 401 });
    };

    await assert.rejects(
      () =>
        resolveClientReply(
          {
            analysisId: 'an_123',
            originalMessage: 'Hello client message',
            replyMessage: 'Follow up reply',
            requirements: [],
            proofToken: '   ',
          },
          { baseUrl: 'https://api.briefready.test', fetchImpl: mockFetch }
        ),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 401);
        assert.deepEqual(err.body, { detail: 'Missing evidence proof token.' });
        return true;
      }
    );

    assert.equal(captured.headers['content-type'], 'application/json');
    assert.equal(captured.headers['x-briefready-proof'], undefined);
  });

  it('merges custom headers case-insensitively without dropping Content-Type', () => {
    const fromObject = mergeRequestHeaders(
      { 'Content-Type': 'application/json' },
      { [PROOF_HEADER_NAME]: 'tok_1' }
    );
    assert.equal(fromObject['content-type'], 'application/json');
    assert.equal(fromObject['x-briefready-proof'], 'tok_1');

    const fromHeaders = mergeRequestHeaders(
      { 'Content-Type': 'application/json' },
      new Headers({ 'X-Request-ID': 'req_99' })
    );
    assert.equal(fromHeaders['content-type'], 'application/json');
    assert.equal(fromHeaders['x-request-id'], 'req_99');

    const fromArray = mergeRequestHeaders(
      { 'Content-Type': 'application/json' },
      [['X-Custom', 'value']]
    );
    assert.equal(fromArray['content-type'], 'application/json');
    assert.equal(fromArray['x-custom'], 'value');
  });

  it('populates ApiError with status, body, and parsed Retry-After header', async () => {
    const mock429 = async () =>
      makeJsonResponse(
        { detail: 'Rate limit exceeded.' },
        { status: 429, headers: { 'Retry-After': '45' } }
      );

    await assert.rejects(
      () => analyzeClientMessage('Test message body.', { baseUrl: 'https://api.test', fetchImpl: mock429 }),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 429);
        assert.equal(err.retryAfter, 45);
        assert.deepEqual(err.body, { detail: 'Rate limit exceeded.' });
        return true;
      }
    );

    const mockHttpDate = async () =>
      makeJsonResponse(
        { detail: 'Unavailable' },
        { status: 503, headers: { 'Retry-After': 'Wed, 30 Dec 2026 12:00:00 GMT' } }
      );

    await assert.rejects(
      () => analyzeClientMessage('Test message body.', { baseUrl: 'https://api.test', fetchImpl: mockHttpDate }),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 503);
        assert.equal(err.retryAfter, 'Wed, 30 Dec 2026 12:00:00 GMT');
        return true;
      }
    );
  });

  it('never logs proof tokens during analyze or reply-resolve', async () => {
    const secretToken = 'super-secret-proof-token.hmac-sig-12345';
    const logged = [];
    const origLog = console.log;
    const origWarn = console.warn;
    const origError = console.error;
    console.log = (...args) => logged.push(args.join(' '));
    console.warn = (...args) => logged.push(args.join(' '));
    console.error = (...args) => logged.push(args.join(' '));
    try {
      await analyzeClientMessage('Need a website by June 15.', {
        baseUrl: 'https://api.test',
        fetchImpl: async () =>
          makeJsonResponse(
            { analysis_id: 'a1', requirements: [] },
            { status: 200, headers: { [PROOF_HEADER_NAME]: secretToken } }
          ),
      });
      await resolveClientReply(
        {
          analysisId: 'a1',
          originalMessage: 'Need a website by June 15.',
          replyMessage: 'Confirmed.',
          requirements: [],
          proofToken: secretToken,
        },
        {
          baseUrl: 'https://api.test',
          fetchImpl: async () => makeJsonResponse({ detail: 'Invalid token' }, { status: 403 }),
        }
      ).catch(() => {});
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      console.error = origError;
    }
    assert.equal(logged.some((line) => line.includes(secretToken)), false);
  });

  it('reports backend configuration status cleanly and keeps offline stub proofToken null', async () => {
    assert.equal(isBackendConfigured(''), false);
    assert.equal(isBackendConfigured('   '), false);
    assert.equal(isBackendConfigured('https://api.briefready.test'), true);

    const stubResult = await analyzeClientMessage('We need a landing page and Stripe checkout.', {
      baseUrl: '',
    });
    assert.equal(stubResult.proofToken, null);
    assert.ok(Array.isArray(stubResult.requirements));
  });
});

describe('Immutable signedRequirements snapshot and state isolation', () => {
  const baseResult = {
    analysis_id: 'an_snap_1',
    proofToken: 'tok_snap_1.sig',
    requirements: [
      {
        id: 'req_budget',
        name: 'Budget',
        status: 'unclear',
        quote: 'Budget is flexible',
        quote_verified: true,
        question: 'What budget?',
        impact: ['cost'],
        source: 'original_message',
      },
    ],
  };

  it('deep-clones and freezes signedRequirements separately from mutable requirements', () => {
    const state = buildProofAnalysisState('Budget is flexible.', baseResult);

    assert.equal(state.proofToken, 'tok_snap_1.sig');
    assert.equal(state.signedOriginalMessage, 'Budget is flexible.');
    assert.equal('proofToken' in state.analysis, false);
    assert.equal(Object.isFrozen(state.signedRequirements), true);
    assert.equal(Object.isFrozen(state.signedRequirements[0]), true);
    assert.equal(Object.isFrozen(state.signedRequirements[0].impact), true);

    assert.throws(() => {
      state.signedRequirements[0].quote = 'tampered';
    }, TypeError);

    // Mutating the original input object must not affect signedRequirements
    baseResult.requirements[0].impact.push('scope');
    assert.deepEqual(state.signedRequirements[0].impact, ['cost']);

    // Local edits update mutable requirements only
    const edited = applyStatusUpdate(state.requirements, 'req_budget', 'missing');
    assert.equal(edited[0].status, 'missing');
    assert.equal(state.signedRequirements[0].status, 'unclear');

    // Applying a reply resolution updates mutable requirements only
    const resolved = applyResolutionToMutableRequirements(edited, {
      requirement_id: 'req_budget',
      proposed_status: 'confirmed',
      quote_verified: true,
      new_quote: 'Budget is $5,000',
    });
    assert.equal(resolved[0].status, 'confirmed');
    assert.equal(resolved[0].source, 'reply_message');
    assert.equal(state.signedRequirements[0].status, 'unclear');
    assert.equal(state.signedRequirements[0].quote, 'Budget is flexible');
    assert.equal(state.signedRequirements[0].source, 'original_message');
  });

  it('keeps customItems isolated and excluded from reply-resolve payload', () => {
    const state = buildProofAnalysisState('Budget is flexible.', {
      ...baseResult,
      requirements: [
        {
          id: 'req_budget',
          name: 'Budget',
          status: 'unclear',
          quote: 'Budget is flexible',
          quote_verified: true,
          question: 'What budget?',
          impact: ['cost'],
          source: 'original_message',
        },
      ],
    });
    const nextCustom = appendCustomItem(state.customItems, 'Custom SEO audit', 'Added by user', () => 'user_1');
    assert.equal(nextCustom.length, 1);
    assert.equal(nextCustom[0].source, 'added_by_you');
    assert.equal(state.requirements.length, 1);
    assert.equal(state.signedRequirements.length, 1);

    const editedRequirements = applyStatusUpdate(state.requirements, 'req_budget', 'missing');
    const payload = buildReplyResolvePayload({
      analysis: state.analysis,
      signedOriginalMessage: state.signedOriginalMessage,
      originalMessage: 'locally mutated text',
      replyMessage: 'Confirmed $5,000.',
      signedRequirements: state.signedRequirements,
      proofToken: state.proofToken,
    });

    assert.notEqual(payload.requirements[0].status, editedRequirements[0].status);
    assert.equal(payload.requirements[0].status, 'unclear');
    assert.equal(payload.requirements.length, 1);
    assert.equal(payload.originalMessage, 'Budget is flexible.');
    assert.equal(payload.proofToken, 'tok_snap_1.sig');
  });

  it('resets all proof and analysis state in clearWorkspace and replaces old proof state on new analysis', () => {
    const first = buildProofAnalysisState('First client message.', baseResult);
    assert.equal(first.proofToken, 'tok_snap_1.sig');

    const second = buildProofAnalysisState('Second client message.', {
      analysis_id: 'an_snap_2',
      proofToken: 'tok_snap_2.sig',
      requirements: [],
    });
    assert.equal(second.analysis.analysis_id, 'an_snap_2');
    assert.equal(second.proofToken, 'tok_snap_2.sig');
    assert.equal(second.signedOriginalMessage, 'Second client message.');
    assert.deepEqual(second.signedRequirements, []);
    assert.deepEqual(second.customItems, []);
    assert.deepEqual(second.replyResolutions, []);

    const cleared = createEmptyProofState();
    assert.equal(cleared.originalMessage, '');
    assert.equal(cleared.signedOriginalMessage, '');
    assert.equal(cleared.analysis, null);
    assert.equal(cleared.proofToken, null);
    assert.deepEqual(cleared.signedRequirements, []);
    assert.equal(Object.isFrozen(cleared.signedRequirements), true);
    assert.deepEqual(cleared.requirements, []);
    assert.deepEqual(cleared.customItems, []);
    assert.deepEqual(cleared.replyResolutions, []);
  });
});

describe('Distinct 401, 403, 429, and 503 error formatting', () => {
  it('handles 401 by requiring analysis rerun', () => {
    const err = formatApiError(new ApiError('Missing token', { status: 401 }), { context: 'reply-resolve' });
    assert.equal(err.status, 401);
    assert.equal(err.requiresReanalyze, true);
    assert.equal(err.canRetry, false);
    assert.match(err.message, /rerun the analysis/i);
  });

  it('handles 403 by explaining proof verification/integrity failure', () => {
    const err = formatApiError(new ApiError('Traceback: secret', { status: 403 }), { context: 'reply-resolve' });
    assert.equal(err.status, 403);
    assert.equal(err.requiresReanalyze, true);
    assert.equal(err.canRetry, false);
    assert.match(err.message, /proof token or original evidence snapshot could not be verified/i);
    assert.equal(err.message.includes('Traceback'), false);
  });

  it('handles 429 with Retry-After seconds, singular second, HTTP-date, and missing header', () => {
    const withSeconds = formatApiError(new ApiError('Rate limit', { status: 429, retryAfter: 30 }));
    assert.equal(withSeconds.status, 429);
    assert.equal(withSeconds.canRetry, true);
    assert.match(withSeconds.message, /30 seconds/);

    const withOne = formatApiError(new ApiError('Rate limit', { status: 429, retryAfter: 1 }));
    assert.match(withOne.message, /1 second\b/);

    const withDate = formatApiError(new ApiError('Rate limit', { status: 429, retryAfter: 'Wed, 30 Dec 2026 12:00:00 GMT' }));
    assert.match(withDate.message, /Wed, 30 Dec 2026 12:00:00 GMT/);

    const withoutHeader = formatApiError(new ApiError('Rate limit', { status: 429, retryAfter: null }));
    assert.match(withoutHeader.message, /wait a moment/i);
  });

  it('handles 503 with safe temporary unavailability message and retry allowed', () => {
    const err = formatApiError(new ApiError('ConnectionError: redis://user:pass@host', { status: 503 }));
    assert.equal(err.status, 503);
    assert.equal(err.canRetry, true);
    assert.equal(err.requiresReanalyze, false);
    assert.match(err.message, /temporarily unavailable/i);
    assert.equal(err.message.includes('redis://'), false);
  });

  it('never exposes raw unexpected server exceptions', () => {
    const err = formatApiError(new ApiError('Internal KeyError: PROOF_SIGNING_SECRET', { status: 500 }));
    assert.equal(err.status, 500);
    assert.equal(err.message.includes('PROOF_SIGNING_SECRET'), false);
    assert.match(err.message, /unexpected error/i);
  });
});
