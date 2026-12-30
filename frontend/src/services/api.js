const API_BASE_URL = (import.meta.env?.VITE_API_URL || '').trim().replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, { status = null, body = null, retryAfter = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    this.retryAfter = retryAfter;
  }
}

export function formatApiError(err, fallback = 'An unexpected error occurred.') {
  const status = err instanceof ApiError ? err.status : null;
  const retryAfter = err instanceof ApiError ? err.retryAfter : null;

  if (status === 401) {
    return {
      status,
      title: 'Session proof expired or missing',
      message:
        'Your Proof Lock token is missing or expired. Please rerun analysis in the Workspace before resolving this reply.',
      canRetry: false,
      needsReanalysis: true,
    };
  }

  if (status === 403) {
    return {
      status,
      title: 'Proof verification failed',
      message:
        'The backend rejected the request due to a proof verification or integrity check failure. Please rerun analysis rather than modifying requirements.',
      canRetry: false,
      needsReanalysis: true,
    };
  }

  if (status === 429) {
    const retryNote = retryAfter
      ? ` Please wait ${/^\d+$/.test(retryAfter) ? `${retryAfter} seconds` : retryAfter} before trying again.`
      : ' Please wait a moment before trying again.';
    return {
      status,
      title: 'Rate limit reached',
      message: `Too many requests were sent to the verification service.${retryNote}`,
      canRetry: true,
      needsReanalysis: false,
    };
  }

  if (status === 503) {
    return {
      status,
      title: 'Verification service temporarily unavailable',
      message:
        'The backend verification service is temporarily unavailable. Please try again in a few moments.',
      canRetry: true,
      needsReanalysis: false,
    };
  }

  if (status === 0) {
    return {
      status,
      title: 'Unable to reach verification service',
      message:
        'Could not connect to the BriefReady backend. Please check your connection and try again.',
      canRetry: true,
      needsReanalysis: false,
    };
  }

  return {
    status,
    title: 'Request could not be completed',
    message: err instanceof ApiError && err.message ? err.message : fallback,
    canRetry: true,
    needsReanalysis: false,
  };
}

function getSafeErrorMessage(status, data) {
  if (status === 401) {
    return 'Proof token is missing or expired. Please rerun analysis before resolving the reply.';
  }
  if (status === 403) {
    return 'Proof verification or integrity check failed.';
  }
  if (status === 429) {
    return 'Too many requests. Rate limit reached.';
  }
  if (status === 503) {
    return 'Verification service is temporarily unavailable. Please try again later.';
  }
  if (typeof data?.detail === 'string' && data.detail.length <= 200) {
    return data.detail;
  }
  if (typeof data?.message === 'string' && data.message.length <= 200) {
    return data.message;
  }
  return `Request failed with status ${status}`;
}

async function requestWithMeta(path, options = {}) {
  const { headers: customHeaders = {}, ...fetchOptions } = options;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers: {
        ...customHeaders,
        'Content-Type': 'application/json',
      },
    });
  } catch {
    throw new ApiError(
      'Unable to connect to the BriefReady verification service. Please check your connection and try again.',
      { status: 0 }
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const retryAfter = response.headers.get('Retry-After');
    throw new ApiError(getSafeErrorMessage(response.status, data), {
      status: response.status,
      body: data,
      retryAfter: retryAfter ? retryAfter.trim() : null,
    });
  }

  return { data, headers: response.headers };
}

/**
 * Verifies that a candidate quote exists verbatim inside the source text (Proof Lock).
 */
function verifyQuoteInText(sourceText, quote) {
  if (!sourceText || !quote) return false;
  const normalizedSource = sourceText.toLowerCase();
  const normalizedQuote = quote.trim().toLowerCase();
  return normalizedQuote.length >= 4 && normalizedSource.includes(normalizedQuote);
}

/**
 * Splits source text into trimmed sentences/clauses for exact substring extraction.
 */
