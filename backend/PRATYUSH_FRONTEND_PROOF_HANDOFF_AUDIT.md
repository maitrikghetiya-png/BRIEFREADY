# BriefReady — Phase 3A Frontend Proof Lock Integration Audit

**Author:** Pratyush (Member 2 — Backend & Proof Lock Engineering)  
**Target Owner:** Maitrik (Member 1 — Frontend & UI/UX)  
**Mode:** **READ-ONLY audit.** No frontend files, backend code, API contracts, or security controls were modified.  
**Runtime verification note:** Static source inspection only. No live browser or end-to-end frontend↔backend runtime test was performed in this audit.

---

## 1. Files Inspected

- `frontend/src/services/api.js`
- `frontend/src/context/BriefContext.jsx`
- `frontend/src/pages/ReplyResolve.jsx`
- `frontend/src/pages/Workspace.jsx`
- `frontend/src/pages/Analysis.jsx`
- Cross-checked against backend contracts in `backend/app/main.py`, `backend/app/routers/analyze.py`, `backend/app/routers/reply_resolve.py`, `backend/app/schemas.py`, `backend/app/services/evidence_proof.py`, and `backend/app/services/rate_limiter.py`.
- Workspace-wide `grep` across `frontend/src/` confirmed **zero references** to `X-BriefReady-Proof`, `proofToken`, `proof_token`, `signedRequirements`, `Retry-After`, or status handlers for `401`, `403`, `429`, or `503`.

---

## 2. Executive Summary

- **Proof Lock handoff is NOT yet integrated in the frontend.**
- When connected to the real FastAPI backend (`VITE_API_URL` configured), `POST /api/analyze` succeeds but **discards the `X-BriefReady-Proof` header**, and every `POST /api/reply-resolve` call will **fail with HTTP `401` (`Missing evidence proof token.`)**.
- Even after `X-BriefReady-Proof` is captured and sent, `ReplyResolve.jsx` currently submits the **mutable `requirements` state**, which causes HTTP **`403` (`Evidence integrity check failed.`)** as soon as a user updates a status or applies a previous reply resolution.
- Error handling in `api.js`, `Workspace.jsx`, and `ReplyResolve.jsx` strips HTTP `status` and response headers (including `Retry-After`) and displays only a generic error string.
- **Backend CORS & header exposure are already properly configured** for `X-BriefReady-Proof` and `Retry-After`.

---

## 3. Requirement-by-Requirement Audit Matrix

### Task 1 — Frontend API Service (`frontend/src/services/api.js`)

| # | Requirement | Status | Exact Location & Details |
| --- | --- | --- | --- |
| 1.1 | `POST /api/analyze` captures `X-BriefReady-Proof` response header | **FAIL** | `request()` (lines 3–32) returns only parsed JSON `data` and discards `response.headers`. `analyzeClientMessage()` (lines 287–295) returns `{ analysis_id, requirements }` without the header token. |
| 1.2 | Proof token is retained and made available to the application | **FAIL** | Neither `analyzeClientMessage()` nor `request()` exposes `proofToken` to callers (`Workspace.jsx` line 44–45 receives only JSON data). |
| 1.3 | `POST /api/reply-resolve` sends `X-BriefReady-Proof` request header | **FAIL** | `resolveClientReply()` (lines 301–319) does not accept or send a `proofToken` or `X-BriefReady-Proof` header. |
| 1.4 | API errors preserve HTTP status and response headers | **FAIL** | `request()` (lines 26–29) throws plain `new Error(detail)`, losing `response.status`, `response.headers` (e.g., `Retry-After`), and structured error metadata. |
| 1.5 | `429` and `503` responses can be handled safely | **FAIL** | No typed error class or status/header propagation exists; callers cannot distinguish `401`, `403`, `429`, `503`, or network failures. |
| 1.6 | *(Bonus defect found)* Custom headers merge bug in `request()` | **FAIL** | Lines 6–12 spread `...options` **after** `headers: { 'Content-Type': 'application/json', ...options.headers }`. Passing `options.headers` (such as `X-BriefReady-Proof`) will **overwrite and drop `'Content-Type': 'application/json'`**, causing FastAPI `422` errors unless `options.headers` is destructured first. |

### Task 2 — Frontend State (`frontend/src/context/BriefContext.jsx`)

