# BriefReady — Phase 2A Gemini Integration Hardening Report

**Author:** Pratyush (Member 2 — Backend & Proof Lock Engineering)  
**Baseline:** `65 passed, 1 warning` (`backend/PRATYUSH_MEMBER2_INTEGRATION_AUDIT.md`)  
**Constraints honored:** No frontend files modified. No API contracts, Proof Lock rules, or HMAC signing logic changed. No commits, pushes, merges, or publishes performed.

---

## 1. Files Modified / Created

- **Modified:** `backend/app/services/gemini_extraction.py`
- **Modified:** `backend/.env.example`
- **Created:** `backend/tests/test_gemini_extraction.py` (22 new test cases)
- **Created:** `backend/PRATYUSH_GEMINI_HARDENING_REPORT.md`

---

## 2. Issues Fixed

### Task 1 — API Key Isolation
- Removed `os.getenv("GEMINI_API_KEY")` fallback and unused `os` import in `backend/app/services/gemini_extraction.py`.
- `GeminiRequirementExtractor.__init__` now reads strictly from `self.settings.gemini_api_key` (central `Settings` configuration handles environment/`.env` loading) and normalizes whitespace-only values to `None`.
- Explicitly supplied `Settings(gemini_api_key=None)` now stays `None` even when `GEMINI_API_KEY` is present in `os.environ`.

### Task 2 — Source Validation
- In `extract_requirements`, untrusted Gemini `source` attribution is overridden to `EvidenceSource.ORIGINAL_MESSAGE` before `UntrustedCandidateRequirement.model_validate(...)`.
- `source=null`, `"client_message"`, `"unknown_source"`, `"reply_message"`, and `"added_by_you"` no longer raise avoidable `ExtractorError` (`502`) responses and cannot spoof ownership or reply provenance.
- Original-message and reply-message separation remains strictly enforced by `analyze.py`, `reply_resolver.py`, and `proof_lock.py`.

### Task 3 — `USER_ADDED` / `ADDED_BY_YOU` Exclusion
- In `extract_reply_updates`, requirements with `source == EvidenceSource.USER_ADDED` or `status == RequirementStatus.ADDED_BY_YOU` are filtered out **before** building `existing_requirements` or calling Gemini.
- `requirement_map` is constructed strictly from `client_requirements`, so even if Gemini replays a user-added requirement ID, it is dropped before reaching `reply_resolver.py`.
- When all requirements are user-added, `extract_reply_updates` returns `[]` without making an outbound Gemini call.
- Updated `extract_reply_updates` parameter annotation to `Sequence[RequirementItem]` to match the `RequirementExtractor` protocol.

### Task 4 — SDK Error Handling & Secret Non-Leakage
- Wrapped `genai.Client(api_key=self.api_key)` inside `try/except Exception` raising static `ExtractorUnavailableError("Gemini client initialization failed.") from None`.
- Changed provider request failures to raise `ExtractorUnavailableError("Gemini provider request failed.") from None`.
- Wrapped `response.text` property access inside `try/except Exception` raising static `ExtractorError("Gemini response text could not be read.") from None`.
- Treated `None`, empty, whitespace-only, or non-string `response.text` as `ExtractorError("Gemini returned an empty response.")`.
- Cleared chained exception causes (`from None`) on SDK/validation errors to avoid leaking raw SDK error text or keys in tracebacks.
- Preserved `asyncio.TimeoutError` handling in routers (`503`, `"Extraction service timed out."`) and did not add any fallback requirement fabrication.

### Task 5 — Environment Documentation
- Updated `backend/.env.example` to document both `GEMINI_API_KEY=` and `GEMINI_MODEL=gemini-3.5-flash-lite` (matching the existing `Settings` default in `backend/app/config.py`). No real secrets included.

---

## 3. Tests Executed & Actual Results

Executed in this environment using Python `3.11.2` (temporary `/tmp/briefready-venv` installed from `backend/requirements.txt`, removed afterward):

| Command | Result |
| --- | --- |
| `python3 -m compileall -q backend/app backend/tests` | **Exit 0** |
| `pytest -v -o cache_dir=/tmp/pytest_cache backend/tests` | **`87 passed, 1 warning in 0.97s`** (0 failed, 0 skipped) |

**Warning observed (pre-existing, upstream):**
- `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.`

**New coverage added in `backend/tests/test_gemini_extraction.py` (22 tests):**
- Explicit `Settings(gemini_api_key=None)` isolation against `os.environ["GEMINI_API_KEY"]`.
- Missing / empty / whitespace-only key raising `ExtractorUnavailableError`.
- Environment key loading via `Settings`.
- `source=None`, `"client_message"`, `"unknown_source"`, `"reply_message"`, and `"added_by_you"` normalized to `original_message`.
- Unexpected top-level and item-level Gemini JSON fields ignored cleanly.
- `USER_ADDED` / `ADDED_BY_YOU` excluded from outbound Gemini payload, replayed IDs dropped, and zero Gemini call when only user-added items exist.
- `genai.Client(...)` init failure → `ExtractorUnavailableError` (`503`), no secret leak, `__cause__ is None`.
- `response.text` access failure → `ExtractorError` (`502`), no secret leak, `__cause__ is None`.
- Provider outage / 429 / auth error → `ExtractorUnavailableError` (`503`), no secret leak.
- Empty, whitespace, `None`, and malformed JSON responses → `ExtractorError`.
- Timeout preservation (`503`, `"Extraction service timed out."`).
- End-to-end `/api/analyze` → real `X-BriefReady-Proof` header → `/api/reply-resolve` Proof Lock compatibility overriding untrusted AI `status`, `quote_verified`, and `source`.

---

## 4. Remaining Limitations

- **No live Gemini API call executed:** All tests use fake Gemini clients/responses; `GEMINI_MODEL=gemini-3.5-flash-lite` still needs live staging verification with a real `GEMINI_API_KEY`.
- **Production `RateLimiter` not yet implemented:** Only `NoOpRateLimiter` exists (blocked at startup in `production`/`prod`); a shared Redis-backed limiter remains pending for a separate phase.
- **Unchanged prompt/schema minor items:** `requirement_extraction_v1.txt` and `GeminiRequirementItem`/`GeminiReplyItem` structured schemas were left untouched to preserve Shubham's work; `backend/README.md:74` still shows the old `GeminiRequirementExtractor(api_key=...)` example.
- **Frontend handoff:** Verification of `frontend/src/**` `X-BriefReady-Proof` capture and immutable snapshot preservation remains pending under Member 1.
