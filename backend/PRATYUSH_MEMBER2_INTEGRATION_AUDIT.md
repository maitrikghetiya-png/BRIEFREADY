# BriefReady — Member 2 Backend Integration Audit Report

**Author:** Pratyush (Member 2 — Backend & Proof Lock Engineering)  
**Scope:** Integration audit of Shubham's (Member 3) Gemini extraction commits (`49aa118`, `1976c86`) against the existing FastAPI backend, Proof Lock verification engine, HMAC evidence controls, test suite, and production readiness posture.  
**Constraints honored:** Read-only audit. No backend business logic, Gemini implementation, frontend files, or API contracts were modified. No rate limiter was implemented. No commits, pushes, or merges were performed.

---

## 1. Executive Summary

- **Existing Proof Lock & HMAC architecture remains intact** and continues to enforce `NO QUOTE, NO CONFIRMED`, strict source separation, contradiction handling, and tamper-evident `X-BriefReady-Proof` verification before reply extraction.
- **Automated backend regression suite:** **`65 passed, 1 warning in 0.95s`** (actually executed in this environment via an ephemeral Python 3.11 venv with `backend/requirements.txt`, including `google-genai==1.75.0`).
- **Gemini integration has 3 medium-priority defects/gaps** (reproduced `ExtractorError` `502` on `source=null` or invalid `source`, zero dedicated unit tests for `gemini_extraction.py`, and ambient `os.getenv("GEMINI_API_KEY")` fallback ignoring explicit `Settings(gemini_api_key=None)`) plus several low-priority hardening and documentation drift items.
- **Production rate limiting blocker:** The repository contains **only `NoOpRateLimiter`** (development/test only). **No shared Redis-backed `RateLimiter` exists yet.** Production startup (`production` / `prod`) properly fails fast until a real limiter is injected.

---

## 2. Critical Invariants Verification

| # | Invariant | Status | Verification Notes |
| --- | --- | --- | --- |
| 1 | Gemini only proposes untrusted candidate requirements | **PASS** | `GeminiRequirementExtractor` returns `UntrustedCandidateRequirement` / `UntrustedReplyCandidate`. |
| 2 | Gemini never decides authoritative status | **PASS** | `proof_lock.py` ignores AI-supplied `status`, `proposed_status`, and `quote_verified`. |
| 3 | No quote means no Confirmed | **PASS** | Empty, whitespace, fabricated, or unmatched quotes resolve to `missing` (`quote_verified=False`). |
| 4 | Original-message and reply-message evidence remain separate | **PASS** | `analyze.py` forces `source=ORIGINAL_MESSAGE`; `reply_resolver.py` verifies `old_quote` strictly against `original_message` and `new_quote` strictly against `reply_message`; cross-source quotes are rejected. |
| 5 | Fabricated quotes cannot pass Proof Lock | **PASS** | Case-insensitive verbatim substring matching with alphanumeric word boundaries (`text_normalization.py`); no fuzzy matching. |
| 6 | Contradictions cannot be silently ignored | **PASS** | `reply_resolver.py` combines AI `contradiction` with deterministic `detect_contradiction` (currency/year/provider/negation/switch checks) and falls back to verifying `existing_req.quote` when AI `old_quote` is corrupted. Contradictions resolve to `unclear` (or `missing` if reply quote unverified). |
| 7 | User-added requirements cannot become Gemini-confirmed | **PASS (minor gap)** | `analyze.py` forces `ORIGINAL_MESSAGE`; `reply_resolver.py:265-269` skips `USER_ADDED` / `ADDED_BY_YOU`; `ranking.py` excludes user-added items. *Minor privacy gap:* `gemini_extraction.py:186-194` still sends user-added items in `existing_requirements` to Gemini instead of filtering them out first. |
| 8 | Evidence proof tokens validated before reply resolution | **PASS** | `reply_resolve.py:73-88` calls `verify_evidence_proof_token(...)` before `extractor.extract_reply_updates(...)`. |
| 9 | Tampered requests are rejected | **PASS** | Missing/expired tokens → `401`; malformed/invalid signature/mismatched `analysis_id`, `original_message`, or canonical `requirements` → `403`; oversized body → `413`; duplicate IDs/bounds → `422`. |
| 10 | API keys and user messages not leaked in logs or errors | **PASS (minor caveat)** | `config.py` uses `repr=False` for `gemini_api_key` and `proof_signing_secret`; `gemini_extraction.py` has no secret/message logging and raises static messages; `main.py` logs metadata only and strips echoed input on `422`/`500`. *Minor caveat:* `genai.Client(...)` (`gemini_extraction.py:94`) and `response.text` (`line 136`) run outside `try/except` (any unexpected error still becomes a safe generic `500` via `unhandled_exception_handler`). |

---

## 3. Gemini Integration Findings (`gemini_extraction.py` & Prompt)

