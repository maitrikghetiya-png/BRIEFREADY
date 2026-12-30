# BriefReady — Phase 6 Staging Environment Readiness Report

**Owner:** Pratyush (Member 2 — Backend & Proof Lock Engineering)  
**Phase:** Phase 6 — Staging Environment Preparation  
**Scope:** Read-only staging configuration & secret-hygiene verification. No code, API contracts, or security controls were modified. Nothing was deployed or pushed to GitHub.  
**Report Date:** 2026-12-30

---

## Executive Summary

- **Codebase secret hygiene & separation: `PASS`.** No hardcoded real API keys, Redis credentials, private keys, or backend secrets exist in `backend/app/**`, `frontend/src/**`, `frontend/dist/**`, or `.env.example` templates. `GEMINI_API_KEY`, `REDIS_URL`, and `PROOF_SIGNING_SECRET` are strictly server-side (`repr=False` on `Settings`) and never referenced in frontend code or builds.
- **Production configuration validation: `PASS`.** `backend/app/config.py` and `backend/app/main.py` enforce fail-fast startup checks for `PROOF_SIGNING_SECRET` (≥ 32 chars), `REDIS_URL` (`redis://`, `rediss://`, or `unix://`), `NoOpRateLimiter` rejection, `TRUSTED_PROXY_IPS` CIDR validation (rejecting `/0`), and strict CORS origin parsing (rejecting `*` and `null`).
- **Staging runtime values & live connectivity: `MISSING` / `NEEDS CONFIGURATION` / `NOT VERIFIED`.** No staging `.env` files, backend deployment manifests (`Dockerfile` / `Procfile` / `render.yaml`), `CORS_ORIGINS` staging origin, `VITE_API_URL` staging build variable, or live Redis / Gemini credentials are configured in this workspace.
- **Important finding on `APP_ENV`:** `_PRODUCTION_ENVS` in `backend/app/config.py` is `frozenset({"production", "prod"})`. Setting `APP_ENV=staging` will **not** trigger production fail-fast guards (`PROOF_SIGNING_SECRET`, `REDIS_URL`, disabled Swagger docs). Use **`APP_ENV=production`** (or `prod`) in staging to test true production behavior.

---

## 1. Staging Configuration Matrix

Allowed statuses: `PASS`, `MISSING`, `NEEDS CONFIGURATION`, `NOT VERIFIED`.

