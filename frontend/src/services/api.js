const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });
  } catch {
    throw new Error(
      `Unable to connect to the BriefReady backend at ${API_BASE_URL}. Please ensure FastAPI is running.`
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const detail = data?.detail || data?.message || `Request failed with status ${response.status}`;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }

  return data;
}

/**
 * Sends the original client message to FastAPI for AI extraction + backend Proof Lock verification.
 * Contract: POST /api/analyze { message } -> { analysis_id, requirements: [...] }
 */
export async function analyzeClientMessage(message) {
  return request('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

/**
 * Sends a client follow-up reply against the current analysis to detect resolved items & contradictions.
 * Contract: POST /api/reply-resolve { analysis_id, original_message, reply_message, requirements }
 */
export async function resolveClientReply({
  analysisId,
  originalMessage,
  replyMessage,
  requirements,
}) {
  return request('/api/reply-resolve', {
    method: 'POST',
    body: JSON.stringify({
      analysis_id: analysisId,
      original_message: originalMessage,
      reply_message: replyMessage,
      requirements,
    }),
  });
}
