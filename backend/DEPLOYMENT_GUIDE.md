# BriefReady — Backend Deployment & Integration Guide

**Owner:** Pratyush Sharma  
**Role:** Backend & Proof Lock Engineering  
**Backend:** FastAPI + Python 3.11+  
**Status:** Development/Staging Integration

---

## 1. Backend Architecture

BriefReady uses FastAPI to process client messages, extract candidate requirements, verify evidence, and resolve client replies.

### Core API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Lightweight liveness check (no external calls) |
| GET | `/api/health` | API-prefixed lightweight liveness check (no external calls) |
| GET | `/ready` | Readiness check: read-only Redis `PING` (reusing existing pool with short timeout) and required production dependency presence; returns `200` or safe `503` |
| POST | `/api/analyze` | Analyze original client message |
| POST | `/api/reply-resolve` | Resolve client reply against existing requirements |

### Core security principle

**Gemini proposes. Proof Lock verifies. The user decides.**

AI-generated information is never treated as authoritative verification.

---

## 2. Environment Configuration

Use `backend/.env.example` as the source of truth for supported configuration variables.

Important configuration:

| Variable | Purpose |
|---|---|
| `APP_ENV` | Application environment |
| `PROOF_SIGNING_SECRET` | HMAC evidence-token signing secret |
| `PROOF_TOKEN_TTL_SECONDS` | Evidence-token expiry |
| `MAX_REQUEST_BODY_BYTES` | Request body size limit |
| `EXTRACTOR_TIMEOUT_SECONDS` | Maximum extraction duration |
| `GEMINI_API_KEY` | Server-side Gemini authentication |
| `TRUSTED_PROXY_IPS` | Explicitly trusted reverse-proxy IPs/CIDRs |
| CORS origins setting | Permitted frontend origins |

Check the actual configuration names in `backend/app/config.py` and `.env.example` before deployment.

### Production secret requirements

- Generate a cryptographically secure secret of at least 32 characters.
- Configure the same signing secret across all backend workers.
- Never commit `.env` files or expose secrets to frontend code.
- Do not use an ephemeral development secret in production.
- Production must reject missing signing secrets and the default NoOpRateLimiter.

---

## 3. Local Development Setup

From the repository root:

```bash
cd backend

python3 -m venv .venv

source .venv/bin/activate

python -m pip install -r requirements.txt
```

Configure environment variables using the project's existing `.env.example`.

Start the FastAPI application using the entry point and startup command documented in `backend/README.md`.

Verify:

```text
GET http://localhost:8000/health
GET http://localhost:8000/api/health
```

Expected result: HTTP 200 when the application is healthy.

---

## 4. API Integration Workflow

### Step 1 — Analyze original message

Send:

```json
{
  "message": "Build a modern website with a payment gateway."
}
```

Endpoint:

```text
POST /api/analyze
```

Expected response structure:

```json
{
  "analysis_id": "analysis-id",
  "requirements": []
}
```

Capture the response header:

```text
X-BriefReady-Proof
```

Preserve the exact server-returned requirements and original message as the signed snapshot.

### Step 2 — Resolve client reply

Send the existing reply-resolve JSON contract with:

```text
X-BriefReady-Proof: <captured-token>
```

Endpoint:

```text
POST /api/reply-resolve
```

Use the original signed requirements snapshot, not locally modified UI requirements.

### Step 3 — Handle security responses

| HTTP status | Meaning |
|---|---|
| 200 | Request processed successfully |
| 401 | Missing or expired evidence token |
| 403 | Invalid or mismatched evidence |
| 413 | Request body exceeds configured limit |
| 422 | Request validation failed |
| 429 | Rate limit exceeded |
| 502 | Invalid or malformed extractor output |
| 503 | Extractor unavailable or timed out |

---

## 5. HMAC Evidence Protection

The backend uses HMAC-SHA256 to protect evidence integrity.

The signed payload binds:

- Analysis ID
- Original message hash
- Canonical requirement metadata
- Issued-at timestamp
- Expiry timestamp

The backend verifies the token before invoking reply extraction.

A modified signed requirement must not be accepted.

The token is stateless and cannot be revoked before expiry. Server-side persistence and user-scoped authentication remain future production considerations.

---

## 6. Gemini Extractor Integration

**Responsible member: Shubham**

The Gemini integration must preserve the existing public interface:

```python
async def extract_requirements(message: str):
    ...
```

```python
async def extract_reply_updates(
    *,
    original_message: str,
    reply_message: str,
    requirements
):
    ...
```

Gemini must return untrusted candidate data only.

It must never determine:

- `status`
- `quote_verified`
- `verification_reason`
- Final Confirmed/Unclear/Missing decisions

The backend remains responsible for quote verification and status calculation.

Provider failures must follow the existing `ExtractorUnavailableError` and `ExtractorError` semantics.

---

## 7. Frontend Integration

**Responsible member: Maitrik**

Frontend integration must:

1. Capture `X-BriefReady-Proof`.
2. Store `proofToken`.
3. Preserve an immutable `signedRequirements` snapshot.
4. Keep user-added requirements separate.
5. Send the exact signed snapshot during reply resolution.
6. Handle 401 and 403 correctly.

The existing JSON API contracts must remain unchanged.

---

## 8. Production Deployment Checklist

Before production deployment:

- [ ] Valid shared `PROOF_SIGNING_SECRET` configured.
- [ ] Real Gemini extractor integrated.
- [ ] Real RateLimiter injected.
- [ ] Trusted proxy configuration reviewed.
- [ ] Production CORS origins configured.
- [ ] Gemini API key stored securely.
- [ ] Frontend proof-token integration completed.
- [ ] HTTPS enabled.
- [ ] Environment variables validated.
- [ ] Complete integration tests passed.
- [ ] No secrets committed to GitHub.
- [ ] Production logging and monitoring reviewed.

---

## 9. Testing

Run:

```bash
python3 -m compileall -q backend/app backend/tests

pytest -v backend/tests
```

Previously reported baseline:

**65 passed, 1 warning.**

This is the backend-only baseline before Gemini and frontend integration. Rerun the complete suite after shared integration changes.

---

## 10. Current Project Ownership

| Member | Responsibility |
|---|---|
| Pratyush | FastAPI, Proof Lock, evidence security, backend integration review |
| Maitrik | React frontend and proof-token handoff |
| Shubham | Gemini extraction, prompt engineering and evaluation |

### Final principle

BriefReady must never confirm a requirement without independently verified evidence.

**No verified quote = No Confirmed status.**