| # | Configuration Item | Scope | Status | Details |
| --- | --- | --- | --- | --- |
| 1 | `APP_ENV` | Backend | `NEEDS CONFIGURATION` | Defaults to `development`. Set to `production` (or `prod`) in staging so production startup guards and disabled `/docs` are enforced (`staging` is not in `_PRODUCTION_ENVS`). |
| 2 | `APP_HOST` / `APP_PORT` | Backend | `PASS` | Defaults `0.0.0.0` / `8000` (validated `1–65535`). Override `APP_PORT` if your host injects `$PORT`. |
| 3 | `PROOF_SIGNING_SECRET` | Backend secret | `MISSING` | Required (`>= 32` chars) when `APP_ENV` is `production`/`prod`. Must be shared across all backend workers/instances. Marked `repr=False`. |
| 4 | `PROOF_TOKEN_TTL_SECONDS` | Backend | `PASS` | Defaults to `3600` (validated `60–86400`). Tune if shorter/longer staging sessions are needed. |
| 5 | `GEMINI_API_KEY` | Backend secret | `MISSING` | Server-side only (`repr=False`, read exclusively via `Settings` in `GeminiRequirementExtractor`). Never prefixed with `VITE_`; never sent to frontend. |
| 6 | `GEMINI_MODEL` | Backend | `PASS` | Defaults to `gemini-3.5-flash-lite`. Override in staging only if targeting another approved Gemini model. |
| 7 | `REDIS_URL` | Backend secret | `MISSING` | Required in `production`/`prod` unless a custom `RateLimiter` is injected. Must use `redis://`, `rediss://` (preferred for staging TLS), or `unix://` with valid hostname/path. Marked `repr=False`. |
| 8 | `RATE_LIMIT_KEY_PREFIX` | Backend | `PASS` | Defaults to `briefready:rl` (validated non-empty, no whitespace). Recommend setting a staging-specific prefix (e.g. `briefready:staging:rl`) if sharing a Redis cluster. |
| 9 | `RATE_LIMIT_WINDOW_SECONDS` / `*_MAX_REQUESTS` / `*_TIMEOUT_SECONDS` | Backend | `PASS` | Defaults: window `60s`, analyze `10`, reply-resolve `20`, Redis timeout `2.0s`. All bounds-validated. |
| 10 | `CORS_ORIGINS` | Backend | `NEEDS CONFIGURATION` | Defaults to `http://localhost:3000,http://127.0.0.1:3000`. Must be set to the exact deployed HTTPS frontend staging origin(s), comma-separated, no wildcard `*` or `null`. |
| 11 | `TRUSTED_PROXY_IPS` | Backend | `NEEDS CONFIGURATION` | Defaults to empty (ignores `X-Forwarded-For`). Set to the deployment platform's reverse-proxy IP/CIDR list; `/0` networks are rejected at startup. |
| 12 | `MAX_REQUEST_BODY_BYTES` / `EXTRACTOR_TIMEOUT_SECONDS` / input limits | Backend | `PASS` | Defaults: `262144` bytes, `20.0s` timeout, `10–12000` message chars, `1–12000` reply chars, `100` max requirements. |
| 13 | `VITE_API_URL` | Frontend build-time | `NEEDS CONFIGURATION` | Read from `import.meta.env?.VITE_API_URL` in `frontend/src/services/api.js`. Unset in this workspace (triggers offline local stub if left empty at build time). Must be set to the deployed HTTPS backend staging URL during `vite build`. |
| 14 | Backend secret isolation from frontend | Security | `PASS` | Zero backend secret env names appear in `frontend/src/**` (except an inert test string asserting redaction), `frontend/index.html`, `frontend/vite.config.js`, `frontend/vercel.json`, or `frontend/dist/**`. |
| 15 | Hardcoded secrets scan (app, frontend, templates) | Security | `PASS` | No real API keys, Redis credentials, or private keys found in code, `.env.example`, `backend/.env.example`, or `frontend/dist/**`. (Only synthetic dummy strings exist in `backend/tests/test_gemini_extraction.py`.) |
| 16 | `.gitignore` secret protection | Repo hygiene | `PASS` | Root `.gitignore` ignores `.env`, `.env.*` (allowing `!.env.example`), `.venv/`, `.pytest_cache/`, and `.vercel`. Note: `frontend/.gitignore` alone does not list `.env`/`.env.*` (protected by root `.gitignore` inside this monorepo). |
| 17 | Git commit history / tracked `.env` check | Repo hygiene | `NOT VERIFIED` | Workspace directory is not initialized as a `.git` repository (`git` metadata unavailable here). Verify tracked files in GitHub/CI before release. |
| 18 | Production startup validation guards | Backend | `PASS` | Verified in `config.py` / `main.py` and Phase 4 tests (`105 passed`): rejects missing/blank/short `PROOF_SIGNING_SECRET`, missing `REDIS_URL`, explicit `NoOpRateLimiter`, invalid `TRUSTED_PROXY_IPS` / `/0`, invalid `REDIS_URL` schemes, and disables `/docs`, `/redoc`, `/openapi.json` in `production`/`prod`. |
| 19 | Secret manager compatibility | Backend | `PASS` | `Settings` (`pydantic-settings`) reads all secrets directly from OS environment variables with `extra="ignore"` and `case_sensitive=False`; no local `.env` file is required in deployed containers. |
| 20 | `frontend/.env.example` | Docs / DX | `MISSING` | Only root `.env.example` exists (`VITE_API_URL=http://localhost:8000`). Acceptable for monorepo root, but adding `frontend/.env.example` helps when deploying `frontend/` as a standalone Vercel root directory. |
| 21 | Backend deployment manifest (`Dockerfile` / `Procfile` / `render.yaml`) | Infra | `MISSING` | None present in repo root or `backend/`. Configure start command and health check directly on the hosting platform (or add a manifest in a separate task). |
| 22 | Frontend SPA routing (`frontend/vercel.json`) | Infra | `PASS` | Present with catch-all rewrite `/(.*) -> /index.html` for React Router deep links. |
| 23 | Live Redis staging connectivity & Lua script execution | Live service | `NOT VERIFIED` | No `REDIS_URL` configured and `redis-server`/`redis-cli` unavailable in this environment. |
| 24 | Live Gemini API staging extraction & reply resolution | Live service | `NOT VERIFIED` | No `GEMINI_API_KEY` configured in this environment. |
| 25 | Live cross-origin browser flow (deployed frontend → backend) | E2E | `NOT VERIFIED` | Blocked until both staging services are deployed with matching `VITE_API_URL` and `CORS_ORIGINS`. |

---

## 2. Exact Required Staging Environment Variables & Formats

### Backend Service (Secret Manager / Runtime Environment Variables — Never Expose to Browser)

