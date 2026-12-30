# BriefReady — Phase 2B Redis Rate Limiter Report

**Author:** Pratyush (Member 2 — Backend & Proof Lock Engineering)  
**Baseline:** `87 passed, 1 warning` (`backend/PRATYUSH_GEMINI_HARDENING_REPORT.md`)  
**Constraints honored:** No frontend files modified. No API JSON contracts, Proof Lock rules, HMAC signing logic, or Gemini extraction behavior changed. No in-memory or `NoOpRateLimiter` fallback in production. No commits, pushes, merges, or deployments performed.

---

## 1. Files Modified / Created

- **Modified:** `backend/requirements.txt` (added `redis>=5.0.0,<6.0.0`)
- **Modified:** `backend/app/config.py` (added validated Redis & per-endpoint rate-limit settings)
- **Modified:** `backend/app/services/rate_limiter.py` (implemented `RedisRateLimiter`, `RateLimitDecision`, `RateLimiterUnavailableError`, atomic Lua sliding-window script, safe `503` and `429` + `Retry-After` handling)
- **Modified:** `backend/app/main.py` (production `REDIS_URL` auto-wiring, `lifespan` Redis client shutdown, `exc.headers` preservation in `http_exception_handler`, CORS `expose_headers` including `Retry-After`)
- **Modified:** `backend/.env.example` (documented Redis & rate-limit variables without real credentials)
- **Modified:** `backend/README.md` (fixed outdated `GeminiRequirementExtractor(api_key=...)` example to `GeminiRequirementExtractor(settings=settings)` and updated Redis rate limiter docs)
- **Created:** `backend/tests/test_rate_limiter.py` (18 new tests)
- **Created:** `backend/PRATYUSH_REDIS_RATE_LIMITER_REPORT.md`

---

## 2. Redis Configuration Variables (`backend/app/config.py` & `.env.example`)

| Variable | Default | Validation / Notes |
| --- | --- | --- |
| `REDIS_URL` | `None` (required in `production`/`prod` unless custom `RateLimiter` injected) | `repr=False`. Allows only `redis://`, `rediss://` (with hostname), or `unix://` (with socket path). Error messages never echo URL or credentials. |
| `RATE_LIMIT_KEY_PREFIX` | `briefready:rl` | Non-empty, no whitespace. |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Integer `1`–`86400`. |
| `RATE_LIMIT_ANALYZE_MAX_REQUESTS` | `10` | Integer `1`–`10000` (independent bucket for `POST /api/analyze`). |
| `RATE_LIMIT_REPLY_RESOLVE_MAX_REQUESTS` | `20` | Integer `1`–`10000` (independent bucket for `POST /api/reply-resolve`). |
| `RATE_LIMIT_REDIS_TIMEOUT_SECONDS` | `2.0` | Float `0.1`–`30.0` (connect & socket timeout). |

---

## 3. Architecture & Atomic Enforcement

- **Shared Redis key format:** `<prefix>:<bucket>:<sha256(client_ip)[:32]>`
  - Canonical route buckets: `/api/analyze` → `analyze`, `/api/reply-resolve` → `reply_resolve` (trailing slashes normalized so `/api/analyze/` shares the `analyze` bucket).
  - Client IP resolved via existing `resolve_client_ip(request, settings.trusted_proxy_networks)` — `X-Forwarded-For` is ignored unless the immediate socket peer is in `TRUSTED_PROXY_IPS`, and then traversed right-to-left.
  - Client IPs are SHA-256 hashed inside Redis keys to avoid key injection and avoid storing raw IPs in key names.
- **Atomic Lua sliding-window log (`_SLIDING_WINDOW_LUA`):**
  1. Reads Redis server `TIME` (eliminating clock skew across multiple backend instances).
  2. Removes expired entries with `ZREMRANGEBYSCORE`.
  3. Checks current window cardinality with `ZCARD`.
  4. If `count >= max_requests`, computes remaining wait time from the oldest entry in the window and returns `{0, retry_after_ms}` without recording the rejected request.
  5. Otherwise inserts a unique `uuid4().hex` member with `ZADD` (preventing same-millisecond overwrites across concurrent workers), refreshes `PEXPIRE`, and returns `{1, 0}`.