| # | Requirement | Status | Exact Location & Details |
| --- | --- | --- | --- |
| 2.1 | `proofToken` stored in application state | **FAIL** | `BriefProvider` (lines 29–35) has no `proofToken` state, `loadAnalysisResult()` (lines 37–45) does not accept/store it, and `value` (lines 128–143) does not expose it. |
| 2.2 | Immutable snapshot of server-issued requirements retained | **FAIL** | Only mutable `requirements` state exists (line 32). No `signedRequirements` deep-cloned/frozen snapshot is saved. |
| 2.3 | Local edits cannot mutate the signed requirements snapshot | **FAIL** | `updateRequirementStatus()` (lines 59–73) and `applyReplyResolution()` (lines 100–126) update `requirements` directly with no separate immutable signed snapshot. Also, `setOriginalMessage` is exposed directly (line 130), allowing accidental drift from the hashed `original_message`. |
| 2.4 | User-added requirements remain separate from signed server requirements | **PASS** | `addCustomRequirement()` (lines 85–98) stores user-created items separately in `customItems` (line 34) with `status: 'added_by_you'` and `source: 'added_by_you'`, never appended into `requirements`. |
| 2.5 | `clearWorkspace` resets `proofToken` and all related state | **FAIL** | `clearWorkspace()` (lines 47–54) resets `originalMessage`, `analysis`, `requirements`, `briefFields`, `customItems`, and `replyResolutions`, but cannot reset `proofToken` or `signedRequirements` because they do not exist yet. |

### Task 3 — Reply Resolution (`frontend/src/pages/ReplyResolve.jsx`)

| # | Requirement | Status | Exact Location & Details |
| --- | --- | --- | --- |
| 3.1 | Original signed requirements snapshot is sent | **FAIL** | `handleResolve()` (lines 58–63) passes mutable `requirements` state instead of an immutable `signedRequirements` snapshot. Any prior status review or applied resolution breaks the server HMAC digest (`403`). |
| 3.2 | Correct proof token is sent | **FAIL** | `ReplyResolve` (lines 19–26, 58–63) neither reads `proofToken` from `useBrief()` nor passes it to `resolveClientReply()`. |
| 3.3 | Original message is preserved | **PASS** (with caveat) | `Workspace.jsx` (lines 44–45) sends `message.trim()` and stores the exact same trimmed string in `originalMessage`, and `ReplyResolve.jsx` (line 60) forwards `originalMessage` unchanged. *Caveat:* Because `setOriginalMessage` is exposed directly in `BriefContext.jsx`, storing a dedicated `signedOriginalMessage` alongside `signedRequirements` is safer. |
| 3.4 | `401` response prompts user to rerun analysis | **FAIL** | `handleResolve()` (lines 65–66) displays raw `err.message` inside `<ErrorState>` with a generic Retry button (which will keep failing with `401` for a missing/expired token). |
| 3.5 | `403` response communicates integrity/verification failure | **FAIL** | No `403` branch or explanation exists; Retry button repeats the same rejected request. |
| 3.6 | `429` response communicates rate limiting | **FAIL** | No `429` handling or `Retry-After` countdown/messaging exists in `ReplyResolve.jsx` (or `Workspace.jsx`). |
| 3.7 | `503` response communicates temporary service unavailability | **FAIL** | No `503` handling distinguishing temporary extractor/rate-limiter outage from other errors exists in `ReplyResolve.jsx` (or `Workspace.jsx`). |

### Task 4 — Backend Contract Compatibility & CORS

| # | Check | Status | Details |
| --- | --- | --- | --- |
| 4.1 | `POST /api/analyze` JSON request/response shape | **PASS** | Frontend sends `{ message }` and expects `{ analysis_id, requirements }`. Exact match. |
| 4.2 | `POST /api/reply-resolve` JSON request/response shape | **PASS** | Frontend sends `{ analysis_id, original_message, reply_message, requirements }` and expects `{ resolutions }`. Exact match. |
| 4.3 | `X-BriefReady-Proof` header contract | **FAIL** | Backend emits `X-BriefReady-Proof` on `/api/analyze` and requires it on `/api/reply-resolve`; frontend neither reads nor sends it. |
| 4.4 | Backend CORS header exposure (`X-BriefReady-Proof`, `Retry-After`) | **PASS** | Verified in `backend/app/main.py:162-169`: `allow_headers` includes `X-BriefReady-Proof` and `X-Request-ID`; `expose_headers` includes `X-Request-ID`, `X-BriefReady-Proof`, and `Retry-After`. Browser JS can read both headers once `VITE_API_URL` targets an origin listed in `CORS_ORIGINS`. |
| 4.5 | Live browser / cross-origin runtime test | **NOT VERIFIED** | Read-only static audit only; no live browser session was executed against FastAPI. |
| 4.6 | Production `CORS_ORIGINS` deployment match | **NOT VERIFIED** | `frontend/vercel.json` exists; ensure deployed backend `CORS_ORIGINS` contains the exact `https://` frontend origin (no `*` or `null`). |