function splitLinesAndSentences(text) {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function findMatchingQuote(sourceText, pattern) {
  const sentences = splitLinesAndSentences(sourceText);
  const match = sentences.find((sentence) => pattern.test(sentence));
  return match || '';
}

const REQUIREMENT_RULES = [
  {
    id: 'req_pages',
    name: 'Core pages & structure',
    pattern: /\b(homepage|home page|page|pages|schedule|landing page|screen|dashboard|site|website)\b/i,
    unclearPattern: /\b(maybe|probably|might|tbd|figure out|figuring out|not sure)\b/i,
    impact: ['scope'],
    question: 'Which exact pages or screens must be included in launch v1?',
  },
  {
    id: 'req_booking_payments',
    name: 'Booking & payment integration',
    pattern: /\b(book|booking|stripe|paypal|checkout|payment|pay|mindbody|ecommerce|e-commerce|cart)\b/i,
    unclearPattern: /\b(maybe|not sure|option|tbd|considering|might)\b/i,
    impact: ['cost', 'scope'],
    question: 'Should checkout use a custom Stripe flow or embed an existing booking platform?',
  },
  {
    id: 'req_responsive',
    name: 'Mobile responsiveness',
    pattern: /\b(mobile|responsive|phone|phones|tablet|ios|android)\b/i,
    unclearPattern: /\b(maybe|not sure|later)\b/i,
    impact: ['scope', 'timeline'],
    question: 'Are mobile-specific flows required beyond a standard responsive layout?',
  },
  {
    id: 'req_branding',
    name: 'Brand assets & design direction',
    pattern: /\b(logo|brand|branding|colors|colour|palette|style|design|modern|theme)\b/i,
    unclearPattern: /\b(modern|clean|nice|cool|fresh|figuring out|not sure)\b/i,
    impact: ['scope'],
    question: 'Can you share final brand guidelines, fonts, and reference sites you like?',
  },
  {
    id: 'req_content',
    name: 'Copy & visual content',
    pattern: /\b(copy|photo|photos|images|video|content|text|writing|photography)\b/i,
    unclearPattern: /\b(still figuring|figuring out|not sure|tbd|maybe|later|draft)\b/i,
    impact: ['timeline', 'scope'],
    question: 'Who will provide final copy and photos, and by what date will they be ready?',
  },
  {
    id: 'req_deadline',
    name: 'Launch deadline & timeline',
    pattern: /\b(deadline|launch|quickly|asap|next month|week|weeks|month|by\s+[a-z]+\s+\d+|\d{1,2}\/\d{1,2}|may\s+\d+|april\s+\d+|june\s+\d+)\b/i,
    unclearPattern: /\b(quickly|soon|asap|ideally|next month|roughly|around|maybe|flexible)\b/i,
    impact: ['timeline', 'cost'],
    question: 'What is the exact target go-live date and any hard external event milestone?',
  },
  {
    id: 'req_budget',
    name: 'Budget range or cap',
    pattern: /(\$[\d,]+|budget|price|pricing|cost|reasonable|cheap|affordable|spend|capped)/i,
    unclearPattern: /\b(reasonable|affordable|tight|small|low|flexible|not sure|tbd|open)\b/i,
    impact: ['cost', 'scope'],
    question: 'What is your confirmed maximum budget or target investment range?',
  },
  {
    id: 'req_hosting',
    name: 'Hosting & ongoing maintenance',
    pattern: /\b(hosting|host|maintenance|support|domain|server|deploy|deployment|retainer)\b/i,
    unclearPattern: /\b(not sure|tbd|maybe|later|yet|don't know|unsure)\b/i,
    impact: ['cost', 'scope'],
    question: 'Who will own hosting setup and ongoing post-launch maintenance?',
  },
];

const EXACT_DATE_REGEX = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}/i;
const EXACT_BUDGET_REGEX = /(\$|€|£)\s?\d[\d,]*/;

function localAnalyzeClientMessage(message) {
  const requirements = [];

  for (const rule of REQUIREMENT_RULES) {
    const quote = findMatchingQuote(message, rule.pattern);
    const verified = verifyQuoteInText(message, quote);

    if (!quote) {
      if (rule.id === 'req_deadline' || rule.id === 'req_budget' || rule.id === 'req_hosting') {
        requirements.push({
          id: rule.id,
          name: rule.name,
          status: 'missing',
          quote: '',
          quote_verified: false,
          question: rule.question,
          impact: rule.impact,
        });
      }
      continue;
    }

    let status = 'confirmed';
    if (rule.id === 'req_deadline' && !EXACT_DATE_REGEX.test(quote)) {
      status = 'unclear';
    } else if (rule.id === 'req_budget' && !EXACT_BUDGET_REGEX.test(quote)) {
      status = 'unclear';
    } else if (rule.unclearPattern.test(quote)) {
      status = 'unclear';
    }

    if (status === 'confirmed' && !verified) {
      status = 'unclear';
    }

    requirements.push({
      id: rule.id,
      name: rule.name,
      status,
      quote,
      quote_verified: verified,
      question: status === 'confirmed' ? '' : rule.question,
      impact: rule.impact,
    });
  }

  if (requirements.length === 0) {
    const firstSentence = splitLinesAndSentences(message)[0] || '';
    const verified = verifyQuoteInText(message, firstSentence);
    requirements.push({
      id: 'req_general_scope',
      name: 'Requested deliverable scope',
      status: verified ? 'unclear' : 'missing',
      quote: firstSentence,
      quote_verified: verified,
      question: 'Can you list the exact deliverables, deadline, and budget for this project?',
      impact: ['scope', 'timeline', 'cost'],
    });
  }

  return {
    analysis_id: `local_${Date.now()}`,
    requirements,
    proofToken: null,
  };
}

function localResolveClientReply({ originalMessage, replyMessage, requirements = [] }) {
  const replyLines = splitLinesAndSentences(replyMessage);
  const resolutions = [];

  for (const req of requirements) {
    if (req.status === 'confirmed' && !/instead|replace|change|actually|no longer|switch/i.test(replyMessage)) {
      continue;
    }

    let matchedLine = '';
    let contradiction = false;
    let contradictionReason = '';
    let proposedStatus = 'unclear';

    if (req.id === 'req_deadline') {
      matchedLine = replyLines.find((l) => EXACT_DATE_REGEX.test(l) || /\b(launch|live|deadline|date|by)\b/i.test(l)) || '';
      if (matchedLine && EXACT_DATE_REGEX.test(matchedLine)) {
        proposedStatus = 'confirmed';
      }
    } else if (req.id === 'req_budget') {
      matchedLine = replyLines.find((l) => EXACT_BUDGET_REGEX.test(l) || /\bbudget|capped|total\b/i.test(l)) || '';
      if (matchedLine && EXACT_BUDGET_REGEX.test(matchedLine)) {
        proposedStatus = 'confirmed';
      }
    } else if (req.id === 'req_booking_payments') {
      matchedLine = replyLines.find((l) => /\b(book|booking|stripe|mindbody|checkout|payment|embed)\b/i.test(l)) || '';
      if (matchedLine) {
        const hadStripe = /\bstripe\b/i.test(originalMessage || req.quote || '');
        const switchesAway = /\b(instead|switch|replace|mindbody|embed)\b/i.test(matchedLine) && hadStripe;
        if (switchesAway) {
          contradiction = true;
          contradictionReason =
            'Original message requested Stripe payments, while the reply proposes embedding an alternative platform instead.';
          proposedStatus = 'unclear';
        } else {
          proposedStatus = 'confirmed';
        }
      }
    } else if (req.id === 'req_content') {
      matchedLine = replyLines.find((l) => /\b(copy|photo|photos|images|content|assets)\b/i.test(l)) || '';
      if (matchedLine) {
        proposedStatus = EXACT_DATE_REGEX.test(matchedLine) || /\bwill provide\b/i.test(matchedLine)
          ? 'confirmed'
          : 'unclear';
      }
    } else if (req.id === 'req_hosting') {
      matchedLine = replyLines.find((l) => /\b(hosting|host|maintenance|domain|support)\b/i.test(l)) || '';
      if (matchedLine) {
        proposedStatus = /\b(we will|we'll|you will|include|manage)\b/i.test(matchedLine)
          ? 'confirmed'
          : 'unclear';
      }
    } else {
      const words = req.name
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 3);
      matchedLine = replyLines.find((l) => words.some((w) => l.toLowerCase().includes(w))) || '';
      if (matchedLine) {
        proposedStatus = 'confirmed';
      }
    }

    if (!matchedLine) continue;

    const quoteVerified = verifyQuoteInText(replyMessage, matchedLine);
    if (proposedStatus === 'confirmed' && !quoteVerified) {
      proposedStatus = 'unclear';
    }

    resolutions.push({
      requirement_id: req.id,
      requirement_name: req.name,
      proposed_status: proposedStatus,
      old_quote: req.quote || '',
      new_quote: matchedLine,
      quote_verified: quoteVerified,
      contradiction,
      contradiction_reason: contradictionReason,
    });
  }

  return { resolutions };
}

/**
 * Sends the original client message to FastAPI and captures the X-BriefReady-Proof header.
 * Contract: POST /api/analyze { message } -> { analysis_id, requirements: [...] } + X-BriefReady-Proof header
 */
export async function analyzeClientMessage(message) {
  if (!API_BASE_URL) {
    return localAnalyzeClientMessage(message);
  }
  const { data, headers } = await requestWithMeta('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({ message }),
  });

  const proofToken = headers.get('X-BriefReady-Proof') || null;
  return {
    ...data,
    proofToken,
  };
}

/**
 * Sends a client follow-up reply against the signed requirements snapshot with X-BriefReady-Proof.
 * Contract: POST /api/reply-resolve { analysis_id, original_message, reply_message, requirements }
 */
export async function resolveClientReply({
  analysisId,
  originalMessage,
  replyMessage,
  requirements,
  proofToken,
}) {
  if (!API_BASE_URL) {
    return localResolveClientReply({ originalMessage, replyMessage, requirements });
  }

  const headers = proofToken ? { 'X-BriefReady-Proof': proofToken } : {};

  const { data } = await requestWithMeta('/api/reply-resolve', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      analysis_id: analysisId,
      original_message: originalMessage,
      reply_message: replyMessage,
      requirements,
    }),
  });

  return data;
}
