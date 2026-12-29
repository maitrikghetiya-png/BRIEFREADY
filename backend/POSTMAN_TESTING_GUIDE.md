# BriefReady Backend — Postman Testing Guide

This guide explains how to import, configure, and run the Postman API test collection against the local BriefReady FastAPI backend.

## Deliverables

- `BriefReady_Backend.postman_collection.json` — Collection named **`BriefReady — Backend API Tests`** (Postman Collection v2.1.0)
- `BriefReady_Local.postman_environment.json` — Environment named **`BriefReady Local Development`** (no secrets included)
- `backend/POSTMAN_TESTING_GUIDE.md` — This guide

## 1. Start the Local Backend

From the `backend/` directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

> **Tip for testing Proof Tokens without Gemini:** Because `UnavailableExtractor` is active until Member 3 integrates Gemini, set a **local-only** `PROOF_SIGNING_SECRET` (at least 32 characters) in `backend/.env` when minting local test tokens for Requests 9 and 10. Never commit `.env` or share real secrets.

## 2. Import into Postman

1. Open Postman.
2. Click **Import** in the top-left corner.
3. Import both files:
   - `BriefReady_Backend.postman_collection.json`
   - `BriefReady_Local.postman_environment.json`
4. In the top-right environment selector, select **`BriefReady Local Development`**.
5. Verify `base_url` is set to `http://localhost:8000`.

## 3. Environment Variables

| Variable | Purpose |
| --- | --- |
| `base_url` | FastAPI backend origin (default `http://localhost:8000`). |
| `proof_token` | Automatically captured from `X-BriefReady-Proof` after a `200 OK` response from Request 3. |
| `analysis_id` | Automatically captured from `POST /api/analyze` JSON response. |
| `original_message` | Automatically captured from the exact `message` sent in Request 3. |
| `requirements_snapshot` | Automatically captured canonical JSON string of `requirements` returned by Request 3. Never mutated by tampering tests. |

No secrets are stored in the exported environment file.

## 4. Which Tests Require the Real Gemini Extractor?

The backend fails closed with `UnavailableExtractor` (`503`) until Member 3's Gemini `RequirementExtractor` is wired into `create_app(extractor=...)`.

| # | Request | Expected Status (Without Gemini) | Expected Status (With Real Gemini Extractor) | Requires Gemini? |
| --- | --- | --- | --- | --- |
| 1 | `GET /health` | `200` | `200` | No |
| 2 | `GET /api/health` | `200` | `200` | No |
| 3 | `POST /api/analyze — valid request` | `503` (`Extraction service is unavailable.`) | `200` + `X-BriefReady-Proof` captured | **Yes** (for `200` & token capture) |
| 4 | `POST /api/analyze — missing message` | `422` (`detail` mentions `message`) | `422` | No |
| 5 | `POST /api/analyze — oversized message` | `422` (12,001 chars > 12,000 limit) | `422` | No |
| 6 | `POST /api/reply-resolve — valid request structure` | `401` (if no `proof_token`) or `503` (if valid `proof_token` supplied) | `200` (`{ resolutions: [...] }`) | **Yes** (for `200` & resolution check) |
| 7 | `POST /api/reply-resolve — missing proof token` | `401` (`Missing evidence proof token.`) | `401` | No |
| 8 | `POST /api/reply-resolve — invalid proof token` | `403` (`Invalid evidence proof token.`) | `403` | No |
| 9 | `POST /api/reply-resolve — tampered requirement metadata` | `401` without `proof_token`; **`403`** with valid `proof_token` | `403` (`Evidence integrity check failed.`) | **Only** to auto-capture `proof_token` (can also mint locally) |
| 10 | `POST /api/reply-resolve — expired token scenario` | `403` with placeholder header; **`401`** with expired signed token | `401` (`Evidence proof token has expired.`) | No (use a locally signed expired token) |

> **Note on HTTP 413 vs 422:** Request 5 sends a `12,001`-character message, which exercises the Pydantic/settings `max_message_chars=12000` validation rule (`422`). HTTP request bodies exceeding `MAX_REQUEST_BODY_BYTES` (`262,144` bytes) are rejected earlier by `BodySizeLimitMiddleware` with HTTP `413`.

## 5. Testing Tampered & Expired Tokens Locally (Before Gemini Is Integrated)

Because `backend/app/services/evidence_proof.py` checks the HMAC-SHA256 signature **before** checking `exp`, an unsigned placeholder token returns `403` (`Invalid evidence proof token.`), not `401`.

### Option A — After Gemini is integrated (automatic)
1. Run Request 3 (`POST /api/analyze — valid request`). It captures `proof_token`, `analysis_id`, `original_message`, and `requirements_snapshot`.
2. Run Request 6 (`POST /api/reply-resolve — valid request structure`) → expects `200`.
3. Run Request 9 (`POST /api/reply-resolve — tampered requirement metadata`) → clones `requirements_snapshot` into a local copy, mutates signed fields without touching the saved environment variable, and expects `403`.
4. To test Request 10 against a live server, start `uvicorn` with `PROOF_TOKEN_TTL_SECONDS=60`, capture a token from Request 3, wait >60 seconds, paste it into Request 10's `X-BriefReady-Proof` header, and expect `401` (`Evidence proof token has expired.`).

### Option B — Before Gemini is integrated (local dev secret)
Ensure `backend/.env` has a temporary local `PROOF_SIGNING_SECRET` (32+ chars) and restart `uvicorn`. Then mint an expired token locally from `backend/`:

```bash
python3 -c "
import os, time
from dotenv import load_dotenv
from app.services.evidence_proof import create_evidence_proof_token
from app.schemas import RequirementItem, RequirementStatus, EvidenceSource

load_dotenv()
token = create_evidence_proof_token(
    analysis_id='expired-token-check',
    original_message='We need a homepage and a class schedule page for PulseLab.',
    requirements=[
        RequirementItem(
            id='req_schedule',
            name='Class schedule page',
            status=RequirementStatus.CONFIRMED,
            quote='a class schedule page',
            quote_verified=True,
            question='',
            impact=['scope'],
            source=EvidenceSource.ORIGINAL_MESSAGE,
        )
    ],
    secret=os.environ['PROOF_SIGNING_SECRET'],
    ttl_seconds=60,
    now_ts=int(time.time()) - 120,
)
print(token)
"
```

Paste the printed token into Request 10's `X-BriefReady-Proof` header and send → expects HTTP `401` with `{"detail": "Evidence proof token has expired."}`.

## 6. Running the Full Collection

1. Select **`BriefReady — Backend API Tests`** in the Postman sidebar.
2. Confirm **`BriefReady Local Development`** is active.
3. Click **Run collection** and execute requests in order (`1` through `10`).
4. Review the Test Results tab; Requests 3, 6, 9, and 10 log clear warnings when prerequisite extractor wiring or an expired signed token is not yet supplied.

## 7. Security Notes

- Never commit `backend/.env`, real `PROOF_SIGNING_SECRET` values, or captured production proof tokens.
- Keep `requirements_snapshot` immutable so client-side edits and user-added items never corrupt the signed evidence sent back to `POST /api/reply-resolve`.