- **Backward compatibility:** Existing `RateLimiter` protocol (`allow_request(key, route) -> bool`) and `NoOpRateLimiter` remain intact. `RedisRateLimiter` implements both `check_request(...) -> RateLimitDecision` and `allow_request(...) -> bool`, plus `async def close() -> None` (`aclose()` with sync `close()` fallback).

---

## 4. Production Startup, Shutdown & HTTP Behavior

- **Production startup (`APP_ENV=production` or `prod`):**
  - Rejects explicit `NoOpRateLimiter` with `ValueError` even if `REDIS_URL` is configured.
  - When `rate_limiter=None` and `REDIS_URL` is configured, automatically builds `RedisRateLimiter.from_settings(app_settings)`.
  - When `rate_limiter=None` and `REDIS_URL` is missing/blank, fails fast with `ValueError`.
- **Development / test:** Continues allowing default `NoOpRateLimiter` when `REDIS_URL` is unset and no custom limiter is injected.
- **Graceful shutdown:** FastAPI `lifespan` awaits `app.state.rate_limiter.close()` on exit (errors are logged by type only, never exposing credentials or URLs).
- **HTTP `429`:** Returns `{"detail": "Rate limit exceeded. Please try again later."}` with integer `Retry-After` header (`max(1, ceil(retry_after_ms / 1000))`). Fixed `http_exception_handler` in `main.py` to forward `exc.headers` (previously dropped) and added `Retry-After` to CORS `expose_headers`.
- **HTTP `503` on Redis failure:** Any Redis runtime exception or malformed `eval` response raises `RateLimiterUnavailableError` (`from None`), logs only static bucket + error class name, and returns `{"detail": "Rate limiting service is unavailable."}`. Never falls back to `NoOpRateLimiter` or in-memory counters.

---

## 5. Tests Executed & Actual Results

Executed in this environment using Python `3.11.2` (temporary `/tmp/briefready-venv` installed from updated `backend/requirements.txt`, removed afterward):

| Command | Result |
| --- | --- |
| `python3 -m compileall -q backend/app backend/tests` | **Exit 0** |
| `pytest -v -o cache_dir=/tmp/pytest_cache backend/tests` | **`105 passed, 1 warning in 1.48s`** (0 failed, 0 skipped) |

**Warning observed (pre-existing, upstream):**
- `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.`

**New test coverage (`backend/tests/test_rate_limiter.py` — 18 tests):**
- Missing `REDIS_URL` rejection and invalid URL rejection without leaking credentials.
- `REDIS_URL` hidden from `repr(settings)` and invalid `RATE_LIMIT_KEY_PREFIX` rejection.
- `RedisRateLimiter.from_settings` wiring with socket timeouts and `decode_responses=False`.
- Shared Redis atomic enforcement across two separate `RedisRateLimiter` instances, unique member IDs, hashed IP keys, trailing-slash normalization, and window rollover.
- Independent limits for `/api/analyze` and `/api/reply-resolve`, HTTP `429`, `Retry-After` header, and CORS `Access-Control-Expose-Headers`.
- Redis runtime failure returning safe HTTP `503` without leaking credentials or hostnames; malformed `eval` output returning `RateLimiterUnavailableError`.
- Production rejection of missing `REDIS_URL` and explicit `NoOpRateLimiter`; automatic `RedisRateLimiter` creation in production when `REDIS_URL` is set.
- FastAPI `lifespan` closing Redis client on shutdown (`aclose()`), plus synchronous `close()` fallback test.
- Development/test compatibility with default `NoOpRateLimiter`.
- Trusted-proxy `X-Forwarded-For` handling and untrusted-peer spoofing protection against `RedisRateLimiter`.

*(Initial test run had 1 test assertion failure checking `Access-Control-Expose-Headers` on an `OPTIONS` preflight rather than the actual CORS `POST` response; corrected the assertion to check the blocked `POST` response with `Origin`, and all 105 tests passed.)*

---

## 6. Remaining Limitations

- **No live Redis server binary in this environment:** Unit tests used an in-memory controlled Redis double enforcing the same sliding-window contract. Execute a live staging test against Redis 6+/7+ before production deployment to verify Lua script execution end-to-end (including TLS `rediss://` if used).
- **No live Gemini API call:** Still pending staging verification with real `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite`.
- **Frontend integration:** Member 1's `X-BriefReady-Proof` capture, immutable `signedRequirements` snapshot, and `429` (`Retry-After`) / `503` handling remain separate frontend verification items.