### Medium-Priority Findings
1. **Valid-per-prompt `source: null` or invalid `source` triggers HTTP `502` (`gemini_extraction.py:166-172`):**
   - `GeminiRequirementItem.source` is typed `str | None = None`, and `requirement_extraction_v1.txt:72` permits `null` values, while `UntrustedCandidateRequirement.source` requires a non-null `EvidenceSource` enum.
   - **Reproduced in Python (read-only fake-client probe):**
     - `source=None` → `ExtractorError: Gemini returned an invalid requirement candidate.` (HTTP `502`)
     - `source="client_message"` → `ExtractorError: Gemini returned an invalid requirement candidate.` (HTTP `502`)
   - Because `analyze.py:94-96` unconditionally overrides `source=EvidenceSource.ORIGINAL_MESSAGE` anyway, normalizing/dropping `source` before validating `UntrustedCandidateRequirement` would prevent avoidable `502` failures without weakening security.
2. **No unit tests for `GeminiRequirementExtractor` or prompt fixtures:**
   - `backend/tests/` contains `test_api.py`, `test_endpoints.py`, `test_proof_lock.py`, and `test_security_regression.py` (all using stub/dummy extractors or `extractor=None`).
   - `backend/tests/fixtures/gemini_evaluation_v1.json` exists, but no automated test exercises `GeminiRequirementExtractor` or evaluates structured output mapping, error mapping, `USER_ADDED` exclusion, or prompt-fixture compatibility.
3. **Environment variable fallback overrides explicit `Settings(gemini_api_key=None)` (`gemini_extraction.py:80-82`):**
   - `self.api_key = self.settings.gemini_api_key or os.getenv("GEMINI_API_KEY")` bypasses explicit `gemini_api_key=None` passed via `Settings(...)` (e.g., in isolated tests if a host shell exports `GEMINI_API_KEY`).

