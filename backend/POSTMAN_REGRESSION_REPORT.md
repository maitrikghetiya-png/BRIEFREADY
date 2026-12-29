# BriefReady Backend Regression & Postman Readiness Report

**Owner:** Pratyush (Member 2 — Backend & Proof Lock Engineering)  
**Scope:** Local regression verification, live HTTP probes (fail-closed `UnavailableExtractor`), security audit, and Postman collection readiness audit.  
**Constraints honoured:** No changes made to `frontend/src/**`, API JSON contracts, Proof Lock validation logic, or backend business logic. No secrets committed. No git commits/pushes performed.

> **Important Note on Postman Execution:** No desktop Postman GUI or Newman CLI runner was executed in this environment. Verification combined `pytest`, Python/Node syntax validation of the exported JSON/JS collection scripts, and live HTTP requests sent directly via `httpx` against a running `uvicorn` instance.

---

## 1. Automated Backend Tests Executed

| Command | Result |
| --- | --- |
| `python3 -m compileall -q backend/app backend/tests` | **Exit 0** (no syntax or bytecode compilation errors) |
| `pytest -v -o cache_dir=/tmp/pytest_cache backend/tests` | **`65 passed, 1 warning in 0.64s`** (0 failed, 0 skipped, 0 errors) |
| Node JS syntax check on all embedded scripts in `BriefReady_Backend.postman_collection.json` | **Exit 0** (10 requests verified after Request 10 fix) |

**Warning observed (non-blocking, upstream):**
- `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.`

**Environment note:** System `python3` (3.11.2) lacked preinstalled `pip`/`ensurepip`, so tests and live probes ran inside an ephemeral `/tmp/briefready-venv` installed from `backend/requirements.txt`, which was removed afterward.

---

## 2. Live HTTP Endpoint Verification

A live `uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 18000` instance was started with `APP_ENV=development` and a throwaway in-memory `PROOF_SIGNING_SECRET` (port `18000` was used because port `8000` is occupied by an unrelated platform service inside this container). No real Gemini extractor is wired, so `UnavailableExtractor` was active.

| Probe | Request | HTTP Status | Key Response / Header Verification |
| --- | --- | --- | --- |
| R1 | `GET /health` | **`200`** | `X-Request-ID` present; `{"status":"ok","service":"briefready-backend","version":"0.2.0","environment":"development"}` |
| R2 | `GET /api/health` | **`200`** | `X-Request-ID` present; matching `HealthResponse` payload |
| R3 | `POST /api/analyze` (valid message, no Gemini) | **`503`** | `X-BriefReady-Proof` absent; `{"detail":"Extraction service is unavailable."}` |
| R4 | `POST /api/analyze` (`{}`) | **`422`** | `{"detail":"message: Field required"}` |
| R5 | `POST /api/analyze` (12,001 chars) | **`422`** | `{"detail":"message: Value error, Client message exceeds maximum allowed length."}` (input not echoed) |
| R5b | `POST /api/analyze` (> 262,144-byte body) | **`413`** | `{"detail":"Request body exceeds maximum allowed size."}` |
| R6a | `POST /api/reply-resolve` (valid signed proof, no Gemini) | **`503`** | Proof passed verification; extractor failed closed with `{"detail":"Extraction service is unavailable."}` |
| R7 | `POST /api/reply-resolve` (missing `X-BriefReady-Proof`) | **`401`** | `{"detail":"Missing evidence proof token."}` |
| R8 | `POST /api/reply-resolve` (`invalid-payload.invalid-signature`) | **`403`** | `{"detail":"Invalid evidence proof token."}` |
| R9 | `POST /api/reply-resolve` (valid token + tampered `requirements[0].quote`) | **`403`** | `{"detail":"Evidence integrity check failed."}` |
| R10a | `POST /api/reply-resolve` (`REPLACE_WITH_EXPIRED_SIGNED_PROOF_TOKEN`) | **`403`** | `{"detail":"Invalid evidence proof token."}` (signature/format checked before `exp`) |
| R10b | `POST /api/reply-resolve` (correctly signed expired token) | **`401`** | `{"detail":"Evidence proof token has expired."}` |
| R10c | `POST /api/reply-resolve` (expired token with corrupted signature) | **`403`** | `{"detail":"Invalid evidence proof token."}` (confirms signature is checked before `exp`) |
| CORS | `OPTIONS /api/analyze` (`Origin: http://localhost:3000`) | **`200`** | `access-control-allow-origin: http://localhost:3000`; allows `X-BriefReady-Proof` and `X-Request-ID` |

---

## 3. Postman Collection Audit (All 10 Requests)

Audited `BriefReady_Backend.postman_collection.json` and `BriefReady_Local.postman_environment.json` against `main.py`, `routers/analyze.py`, `routers/reply_resolve.py`, `schemas.py`, and `services/evidence_proof.py`:

