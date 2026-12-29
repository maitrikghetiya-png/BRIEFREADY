# BriefReady — Backend Release & Integration Sign-off Checklist

**Owner:** Pratyush Sharma  
**Role:** Member 2 — Backend & Proof Lock Engineering  
**Purpose:** Verify backend stability before final integration and release.

---

## 1. Backend Foundation

- [x] FastAPI application foundation implemented.
- [x] Health-check endpoints implemented.
- [x] API routers registered.
- [x] Request and response schemas implemented.
- [x] CORS configuration implemented.
- [x] Error handling implemented.
- [x] Backend documentation created.

## 2. Proof Lock Engine

- [x] Verbatim evidence matching.
- [x] Case-insensitive matching.
- [x] Word-boundary validation.
- [x] Negation detection.
- [x] Repeated-quote inspection.
- [x] Quote specificity checks.
- [x] Calendar date validation.
- [x] Original-message and reply-source separation.
- [x] Unverified evidence cannot become Confirmed.

## 3. Evidence Security

- [x] HMAC-SHA256 evidence signing.
- [x] Constant-time signature comparison.
- [x] Evidence-token expiry.
- [x] Analysis ID binding.
- [x] Original-message hash binding.
- [x] Requirement metadata binding.
- [x] Missing-token rejection.
- [x] Tampered-token rejection.
- [x] Modified-requirement rejection.
- [x] End-to-end token round-trip regression test.

## 4. API Security

- [x] Request body size limit.
- [x] Candidate count limits.
- [x] Duplicate requirement ID validation.
- [x] Request ID validation.
- [x] Safe error messages.
- [x] Extractor timeout.
- [x] Production signing-secret enforcement.
- [x] Production NoOpRateLimiter protection.
- [x] Trusted-proxy IP validation.
- [x] Production API documentation disabling.

## 5. Backend Testing

- [x] API tests.
- [x] Proof Lock tests.
- [x] Endpoint tests.
- [x] Security regression tests.
- [x] Production configuration tests.
- [x] End-to-end HMAC round-trip test.

**Previously reported baseline: 65 passed, 1 warning.**

Rerun the full suite after future integration changes.

---

## 6. Pending Integration Tasks

### Shubham — Gemini Extraction

- [ ] Real Gemini extractor implemented.
- [ ] Existing `RequirementExtractor` interface preserved.
- [ ] Candidate schema mapping validated.
- [ ] Structured output validation implemented.
- [ ] Exact quote extraction tested.
- [ ] Provider errors handled correctly.
- [ ] Timeout behaviour tested.
- [ ] No AI-generated verification decisions trusted.
- [ ] Extractor integrated with FastAPI.

### Maitrik — Frontend Integration

- [ ] `X-BriefReady-Proof` captured from analysis response.
- [ ] Immutable `signedRequirements` snapshot implemented.
- [ ] `proofToken` state implemented.
- [ ] User-added requirements kept separate.
- [ ] Original signed snapshot sent during reply resolution.
- [ ] 401 handling implemented.
- [ ] 403 handling implemented.
- [ ] Existing UI functionality preserved.

---

## 7. Final Integration Testing

- [ ] Submit an original client message.
- [ ] Extract requirements using Gemini.
- [ ] Verify evidence through Proof Lock.
- [ ] Receive the HMAC proof token.
- [ ] Submit a client reply.
- [ ] Verify reply evidence against the correct source.
- [ ] Confirm legitimate requirement updates.
- [ ] Reject fabricated or unsupported evidence.
- [ ] Reject tampered signed requirements.
- [ ] Reject expired proof tokens.
- [ ] Verify user-added items remain separate.
- [ ] Verify the frontend displays correct statuses.

---

## 8. Production Release Requirements

- [ ] Shared production signing secret configured.
- [ ] Real Gemini extractor connected.
- [ ] Real production RateLimiter injected.
- [ ] Trusted proxy settings reviewed.
- [ ] Production CORS configured.
- [ ] HTTPS configured.
- [ ] Secrets excluded from Git.
- [ ] Logging and monitoring reviewed.
- [ ] Complete integrated regression suite passes.
- [ ] Deployment smoke tests pass.

---

## 9. Final Sign-off

| Area | Owner | Sign-off |
|---|---|---|
| Backend & Proof Lock | Pratyush | Pending final integration |
| Gemini Extraction | Shubham | Pending |
| Frontend | Maitrik | Pending |
| Complete Integration | All members | Pending |
| Production Release | Team | Pending |

### Release principle

**No quote, no Confirmed.**

No production release should happen until the Gemini extractor, frontend proof-token handoff, and production infrastructure requirements have all been verified.