### Low-Priority Findings
4. **`genai.Client(...)` and `response.text` sit outside `try/except` (`gemini_extraction.py:94, 136`):** Provider SDK init failures or `response.text` raising `ValueError` on blocked/empty candidates would surface as `500` instead of static `503`/`502`.
5. **`USER_ADDED` requirements are sent to Gemini (`gemini_extraction.py:186-194`):** Although `reply_resolver.py` still drops them downstream, private user-added items should be excluded before building `existing_requirements`.
6. **Untrusted fields included in Gemini `response_schema` (`gemini_extraction.py:30-57`):** `status`, `proposed_status`, and `quote_verified` appear in the structured output schema even though `requirement_extraction_v1.txt:22-24` instructs Gemini never to generate them. (Safe because Proof Lock ignores them, but removing them from Gemini's output schema tightens the contract.)
7. **Prompt source guidance is overly broad (`requirement_extraction_v1.txt:77-83`):** Lists `original_message`, `reply_message`, and `added_by_you` globally instead of scoping `original_message_extraction` strictly to `original_message`.
8. **Protocol/typing & import hygiene (`main.py:22, 110`, `gemini_extraction.py:183`):**
   - `main.py` unconditionally imports `google.genai` at module import time.
   - `create_app(..., extractor: RequirementExtractor | None = _DEFAULT_EXTRACTOR)` assigns `object()` to a typed `RequirementExtractor | None` default.
   - `extract_reply_updates` annotates `requirements: list[RequirementItem]` instead of `Sequence[RequirementItem]` (protocol parameter variance).
   - `isinstance(GeminiRequirementExtractor(), RequirementExtractor)` still returns `True` at runtime.
9. **Model config & `.env.example` drift (`config.py:61`):**
   - `gemini_model` defaults to `"gemini-3.5-flash-lite"`, which is **not** documented in `backend/.env.example`. No live Gemini API request was made in this audit, so model availability/access with the team's key remains unverified.
10. **Documentation drift:**
    - `backend/README.md:74` shows `GeminiRequirementExtractor(api_key=settings.gemini_api_key)`, which does not match `__init__(settings=..., client=..., model=...)`.
    - `backend/RELEASE_CHECKLIST.md` still shows Shubham's Gemini tasks unchecked.

---

## 4. Regression Test Results (Actually Executed)

Python `3.11.2` is available in this environment (`pip`/`ensurepip` are absent in the base image, so tests ran inside a temporary `/tmp/briefready-venv` installed from `backend/requirements.txt` and deleted afterward).

| Check | Command | Actual Result |
| --- | --- | --- |
| Bytecode compilation | `python3 -m compileall -q backend/app backend/tests` | **Exit 0** |
| Full backend test suite (`test_api.py`, `test_endpoints.py`, `test_proof_lock.py`, `test_security_regression.py`) | `pytest -v -o cache_dir=/tmp/pytest_cache backend/tests` | **`65 passed, 1 warning in 0.95s`** (0 failed, 0 skipped) |
| Installed `google-genai` SDK | `importlib.metadata.version("google-genai")` | **`1.75.0`** |
| Protocol conformance | `isinstance(GeminiRequirementExtractor(), RequirementExtractor)` | **`True`** |
| Read-only `source=None` probe | `GeminiRequirementExtractor(client=fake).extract_requirements(...)` | Raised **`ExtractorError`** (`502` defect confirmed) |
| Read-only `source="client_message"` probe | `GeminiRequirementExtractor(client=fake).extract_requirements(...)` | Raised **`ExtractorError`** (`502` defect confirmed) |
| Default wiring check (`app_env="test"`) | `create_app(settings=Settings(_env_file=None, app_env="test"))` | `extractor=GeminiRequirementExtractor`, `rate_limiter=NoOpRateLimiter` |

**Warning observed (non-blocking, upstream):** `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.`

**Not executed:** Live calls to the Gemini API (no `GEMINI_API_KEY` configured / read-only audit) and live Postman GUI / Newman execution.

---

## 5. Production Readiness Inspection

| Control | Status | Findings |
| --- | --- | --- |
| `PROOF_SIGNING_SECRET` validation | **PASS** | `production` / `prod` fail fast if missing, blank, or `< 32` chars without echoing the secret; ephemeral CSPRNG strictly limited to `development` / `test`. |
| CORS allowlist | **PASS** | Strict `http`/`https` allowlist in `config.py`; rejects `*` and `null`; allows and exposes `X-Request-ID` and `X-BriefReady-Proof`. |
| Trusted proxy validation | **PASS** | `TRUSTED_PROXY_IPS` validates IP/CIDR entries and rejects `/0`; `resolve_client_ip` reads `X-Forwarded-For` right-to-left only when the immediate peer is trusted. |
| Request size limits | **PASS** | `BodySizeLimitMiddleware` enforces `262,144` bytes (`413`); Pydantic + routers enforce `12,000` chars (`422`) and `max_requirements=100`. |
| Extractor timeout | **PASS** | `asyncio.wait_for` enforces `EXTRACTOR_TIMEOUT_SECONDS=20.0` (bounds `0.1`–`120.0`), returning static `503`. |
| Production docs exposure | **PASS** | `/docs`, `/redoc`, and `/openapi.json` are disabled when `APP_ENV` is `production` or `prod`. |
| Production `RateLimiter` | **MISSING (Blocker)** | **Only `NoOpRateLimiter` exists.** No Redis or shared distributed `RateLimiter` implementation is present anywhere in `backend/`. `create_app()` correctly rejects `None` and `NoOpRateLimiter` in `production` / `prod`. |

---

## 6. Missing Features & Integration Blockers

1. **Shared Production `RateLimiter` (Member 2):** No Redis-backed (or equivalent shared) implementation of the `RateLimiter` protocol exists yet.
2. **Gemini Extractor Unit & Evaluation Tests:** `gemini_extraction.py` has no automated tests in `backend/tests/`, and `gemini_evaluation_v1.json` is not wired into a test runner.
3. **Frontend Proof-Token Handoff (Member 1 — Maitrik):** `frontend/src/**` was not modified in this audit; confirm/verify frontend capture of `X-BriefReady-Proof`, immutable `signedRequirements` snapshot, and `401`/`403` handling before release.
4. **Live Gemini Smoke Test:** Verify `gemini_model` (`gemini-3.5-flash-lite` in `config.py:61`) against the real Gemini API in a staging environment with `GEMINI_API_KEY`.

---

## 7. Recommended Next Implementation Steps (Awaiting Approval)

1. **Fix `gemini_extraction.py` source normalization & safety boundaries (small surgical patch, coordinate with Shubham):**
   - Strip/default `source` to `original_message` before `UntrustedCandidateRequirement.model_validate` so `source: null` or non-enum AI labels do not trigger `502`.
   - Exclude `USER_ADDED` / `ADDED_BY_YOU` requirements before building the outbound `existing_requirements` payload.
   - Move `genai.Client(...)` and `response.text` inside safe `try/except` blocks returning `ExtractorUnavailableError` / `ExtractorError`.
   - Stop falling back to `os.getenv("GEMINI_API_KEY")` when `settings` is explicitly provided (or rely solely on `Settings`).
2. **Add `backend/tests/test_gemini_extraction.py`:** Mock-client tests covering valid extraction, `source=null`/invalid `source`, malformed/empty responses, blocked `response.text`, `USER_ADDED` exclusion, provider failure mapping, and Proof Lock end-to-end enforcement with `GeminiRequirementExtractor`.
3. **Implement a real shared Redis-backed `RateLimiter` (Member 2):** Add optional/pluggable Redis sliding-window limiter implementing `RateLimiter`, configurable via `REDIS_URL` (keeping `NoOpRateLimiter` strictly dev/test-only), with tests.
4. **Update config & docs:** Document `GEMINI_MODEL` in `backend/.env.example`, fix `GeminiRequirementExtractor(...)` example in `backend/README.md`, and update `backend/RELEASE_CHECKLIST.md` after verifying live Gemini behavior and frontend handoff.
5. **Run staging smoke test + live Postman collection** with real `GEMINI_API_KEY` and verify Requests `1`–`10` end-to-end.