| # | Request | Audit Status | Notes |
| --- | --- | --- | --- |
| 1 | `GET /health` | Pass | Matches `HealthResponse` keys and `X-Request-ID` header. |
| 2 | `GET /api/health` | Pass | Matches `HealthResponse` keys and `X-Request-ID` header. |
| 3 | `POST /api/analyze — valid request` | Pass | Accepts `200` (validates full `AnalyzeResponse`, forces `original_message`, validates `<p1>.<p2>` header format, captures `proof_token`, `analysis_id`, `original_message`, and `requirements_snapshot`) or `503` (safe unavailable/timeout detail without overwriting env vars). |
| 4 | `POST /api/analyze — missing message` | Pass | Expects `422` and `detail` referencing `message`. Matches live probe. |
| 5 | `POST /api/analyze — oversized message` | Pass | Pre-request sets 12,001-char `message` (`> 12,000` limit); expects `422` with short safe `detail` (`< 500` chars). Matches live probe. |
| 6 | `POST /api/reply-resolve — valid request structure` | Pass | Uses exact captured env snapshot via request-local vars; expects `200` (valid `ReplyResolveResponse` + contradiction cannot be `confirmed`) or `503` when `proof_token` is present, and `401` (`Missing evidence proof token.`) when `proof_token` is empty. |
| 7 | `POST /api/reply-resolve — missing proof token` | Pass | Omits header; expects exact `401` `Missing evidence proof token.`. Matches live probe. |
| 8 | `POST /api/reply-resolve — invalid proof token` | Pass | Sends `invalid-payload.invalid-signature`; expects exact `403` `Invalid evidence proof token.`. Matches live probe. |
| 9 | `POST /api/reply-resolve — tampered requirement metadata` | Pass | Deep-clones `requirements_snapshot` into request-local `tampered_requirements_json`, mutates signed fields, asserts env `requirements_snapshot` is unchanged, expects `403` `Evidence integrity check failed.` with `proof_token` (or `401` without it). |
| 10 | `POST /api/reply-resolve — expired token scenario` | **Fixed** | Previously accepted `oneOf([401, 403])` for both empty and placeholder headers. Tightened so empty header asserts exact `401` `Missing evidence proof token.`, placeholder string asserts exact `403` `Invalid evidence proof token.`, and a real expired signed token asserts exact `401` `Evidence proof token has expired.`. |

**Defect Fixed (collection only):**
- `BriefReady_Backend.postman_collection.json` (Request 10 test script): replaced the loose `oneOf([401, 403])` placeholder assertion with exact status and `detail` matching per root cause. Re-validated JSON and JS syntax afterward.

---

## 4. Security Verification

- **Original message & signed requirements preserved:** `evidence_proof.py` hashes UTF-8 `original_message` and canonical JSON of `requirements` (`id`, `name`, `status`, `quote`, `quote_verified`, sorted deduplicated `impact`, `source`, `previous_quote`, `user_reviewed`, sorted by `id`) and binds `analysis_id`, `iat`, `exp`, and `v=1`. Confirmed via `test_analyze_to_reply_resolve_http_round_trip_and_tamper_blocks_extractor` and live probe `R9`.
- **Tampering does not mutate saved snapshot:** Request 9 clones `requirements_snapshot` into execution-scoped `pm.variables` and explicitly asserts the environment variable equals its pre-request value.
- **Invalid signatures rejected:** Constant-time `hmac.compare_digest` rejects malformed and wrong-signature tokens with `403` before extractor execution (confirmed in `R8`, `R10a`, `R10c`).
- **Expiry checked strictly after signature verification:** Confirmed by `evidence_proof.py:127-144` and live probes `R10b` (`401`) vs `R10c` (`403`).
- **Untrusted Gemini status cannot become authoritative:** Verified in `proof_lock.py` and `reply_resolver.py` — AI `status`, `proposed_status`, and `quote_verified` are ignored; `/api/analyze` unconditionally forces `source=original_message`; contradictions force `unclear` (or `missing` if reply quote unverified); fabricated/empty/cross-source/mid-word quotes become `missing`; negated/vague/invalid-date quotes become `unclear`; user-added items are excluded from ranking and reply resolution.
- **No secrets in Postman environment:** `BriefReady_Local.postman_environment.json` contains only `base_url = http://localhost:8000` and four empty runtime variables (`proof_token`, `analysis_id`, `original_message`, `requirements_snapshot`).
- **Production fail-fast controls:** Confirmed in `pytest` (`TestProductionStartupHardening`) that `production`/`prod` reject missing, blank, or `< 32`-char `PROOF_SIGNING_SECRET` (without leaking the value) and reject missing or `NoOpRateLimiter` rate limiters.

---

## 5. Known Limitations

- **Live Postman / Newman run not executed:** Postman GUI/Newman CLI is unavailable in this container; HTTP behavior was verified via `httpx` + `uvicorn` and `TestClient`, and Postman scripts were syntax-checked with `node`.
- **Port 8000 collision inside this container:** Live `uvicorn` probes used `127.0.0.1:18000` rather than `localhost:8000`.
- **Upstream Starlette warning:** `TestClient` emits a deprecation warning recommending `httpx2` instead of `httpx`.
- **Request 10 requires manual expired signed token:** Because HMAC signature is verified before `exp`, the placeholder header intentionally checks `403`; asserting `401` (`Evidence proof token has expired.`) requires supplying a locally signed expired token (documented in `backend/POSTMAN_TESTING_GUIDE.md`).

---

## 6. Remaining Integration Blockers

1. **Member 3 (Shubham) — Real Gemini `RequirementExtractor`:** Not yet wired into `create_app(extractor=...)`. Until integrated, `POST /api/analyze` and post-proof `POST /api/reply-resolve` correctly fail closed with HTTP `503`.
2. **Member 1 (Maitrik) — Frontend Proof Header Handoff:** `frontend/src/**` must capture `X-BriefReady-Proof` from `/api/analyze`, preserve an immutable analyzed `requirements` snapshot separate from user-added/edited items, and send both back to `POST /api/reply-resolve`.
3. **Production `RateLimiter` Implementation:** A concrete non-`NoOpRateLimiter` implementation (e.g., Redis sliding window) must be injected via `create_app(rate_limiter=...)` when deploying with `APP_ENV=production` or `prod`, along with an explicit `>= 32`-character `PROOF_SIGNING_SECRET` and properly scoped `TRUSTED_PROXY_IPS` if behind a reverse proxy.
