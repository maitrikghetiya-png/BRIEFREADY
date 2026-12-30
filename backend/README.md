# BriefReady Backend (Foundation, Proof Lock & Security Controls)

Python 3.11+ FastAPI foundation and deterministic **Proof Lock** verification engine for BriefReady.

## Core Rule: No Quote, No Confirmed

- AI-supplied `status`, `proposed_status`, and `quote_verified` are **never** trusted.
- Every quote must match its designated source as a **case-insensitive verbatim substring** respecting alphanumeric word boundaries (no fuzzy or mid-word matching).
- Repeated occurrences are inspected; if any valid occurrence has governing negation context in the same clause, it is downgraded to `unclear`.
- Original client messages and follow-up replies are strictly separated. Cross-source quotes are rejected.
- `POST /api/analyze` unconditionally forces `source = original_message` on every AI candidate.
- Calendar dates are validated via `datetime.date`; specificity checks inspect quote content directly in addition to category/name.

## HMAC-SHA256 Evidence Proof Token Lifecycle (`X-BriefReady-Proof`)

1. `POST /api/analyze` signs a tamper-evident token containing `v`, `analysis_id`, `iat`, `exp`, `original_message_sha256`, and `requirements_sha256` (canonical JSON binding `id`, `name`, `status`, `quote`, `quote_verified`, `impact`, `source`, `previous_quote`, `user_reviewed`) using server-side `PROOF_SIGNING_SECRET`.
2. The token is returned in the **`X-BriefReady-Proof`** HTTP response header (JSON response bodies remain unchanged).
3. Frontend handoff (Maitrik): read `response.headers.get('X-BriefReady-Proof')` after `/api/analyze`, keep it in memory alongside the original analyzed requirements, and send it back in the `X-BriefReady-Proof` header on `POST /api/reply-resolve`.
4. `/api/reply-resolve` validates signature via constant-time `hmac.compare_digest`, checks expiry (`401`), checks missing header (`401`), and verifies `analysis_id` + message + canonical requirements hashes (`403`) **before** invoking the extractor.
5. Production environments (`APP_ENV=production` or `prod`) **require** an explicit `PROOF_SIGNING_SECRET` of at least 32 characters; startup fails fast otherwise. Ephemeral CSPRNG secret generation is restricted to `development` and `test`. Never expose or log the secret.

## Production Startup Requirements

When `APP_ENV` is `production` or `prod`, startup fails fast unless **both** of the following are configured:

1. **`PROOF_SIGNING_SECRET`**: Explicitly set, non-blank, and at least 32 characters long (shared across all workers/instances so tokens verify consistently).
2. **Real `RateLimiter`**: Provide `REDIS_URL` so startup creates `RedisRateLimiter.from_settings(settings)`, or inject a concrete implementation of the `RateLimiter` protocol via `create_app(rate_limiter=...)`. `NoOpRateLimiter` is strictly for `development` and `test` and is rejected at startup in production.

API docs (`/docs`, `/redoc`, `/openapi.json`) are disabled automatically in production.

### Trusted Proxy Configuration (`TRUSTED_PROXY_IPS`)

- `TRUSTED_PROXY_IPS` accepts a comma-separated list of exact IP addresses or CIDR ranges representing reverse proxies you control (for example, `10.0.0.0/8,172.16.0.10`). Overly broad `/0` networks are rejected at startup.
- Leave `TRUSTED_PROXY_IPS` empty when clients connect directly.
- **Security implication**: Rate limiting **never** blindly trusts `X-Forwarded-For`. It only inspects `X-Forwarded-For` when the immediate socket peer (`request.client.host`) matches `TRUSTED_PROXY_IPS`, and then traverses right-to-left to select the right-most valid untrusted hop so attackers cannot bypass limits by spoofing left-side headers. Malformed header entries fall back to the direct peer IP. Misconfiguring `TRUSTED_PROXY_IPS` to include untrusted networks allows clients to spoof their rate-limit key.

## Gemini Extractor Integration (Member 3 — Shubham)

Implement the `RequirementExtractor` protocol from `app/services/extractor.py`. Return **untrusted** candidate objects only (`UntrustedCandidateRequirement` / `UntrustedReplyCandidate`). Never return fake fallback requirements — raise `ExtractorUnavailableError` (`503`) or `ExtractorError` (`502`).

### Exact Method Signatures

```python
class RequirementExtractor(Protocol):
    async def extract_requirements(
        self,
        message: str,
    ) -> Sequence[UntrustedCandidateRequirement]: ...

    async def extract_reply_updates(
        self,
        *,
        original_message: str,
        reply_message: str,
        requirements: Sequence[RequirementItem],
    ) -> Sequence[UntrustedReplyCandidate]: ...
```

### Guardrails Applied by the Backend

- **`EXTRACTOR_TIMEOUT_SECONDS`**: Enforced around extractor calls (default `20.0`, bounds `0.1`–`120.0`). Exceeding the timeout returns HTTP `503` (`"Extraction service timed out."`).
- **Forced `ORIGINAL_MESSAGE` source**: On `POST /api/analyze`, every candidate's `source` is unconditionally overridden to `original_message` before Proof Lock verification — Gemini cannot assign `user_added` or `reply_message`.
- **Safe error mapping**: Upstream exception messages are never leaked to clients; `ExtractorUnavailableError` maps to static `503` and `ExtractorError` maps to static `502`.

### Minimal Integration Example

```python
from app.config import get_settings
from app.main import create_app
from app.services.gemini_extraction import GeminiRequirementExtractor
from app.services.rate_limiter import RedisRateLimiter

settings = get_settings()
app = create_app(
    settings=settings,
    extractor=GeminiRequirementExtractor(settings=settings),
    rate_limiter=RedisRateLimiter.from_settings(settings),  # Auto-created in prod when REDIS_URL is set
)
```

## Local Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Run tests:

```bash
pytest -v
```

## Implemented Endpoints & Boundaries

- `GET /health`, `GET /api/health` (lightweight liveness checks; do not touch Redis or Gemini)
- `GET /ready` (production readiness check: executes a short-timeout, read-only Redis `PING` on the existing `RedisRateLimiter` client/pool without modifying counters, and verifies required production dependency configuration; returns `200` when ready or safe `503` without exposing URLs, credentials, or exception messages)
- `POST /api/analyze` (returns `503` until a real `RequirementExtractor` is wired)
- `POST /api/reply-resolve` (verifies `X-BriefReady-Proof`; returns `503` until a real `RequirementExtractor` is wired)
- `app/services/evidence_proof.py`: HMAC-SHA256 signing & verification
- `app/services/rate_limiter.py`: pluggable `RateLimiter` protocol (`429` boundary), `resolve_client_ip` trusted-proxy helper, and dev/test-only `NoOpRateLimiter`
- `app/services/extractor.py`: `RequirementExtractor` protocol (`UnavailableExtractor` default; zero fake data)
- `app/services/text_normalization.py`: index-preserving verbatim matching, word boundaries, preceding negation check
- `app/services/proof_lock.py`: authoritative Proof Lock verification
- `app/services/reply_resolver.py`: cross-source resolution, corrupted `old_quote` contradiction bypass fix, currency/year conflict detection
- `app/services/ranking.py`: deterministic ranking (`cost=3`, `timeline=2`, `scope=1`), user-added exclusion, duplicate ID rejection
