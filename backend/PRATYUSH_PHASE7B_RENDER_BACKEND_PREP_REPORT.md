# BriefReady — Phase 7B Render Backend Deployment Preparation Report

**Owner:** Pratyush (Member 2 — Backend & Proof Lock Engineering)  
**Phase:** Phase 7B — Backend Deployment Preparation for Render  
**Live Frontend Origin:** `https://frontend-ochre-ten-76.vercel.app`  
**Scope:** Render configuration preparation and verification only. No frontend files, backend logic, API contracts, or security controls were modified. Nothing was deployed or pushed to GitHub.  
**Report Date:** 2026-12-30

---

## 1. Exact Render Configuration

| Setting | Value |
| --- | --- |
| **Service Type** | Web Service (`runtime: python`) |
| **Service Name** | `briefready-backend` |
| **Root Directory (`rootDir`)** | `backend` |
| **FastAPI App Import Path** | `app.main:app` (`backend/app/main.py` initializes `app = create_app()`) |
| **Python Version** | `3.11.11` (via `PYTHON_VERSION` env var; backend requires Python `3.11+`, locally tested on `3.11.2`) |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Health-Check Path** | `/health` (also available at `/api/health`) |
| **Auto-Deploy** | `false` (manual/controlled deploy until secrets and Redis are provisioned) |
| **Plan** | `free` (configured in `render.yaml` to avoid unexpected billing; upgrade to `starter` or higher for always-on production without cold-start sleep) |

### Graceful Shutdown & Redis Lifecycle
- `backend/app/main.py` instantiates `RedisRateLimiter.from_settings(app_settings)` automatically at startup when `APP_ENV=production` (or `prod`) and `REDIS_URL` is configured.
- Startup fails fast with `ValueError` if `PROOF_SIGNING_SECRET` is missing/blank/`< 32` chars, if `REDIS_URL` is missing or uses an invalid scheme, or if `NoOpRateLimiter` is passed in production.
- `app` registers a FastAPI `lifespan` context manager that invokes `rate_limiter.close()` (preferring `aclose()` if available, falling back to `close()`, awaiting async implementations) on shutdown.
- `uvicorn` runs without `--reload`, binds `0.0.0.0:$PORT`, and handles `SIGTERM` directly during Render rolling restarts.
- API docs (`/docs`, `/redoc`, `/openapi.json`) are disabled automatically in production.

---

## 2. Required Render Environment Variables

Configure secrets strictly in the Render Dashboard (or Blueprint prompt via `sync: false`). **No secret values are stored or invented in `render.yaml` or this report.**

| Variable | `render.yaml` Mode | Required | Expected Value / Format |
| --- | --- | --- | --- |
| `PYTHON_VERSION` | Fixed value | Yes | `3.11.11` (compatible Python 3.11.x runtime) |
| `APP_ENV` | Fixed value | Yes | `production` (enforces fail-fast startup guards, disables OpenAPI docs, requires `RedisRateLimiter`) |
| `PROOF_SIGNING_SECRET` | `sync: false` (secret) | **Yes** | CSPRNG secret, **≥ 32 characters**, identical across all workers/instances |
| `PROOF_TOKEN_TTL_SECONDS` | Fixed value | Optional | `3600` (valid bounds `60–86400`) |
| `GEMINI_API_KEY` | `sync: false` (secret) | **Yes** | Server-side Gemini API key (never exposed to frontend) |
| `GEMINI_MODEL` | Fixed value | Optional | `gemini-3.5-flash-lite` |
| `REDIS_URL` | `sync: false` (secret) | **Yes** | Managed Redis 6+/7+ URI (`rediss://` TLS recommended or Render Key Value internal `redis://` URI) |
| `RATE_LIMIT_KEY_PREFIX` | Fixed value | Optional | `briefready:rl` (non-empty, no whitespace) |
| `RATE_LIMIT_WINDOW_SECONDS` | Fixed value | Optional | `60` (`1–86400`) |
| `RATE_LIMIT_ANALYZE_MAX_REQUESTS` | Fixed value | Optional | `10` (`1–10000`) |
| `RATE_LIMIT_REPLY_RESOLVE_MAX_REQUESTS` | Fixed value | Optional | `20` (`1–10000`) |
| `RATE_LIMIT_REDIS_TIMEOUT_SECONDS` | Fixed value | Optional | `2.0` (`0.1–30.0`) |
| `CORS_ORIGINS` | Fixed value | **Yes** | `https://frontend-ochre-ten-76.vercel.app` (exact origin; no wildcard `*` or `null`) |
| `TRUSTED_PROXY_IPS` | `sync: false` | Review before launch | Comma-separated exact IPs/CIDRs of Render reverse proxies (no `/0` networks). Leaving unset fails safe by ignoring `X-Forwarded-For` and keying on the immediate socket peer IP. |

---

## 3. Health-Check Endpoint & Expected Response

