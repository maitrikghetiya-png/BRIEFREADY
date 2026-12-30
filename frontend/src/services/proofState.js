/**
 * Pure state helpers for preserving an immutable Proof Lock signed snapshot
 * separately from locally editable requirements and user-added custom items.
 */

export function normalizeProofToken(token) {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function deepClone(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item));
  }
  const cloned = {};
  for (const key of Object.keys(value)) {
    cloned[key] = deepClone(value[key]);
  }
  return cloned;
}

export function deepFreeze(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      deepFreeze(item);
    }
    return Object.freeze(value);
  }
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

export function createSignedSnapshot(requirements) {
  const list = Array.isArray(requirements) ? requirements : [];
  return deepFreeze(deepClone(list));
}

export function createEmptyProofState() {
  return {
    originalMessage: '',
    signedOriginalMessage: '',
    analysis: null,
    proofToken: null,
    signedRequirements: Object.freeze([]),
    requirements: [],
    customItems: [],
    replyResolutions: [],
  };
}

export function buildProofAnalysisState(message, result, explicitProofToken) {
  const safeMessage = typeof message === 'string' ? message : '';
  const rawRequirements = Array.isArray(result?.requirements) ? result.requirements : [];
  const token = normalizeProofToken(
    explicitProofToken !== undefined ? explicitProofToken : result?.proofToken
  );

  // Strip proofToken from the stored analysis metadata object so it lives solely in proofToken state.
  const analysisMetadata = result && typeof result === 'object'
    ? Object.keys(result).reduce((acc, key) => {
        if (key !== 'proofToken') {
          acc[key] = key === 'requirements' ? deepClone(rawRequirements) : deepClone(result[key]);
        }
        return acc;
      }, {})
    : null;

  return {
    originalMessage: safeMessage,
    signedOriginalMessage: safeMessage,
    analysis: analysisMetadata,
    proofToken: token,
    signedRequirements: createSignedSnapshot(rawRequirements),
    requirements: deepClone(rawRequirements),
    customItems: [],
    replyResolutions: [],
  };
}

export function applyStatusUpdate(requirements, reqId, nextStatus) {
  return (Array.isArray(requirements) ? requirements : []).map((req) => {
    if (req.id !== reqId) return req;
    if (nextStatus === 'confirmed' && req.quote_verified !== true) {
      return req;
    }
    return {
      ...req,
      status: nextStatus,
      user_reviewed: true,
    };
  });
}

export function appendCustomItem(customItems, name, notes = '', idFactory = () => `user_${Date.now()}`) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed) return Array.isArray(customItems) ? customItems : [];
  const safeNotes = typeof notes === 'string' ? notes.trim() : '';
  return [
    ...(Array.isArray(customItems) ? customItems : []),
    {
      id: idFactory(),
      name: trimmed,
      notes: safeNotes,
      status: 'added_by_you',
      source: 'added_by_you',
    },
  ];
}

export function applyResolutionToMutableRequirements(requirements, resolutionItem) {
  return (Array.isArray(requirements) ? requirements : []).map((req) => {
    if (req.id !== resolutionItem.requirement_id) return req;
    const nextStatus =
      resolutionItem.proposed_status === 'confirmed' && resolutionItem.quote_verified === true
        ? 'confirmed'
        : resolutionItem.proposed_status || 'unclear';
    return {
      ...req,
      status: nextStatus,
      quote: resolutionItem.new_quote || req.quote,
      quote_verified: resolutionItem.quote_verified ?? req.quote_verified,
      previous_quote: req.quote || null,
      source: 'reply_message',
      user_reviewed: true,
    };
  });
}

/**
 * Builds the /api/reply-resolve payload using ONLY the immutable signed snapshot
 * and original signed message (never locally edited requirements or customItems).
 */
export function buildReplyResolvePayload({
  analysis,
  signedOriginalMessage,
  originalMessage,
  replyMessage,
  signedRequirements,
  proofToken,
}) {
  return {
    analysisId: analysis?.analysis_id || '',
    originalMessage: signedOriginalMessage || originalMessage || '',
    replyMessage: typeof replyMessage === 'string' ? replyMessage : '',
    requirements: deepClone(Array.isArray(signedRequirements) ? signedRequirements : []),
    proofToken: normalizeProofToken(proofToken),
  };
}