---

## 4. `429` and `503` Handling Completeness

- **Status: INCOMPLETE (`FAIL`)** across both `Workspace.jsx` and `ReplyResolve.jsx`.
- Backend correctly returns:
  - `429` with `{"detail": "Rate limit exceeded. Please try again later."}` and `Retry-After: <seconds>` (exposed via CORS).
  - `503` with static safe messages (`"Extraction service is unavailable."`, `"Extraction service timed out."`, or `"Rate limiting service is unavailable."`).
- Frontend currently discards status codes and `Retry-After` headers, showing only raw `detail` text with an unrestricted Retry button.

---

## 5. Required Changes for Maitrik (Member 1)

1. **`frontend/src/services/api.js`:**
   - Fix `request()` option spreading so `headers` merges properly:
     `const { headers: customHeaders, ...restOptions } = options;`
     then pass `headers: { 'Content-Type': 'application/json', ...customHeaders }, ...restOptions`.
   - Create an `ApiError` class extending `Error` that preserves `status` and `retryAfter` (from `response.headers.get('Retry-After')`).
   - Return `{ data, proofToken }` (or attach non-breaking metadata without altering the backend JSON contract) from `analyzeClientMessage()` using `response.headers.get('X-BriefReady-Proof')`.
   - Update `resolveClientReply({ analysisId, originalMessage, replyMessage, requirements, proofToken })` to send header `X-BriefReady-Proof: proofToken` when `API_BASE_URL` is set.
   - *(Note: When `VITE_API_URL` is unset, `localAnalyzeClientMessage` can return `proofToken: null` for offline preview only.)*
2. **`frontend/src/context/BriefContext.jsx`:**
   - Add `proofToken`, `signedOriginalMessage`, and `signedRequirements` state.
   - In `loadAnalysisResult(message, result, proofToken = null)`:
     - Save `proofToken`.
     - Save `signedOriginalMessage = message`.
     - Save an immutable deep-cloned snapshot `signedRequirements` (e.g., `Object.freeze(structuredClone(reqs).map((r) => Object.freeze({ ...r, impact: Object.freeze([...(r.impact || [])]) })))`).
     - Initialize mutable `requirements` from a **separate** clone so `updateRequirementStatus` and `applyReplyResolution` never mutate `signedRequirements`.
   - Keep `customItems` strictly separate (already passing).
   - Reset `proofToken`, `signedOriginalMessage`, and `signedRequirements` in `clearWorkspace()`.
3. **`frontend/src/pages/Workspace.jsx`:**
   - Capture `proofToken` from `analyzeClientMessage()` and pass it into `loadAnalysisResult(trimmedMessage, data, proofToken)`.
   - Handle `ApiError` statuses `429` (rate limit + `Retry-After` guidance) and `503` (temporary service unavailability).
4. **`frontend/src/pages/ReplyResolve.jsx`:**
   - Pass `signedOriginalMessage`, `signedRequirements`, and `proofToken` (NOT mutable `requirements`) to `resolveClientReply()`.
   - Add explicit `ApiError` handling:
     - `401`: Session/proof missing or expired — prompt user to return to `/workspace` and rerun analysis.
     - `403`: Evidence integrity check failed — explain the signed snapshot could not be verified and prompt rerunning analysis (do not silently retry).
     - `429`: Too many requests — show rate-limit message including `Retry-After` seconds if present.
     - `503`: Service temporarily unavailable — show retryable temporary-outage message.
5. **Re-run end-to-end verification** (with live FastAPI + `VITE_API_URL` + real Gemini extractor) covering: analyze → mutate status locally → reply-resolve succeeds (`200`), expired token (`401`), tampered request (`403`), rate limit (`429` + `Retry-After`), and service outage (`503`).