| Variable | Required in Staging? | Secret? | Expected Format / Constraints |
| --- | --- | --- | --- |
| `APP_ENV` | **Yes** | No | `production` or `prod` (activates all fail-fast guards & disables OpenAPI docs) |
| `APP_HOST` | Optional | No | Bind host (default `0.0.0.0`) |
| `APP_PORT` | Optional | No | Integer `1–65535` (default `8000`; map to platform `$PORT` if required) |
| `PROOF_SIGNING_SECRET` | **Yes** | **Yes** | Cryptographically random string, **≥ 32 characters**, identical across all workers/instances (e.g., generated via CSPRNG outside logs/git) |
| `PROOF_TOKEN_TTL_SECONDS` | Optional | No | Integer `60–86400` (default `3600`) |
| `GEMINI_API_KEY` | **Yes** | **Yes** | Valid server-side Gemini API key stored in secret manager (never prefixed `VITE_`) |
| `GEMINI_MODEL` | Optional | No | Non-empty Gemini model ID (default `gemini-3.5-flash-lite`) |
| `REDIS_URL` | **Yes** | **Yes** | Valid URI using `redis://`, `rediss://` (TLS recommended), or `unix://` with host/path (Redis 6+/7+ supporting `TIME` and Lua `EVAL`) |
| `RATE_LIMIT_KEY_PREFIX` | Optional | No | Non-empty, no whitespace (recommend `briefready:staging:rl`) |
| `RATE_LIMIT_WINDOW_SECONDS` | Optional | No | Integer `1–86400` (default `60`) |
| `RATE_LIMIT_ANALYZE_MAX_REQUESTS` | Optional | No | Integer `1–10000` (default `10`) |
| `RATE_LIMIT_REPLY_RESOLVE_MAX_REQUESTS` | Optional | No | Integer `1–10000` (default `20`) |
| `RATE_LIMIT_REDIS_TIMEOUT_SECONDS` | Optional | No | Float `0.1–30.0` (default `2.0`) |
| `CORS_ORIGINS` | **Yes** | No | Comma-separated exact `http://` or `https://` origin URLs (no trailing path/slash needed; `*` and `null` are stripped/rejected), e.g., `https://<your-staging-frontend-origin>` |
| `TRUSTED_PROXY_IPS` | Recommended | No | Comma-separated exact reverse-proxy IPs or CIDRs (no `/0` networks). Leave empty only if clients connect directly without a reverse proxy. |
| `MAX_REQUEST_BODY_BYTES` | Optional | No | Integer `1024–5242880` (default `262144`) |
| `EXTRACTOR_TIMEOUT_SECONDS` | Optional | No | Float `0.1–120.0` (default `20.0`) |
| `MIN_MESSAGE_CHARS` / `MAX_MESSAGE_CHARS` | Optional | No | Integers (defaults `10` / `12000`) |
| `MIN_REPLY_CHARS` / `MAX_REPLY_CHARS` | Optional | No | Integers (defaults `1` / `12000`) |
| `MAX_REQUIREMENTS` | Optional | No | Integer `1–500` (default `100`) |

### Frontend Build (Build-Time Public Variable Only — Bundled Into Static JS)

| Variable | Required in Staging? | Secret? | Expected Format / Constraints |
| --- | --- | --- | --- |
| `VITE_API_URL` | **Yes** | **No** (public URL) | Exact HTTPS base URL of deployed FastAPI staging backend with no trailing `/api` suffix, e.g., `https://<your-staging-backend-host>`. Must be set **before** running `vite build` (Vite inlines it at build time). |

*(Do **not** place `GEMINI_API_KEY`, `REDIS_URL`, `PROOF_SIGNING_SECRET`, or any secret in frontend env vars or with a `VITE_` prefix.)*

---

## 3. CORS & Build-Time Integration Verification

- **Backend CORS (`backend/app/main.py` lines 193–202):**
  - `allow_origins`: validated `cors_origin_list` (no `*`, no `null`, `http`/`https` only).
  - `allow_credentials`: `True`.
  - `allow_methods`: `["GET", "POST", "OPTIONS"]`.
  - `allow_headers`: `["Content-Type", "Authorization", "X-Request-ID", "X-BriefReady-Proof"]`.
  - `expose_headers`: `["X-Request-ID", "X-BriefReady-Proof", "Retry-After"]`.
  - **Action required:** Set `CORS_ORIGINS` to the exact deployed frontend staging origin (scheme + host + non-default port if any), e.g., the Vercel staging preview/branch URL or deployed app origin. Avoid copying unrelated local origins into staging/prod.