- **Path:** `GET /health` (and identical `GET /api/health`)
- **Expected HTTP status:** `200 OK`
- **Observed response body (production smoke check):**
```json
{
  "status": "ok",
  "service": "briefready-backend",
  "version": "0.2.0",
  "environment": "production"
}
```
- Does not require Redis, Gemini, or auth credentials, so Render health checks stay accurate during transient upstream outages while `/api/analyze` and `/api/reply-resolve` continue to fail closed with `503`.

---

## 4. Files Created or Modified

- **Created:** `render.yaml` (repo-root Render Blueprint targeting `rootDir: backend`)
- **Created:** `backend/PRATYUSH_PHASE7B_RENDER_BACKEND_PREP_REPORT.md` (this report)
- **Modified:** None (all backend code, security controls, API contracts, and frontend files remain untouched)

---

## 5. Actual Verification & Test Results

Executed locally in an isolated Python `3.11.2` virtual environment installed from `backend/requirements.txt`:

### Compilation & Regression Suite
- **`python3 -m compileall -q backend/app backend/tests`:** **`PASS`** (exit code `0`)
- **`pytest -v backend/tests`:** **`105 passed, 1 warning in 1.30s`**
  - Warning (pre-existing, non-blocking): `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.`
  - Includes shutdown cleanup test `test_sync_close_fallback_works_on_shutdown` (`PASS`).

### Render Production Startup Smoke Check (`APP_ENV=production`, `uvicorn app.main:app --host 0.0.0.0 --port 18000`)
Tested with a dummy 49-char signing secret, unreachable `REDIS_URL=redis://127.0.0.1:6399/0`, and `CORS_ORIGINS=https://frontend-ochre-ten-76.vercel.app`:

| Check | Result | Status |
| --- | --- | --- |
| `GET /health` | `200`, `status="ok"`, `service="briefready-backend"`, `version="0.2.0"`, `environment="production"` | `PASS` |
| `GET /api/health` | `200`, `status="ok"`, `environment="production"` | `PASS` |
| `GET /docs` | `404` (disabled in production) | `PASS` |
| `GET /openapi.json` | `404` (disabled in production) | `PASS` |
| `OPTIONS /api/analyze` (`Origin: https://frontend-ochre-ten-76.vercel.app`) | `200`, `Access-Control-Allow-Origin: https://frontend-ochre-ten-76.vercel.app` | `PASS` |
| `OPTIONS /api/analyze` (`Origin: https://unauthorized.example.com`) | `400`, no `Access-Control-Allow-Origin` header | `PASS` |
| `POST /api/analyze` (unreachable Redis in prod) | `503`, `detail="Rate limiting service is unavailable."` (fail-closed; no `NoOpRateLimiter` fallback), `Access-Control-Expose-Headers: X-Request-ID, X-BriefReady-Proof, Retry-After` | `PASS` |
| `SIGTERM` process shutdown | Process terminated cleanly without hanging (shell returned exit code `143` from `wait` after `kill -TERM`) | `PASS` |
| `render.yaml` structural check | Confirmed required keys, `rootDir: backend`, `runtime: python`, `healthCheckPath: /health`, `uvicorn` bind to `0.0.0.0:$PORT`, and Vercel CORS origin (system `PyYAML` not installed, so verified via direct key/value assertions rather than full YAML parser) | `PASS` (line check) |

---

## 6. Deployment Blockers & Remaining Steps Before Live Traffic

1. **Provision Redis & supply `REDIS_URL` in Render (BLOCKER):**
   - Create a Redis 6+/7+ instance (e.g. Render Key Value or external TLS Redis) and set `REDIS_URL` in Render Dashboard. Backend refuses to start without it and returns `503` if Redis is unreachable.
2. **Supply `PROOF_SIGNING_SECRET` and `GEMINI_API_KEY` in Render (BLOCKER):**
   - Set a shared CSPRNG `PROOF_SIGNING_SECRET` (`>= 32` chars) and valid server-side `GEMINI_API_KEY` in Render Dashboard.
3. **Update Vercel `VITE_API_URL` after Render assigns backend URL (BLOCKER):**
   - Once Render publishes `https://<your-render-service>.onrender.com`, set `VITE_API_URL` to that URL (no trailing `/api`) in Vercel and **rebuild/redeploy** the frontend so Vite inlines it.
4. **Verify Render `TRUSTED_PROXY_IPS` (Important before production scale):**
   - Confirm Render's reverse-proxy IP/CIDR ranges from Render documentation and configure `TRUSTED_PROXY_IPS` if you want per-end-user IP rate limiting behind Render's load balancer (never use `/0`). Leaving it blank fails safe by ignoring `X-Forwarded-For`, which may cause users behind the same proxy hop to share a rate-limit bucket.
5. **Confirm Render free-tier sleep vs always-on plan:**
   - Render `free` web services spin down when idle; consider `starter` or higher for production SLA.
6. **Live post-deploy verification (Pending deployment):**
   - After deploying, run live `/api/analyze` → `X-BriefReady-Proof` → `/api/reply-resolve` browser tests from `https://frontend-ochre-ten-76.vercel.app`, verify Redis Lua rate limiting (`429` + `Retry-After`), and verify real Gemini extraction output.
