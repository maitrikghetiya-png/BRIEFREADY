/**
 * Maps API errors (especially 401, 403, 429, and 503) to safe, user-facing
 * messages without exposing raw server exceptions or proof tokens.
 */

function formatRetryAfterMessage(retryAfter) {
  if (typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
    const rounded = Math.ceil(retryAfter);
    return `Please wait ${rounded} second${rounded === 1 ? '' : 's'} before trying again.`;
  }
  if (typeof retryAfter === 'string' && retryAfter.trim().length > 0) {
    const trimmed = retryAfter.trim();
    if (/^\d+$/.test(trimmed)) {
      const seconds = Number(trimmed);
      if (seconds > 0) {
        return `Please wait ${seconds} second${seconds === 1 ? '' : 's'} before trying again.`;
      }
    } else {
      return `Please wait until ${trimmed} before trying again.`;
    }
  }
  return 'Please wait a moment before trying again.';
}

export function formatApiError(error, { context = 'analyze' } = {}) {
  const status = typeof error?.status === 'number' ? error.status : null;
  const retryAfter = error?.retryAfter ?? null;

  if (status === 401) {
    return {
      status: 401,
      retryAfter: null,
      title: 'Verification required',
      message:
        'Your analysis proof token is missing or has expired. Please rerun the analysis from the Workspace to generate a fresh verified snapshot.',
      canRetry: false,
      requiresReanalyze: true,
    };
  }

  if (status === 403) {
    return {
      status: 403,
      retryAfter: null,
      title: 'Evidence integrity check failed',
      message:
        'The proof token or original evidence snapshot could not be verified. Please rerun the analysis from the Workspace before checking this reply.',
      canRetry: false,
      requiresReanalyze: true,
    };
  }

  if (status === 429) {
    return {
      status: 429,
      retryAfter,
      title: 'Too many requests',
      message: `You have reached the rate limit. ${formatRetryAfterMessage(retryAfter)}`,
      canRetry: true,
      requiresReanalyze: false,
    };
  }

  if (status === 503) {
    return {
      status: 503,
      retryAfter,
      title: 'Service temporarily unavailable',
      message:
        'The verification service is temporarily unavailable. Please try again in a few moments.',
      canRetry: true,
      requiresReanalyze: false,
    };
  }

  if (status === 413) {
    return {
      status: 413,
      retryAfter: null,
      title: 'Message too large',
      message: 'The submitted text exceeds the maximum allowed size. Please shorten it and try again.',
      canRetry: false,
      requiresReanalyze: false,
    };
  }

  if (status === 422) {
    return {
      status: 422,
      retryAfter: null,
      title: 'Invalid request',
      message:
        context === 'reply-resolve'
          ? 'Please provide a valid client reply and rerun analysis if the request persists.'
          : 'Please enter a valid client message (at least 10 characters) and try again.',
      canRetry: false,
      requiresReanalyze: false,
    };
  }

  if (status === 0) {
    return {
      status: 0,
      retryAfter: null,
      title: 'Unable to reach the backend',
      message: 'Unable to connect to the BriefReady backend. Please check your connection and try again.',
      canRetry: true,
      requiresReanalyze: false,
    };
  }

  if (status !== null && status >= 500) {
    return {
      status,
      retryAfter: null,
      title: 'Service error',
      message: 'The verification service encountered an unexpected error. Please try again later.',
      canRetry: true,
      requiresReanalyze: false,
    };
  }

  return {
    status,
    retryAfter: null,
    title: context === 'reply-resolve' ? 'Could not check client reply' : 'Could not analyze client message',
    message:
      context === 'reply-resolve'
        ? 'Could not process the client reply. Please try again.'
        : 'Failed to analyze the client message. Please try again.',
    canRetry: true,
    requiresReanalyze: false,
  };
}