- **Frontend `VITE_API_URL` build-time behavior (`frontend/src/services/api.js`):**
  - Read via `import.meta.env?.VITE_API_URL`, trimmed, trailing slashes stripped.
  - Because Vite statically replaces `import.meta.env.VITE_API_URL` during `vite build`, changing `VITE_API_URL` in the hosting dashboard **requires triggering a fresh frontend build/redeploy**.
  - Leaving `VITE_API_URL` empty at build time silently switches the SPA to local in-memory stub mode (no FastAPI calls, no HMAC proof token).

---

## 4. Exact Staging Deployment Configuration Steps

*(Manual checklist for when you are ready to provision staging — nothing has been deployed by this pass.)*

1. **Provision Managed Redis (6+ or 7+):**
   - Create a staging Redis instance supporting TLS (`rediss://`), `TIME`, and Lua `EVAL`.
   - Restrict network access to the backend service where supported.
   - Store the connection URI strictly in the backend host's secret manager as `REDIS_URL`.
2. **Prepare Backend Secrets in Secret Manager:**
   - Generate a CSPRNG `PROOF_SIGNING_SECRET` of at least 32 characters (share the identical value across all backend workers/replicas; never commit or paste into chat/logs).
   - Store your server-side Gemini API key as `GEMINI_API_KEY` (restrict key permissions/quotas for staging).
3. **Configure Backend Hosting Service (e.g., Render / Cloud Run / Railway / Fly.io):**
   - Runtime: Python 3.11+, root directory `backend/`, install `pip install -r requirements.txt`.
   - Start command: `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}` (do **not** enable `--reload`).
   - Health check path: `/health` (or `/api/health`) expecting HTTP `200`.
   - Set environment variables: `APP_ENV=production`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `RATE_LIMIT_KEY_PREFIX=briefready:staging:rl`, `CORS_ORIGINS=<exact-staging-frontend-origin>`, `TRUSTED_PROXY_IPS=<platform-proxy-cidrs>`, plus secret refs `PROOF_SIGNING_SECRET`, `GEMINI_API_KEY`, `REDIS_URL`.
   - Verify startup succeeds with zero `ValueError` failures and `/docs` returns `404` (confirming production guardrails are active).
4. **Configure Frontend Hosting Service (e.g., Vercel with `frontend/vercel.json`):**
   - Root directory: `frontend/` (or monorepo root running `npm run build` outputting `frontend/dist`).
   - Set build-time env var `VITE_API_URL=https://<staging-backend-host>` (no trailing `/api`).
   - Trigger a clean build and redeploy so `VITE_API_URL` is baked into the static bundle.
   - Confirm no backend secret variables exist in the frontend project settings.
5. **Run Post-Deploy Staging Smoke Verification (once deployed):**
   - `GET https://<staging-backend-host>/health` and `/api/health` → `200`.
   - `GET https://<staging-backend-host>/docs` → `404` (production mode active).
   - From the deployed frontend origin in a browser:
     - Analyze a sample client message → confirm `POST /api/analyze` returns `200` with exposed `X-BriefReady-Proof` header and no CORS errors.
     - Verify local edits/custom items do **not** break `POST /api/reply-resolve` (`200` using unchanged `signedRequirements` snapshot).
     - Confirm missing/tampered/expired proof tokens return `401`/`403` with the Phase 5 UI rerun prompt.
     - Confirm rapid requests beyond `RATE_LIMIT_ANALYZE_MAX_REQUESTS` trigger `429` with visible `Retry-After` guidance and that limits are shared across backend instances (via Redis).
     - Confirm Redis outage returns `503` (never falls back to `NoOpRateLimiter`).
     - Confirm backend logs contain metadata only (no client messages, secrets, or proof tokens).
6. **Verify Repository Hygiene in GitHub / CI:**
   - Confirm no `.env` files are tracked in Git history (`git ls-files '*.env*'`) and optionally add `frontend/.env.example` and `.env`/`.env.*` entries to `frontend/.gitignore` for standalone portability.

---

## 5. Verification Baseline Summary

No code was changed in Phase 6; previously executed test results remain current:
- Backend: `compileall` passed; `pytest` **`105 passed, 1 warning`** (Phase 4).
- Frontend: **`16 passed, 0 failed`** (`node --test`), `npm run lint` **`0 errors, 2 warnings`**, `npm run build` succeeded (Phase 5).
- Live Redis staging, live Gemini API, and deployed browser E2E checks: **`NOT VERIFIED`** pending staging deployment and secret injection.
