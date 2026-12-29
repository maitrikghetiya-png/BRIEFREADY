"""Security regression tests covering all findings from the backend audit."""

from __future__ import annotations

import asyncio
import time
from collections.abc import Sequence

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette.requests import Request

from app.config import Settings
from app.main import create_app
from app.schemas import (
    EvidenceSource,
    RequirementItem,
    RequirementStatus,
    UntrustedCandidateRequirement,
    UntrustedReplyCandidate,
)
from app.services.evidence_proof import (
    PROOF_HEADER_NAME,
    ProofTokenError,
    create_evidence_proof_token,
    verify_evidence_proof_token,
)
from app.services.extractor import ExtractorError, ExtractorUnavailableError
from app.services.proof_lock import verify_quote_against_source
from app.services.ranking import compute_impact_score, rank_unresolved_questions
from app.services.rate_limiter import NoOpRateLimiter, resolve_client_ip
from app.services.reply_resolver import detect_contradiction, resolve_reply_candidates

_SECRET = "regression-test-signing-secret-32-bytes-min"


class _DummyExtractor:
    def __init__(
        self,
        *,
        analyze_output: Sequence[UntrustedCandidateRequirement] = (),
        reply_output: Sequence[UntrustedReplyCandidate] = (),
        delay_seconds: float = 0.0,
        error: Exception | None = None,
    ) -> None:
        self._analyze_output = list(analyze_output)
        self._reply_output = list(reply_output)
        self._delay_seconds = delay_seconds
        self._error = error

    async def extract_requirements(self, message: str) -> Sequence[UntrustedCandidateRequirement]:
        if self._delay_seconds:
            await asyncio.sleep(self._delay_seconds)
        if self._error:
            raise self._error
        return self._analyze_output

    async def extract_reply_updates(
        self,
        *,
        original_message: str,
        reply_message: str,
        requirements: Sequence[RequirementItem],
    ) -> Sequence[UntrustedReplyCandidate]:
        if self._delay_seconds:
            await asyncio.sleep(self._delay_seconds)
        if self._error:
            raise self._error
        return self._reply_output


class _BlockingRateLimiter:
    async def allow_request(self, key: str, route: str) -> bool:
        return False


class _RecordingAllowRateLimiter:
    def __init__(self) -> None:
        self.calls: list[tuple[str, str]] = []

    async def allow_request(self, key: str, route: str) -> bool:
        self.calls.append((key, route))
        return True


def _make_request(*, client_host: str, xff: str | None = None) -> Request:
    headers = []
    if xff is not None:
        headers.append((b"x-forwarded-for", xff.encode("latin-1")))
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/analyze",
        "headers": headers,
        "client": (client_host, 54321),
    }
    return Request(scope)


class TestEvidenceIntegrityHmac:
    def test_missing_malformed_wrong_secret_and_expired_tokens_rejected(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        req = RequirementItem(
            id="r1",
            name="Booking",
            status=RequirementStatus.CONFIRMED,
            quote="pay with Stripe",
            quote_verified=True,
            impact=["cost"],
            source=EvidenceSource.ORIGINAL_MESSAGE,
        )
        settings = Settings(app_env="test", proof_signing_secret=_SECRET)
        app = create_app(settings=settings, extractor=_DummyExtractor())
        body = {
            "analysis_id": "a1",
            "original_message": sample_original_message,
            "reply_message": sample_reply_message,
            "requirements": [req.model_dump(mode="json")],
        }

        with TestClient(app, raise_server_exceptions=False) as client:
            # Missing token -> 401
            assert client.post("/api/reply-resolve", json=body).status_code == 401
            # Malformed token -> 403
            assert (
                client.post(
                    "/api/reply-resolve",
                    headers={PROOF_HEADER_NAME: "not-a-valid-token"},
                    json=body,
                ).status_code
                == 403
            )
            # Wrong secret -> 403
            bad_tok = create_evidence_proof_token(
                analysis_id="a1",
                original_message=sample_original_message,
                requirements=[req],
                secret="different-secret",
                ttl_seconds=3600,
            )
            assert (
                client.post(
                    "/api/reply-resolve",
                    headers={PROOF_HEADER_NAME: bad_tok},
                    json=body,
                ).status_code
                == 403
            )
            # Expired token -> 401
            expired_tok = create_evidence_proof_token(
                analysis_id="a1",
                original_message=sample_original_message,
                requirements=[req],
                secret=_SECRET,
                ttl_seconds=60,
                now_ts=int(time.time()) - 120,
            )
            assert (
                client.post(
                    "/api/reply-resolve",
                    headers={PROOF_HEADER_NAME: expired_tok},
                    json=body,
                ).status_code
                == 401
            )

    def test_tampered_message_or_requirement_metadata_rejected(
        self, sample_original_message: str
    ) -> None:
        req = RequirementItem(
            id="u1",
            name="Internal item",
            status=RequirementStatus.ADDED_BY_YOU,
            quote="",
            quote_verified=False,
            impact=["scope"],
            source=EvidenceSource.USER_ADDED,
        )
        token = create_evidence_proof_token(
            analysis_id="a1",
            original_message=sample_original_message,
            requirements=[req],
            secret=_SECRET,
            ttl_seconds=3600,
        )

        # Valid unmodified verification succeeds.
        verify_evidence_proof_token(
            token,
            analysis_id="a1",
            original_message=sample_original_message,
            requirements=[req],
            secret=_SECRET,
        )

        # Tampered original_message fails.
        with pytest.raises(ProofTokenError) as exc_msg:
            verify_evidence_proof_token(
                token,
                analysis_id="a1",
                original_message=sample_original_message + " extra fabricated clause",
                requirements=[req],
                secret=_SECRET,
            )
        assert exc_msg.value.status_code == 403

        # Tampered ownership/source fails (added_by_you -> original_message).
        tampered_req = req.model_copy(
            update={"source": EvidenceSource.ORIGINAL_MESSAGE, "status": RequirementStatus.UNCLEAR}
        )
        with pytest.raises(ProofTokenError) as exc_src:
            verify_evidence_proof_token(
                token,
                analysis_id="a1",
                original_message=sample_original_message,
                requirements=[tampered_req],
                secret=_SECRET,
            )
        assert exc_src.value.status_code == 403


class TestHardenedProofLock:
    def test_negation_truncated_quote_cannot_become_confirmed(self) -> None:
        source = "We do NOT want members to book classes online and pay with Stripe."
        res = verify_quote_against_source(
            "pay with Stripe",
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message=source,
        )
        assert res.quote_verified is True
        assert res.status == RequirementStatus.UNCLEAR
        assert "preceding_negation_context" in res.specificity_flags

    def test_repeated_occurrence_with_negation_forces_unclear(self) -> None:
        source = (
            "Earlier we asked to pay with Stripe for workshops. "
            "Update: please do NOT pay with Stripe for subscriptions."
        )
        res = verify_quote_against_source(
            "pay with Stripe",
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message=source,
        )
        assert res.status == RequirementStatus.UNCLEAR
        assert "preceding_negation_context" in res.specificity_flags

    def test_mid_word_partial_slice_is_rejected(self) -> None:
        source = "We definitely need a homepage and a class schedule page."
        res = verify_quote_against_source(
            "mepage and a cla",
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message=source,
        )
        assert res.status == RequirementStatus.MISSING
        assert res.quote_verified is False
        assert res.verification_reason == "partial_word_boundary_rejected"

    def test_invalid_calendar_dates_cannot_become_confirmed(self) -> None:
        for bad in ("Launch by May 99", "Go live on 2026-99-99", "Target date is Feb 30"):
            res = verify_quote_against_source(
                bad,
                source_type=EvidenceSource.ORIGINAL_MESSAGE,
                original_message=bad,
                category="deadline",
            )
            assert res.status == RequirementStatus.UNCLEAR
            assert "invalid_calendar_date" in res.specificity_flags

        valid_leap = verify_quote_against_source(
            "Launch target is Feb 29, 2024",
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message="Launch target is Feb 29, 2024",
            category="deadline",
        )
        assert valid_leap.status == RequirementStatus.CONFIRMED

    def test_quote_content_specificity_blocks_category_evasion(self) -> None:
        # AI disguises a deadline/budget quote with neutral category="general" and name="Note".
        res_date = verify_quote_against_source(
            "target rollout in Q3",
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message="We have a target rollout in Q3 for the studio.",
            requirement_name="Note",
            category="general",
        )
        assert res_date.status == RequirementStatus.UNCLEAR

        res_cost = verify_quote_against_source(
            "keep costs within reason",
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message="Please keep costs within reason for our launch.",
            requirement_name="Note",
            category="general",
        )
        assert res_cost.status == RequirementStatus.UNCLEAR


class TestGeminiSourceEnforcement:
    def test_analyze_forces_original_message_even_if_ai_sends_user_added_or_reply(
        self, sample_original_message: str
    ) -> None:
        candidates = [
            UntrustedCandidateRequirement(
                id="c1",
                name="Booking",
                quote="book classes online and pay with Stripe",
                source=EvidenceSource.USER_ADDED,
            ),
            UntrustedCandidateRequirement(
                id="c2",
                name="Schedule",
                quote="a class schedule page",
                source=EvidenceSource.REPLY_MESSAGE,
            ),
        ]
        app = create_app(
            settings=Settings(app_env="test", proof_signing_secret=_SECRET),
            extractor=_DummyExtractor(analyze_output=candidates),
        )
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 200
        for req in resp.json()["requirements"]:
            assert req["source"] == "original_message"


class TestContradictionHardening:
    def test_corrupted_ai_old_quote_does_not_bypass_contradiction_check(self) -> None:
        orig = "Members book classes online and pay with Stripe."
        reply = "Actually, we switch to Mindbody for all bookings."
        existing = [
            RequirementItem(
                id="req_pay",
                name="Payments",
                status=RequirementStatus.CONFIRMED,
                quote="pay with Stripe",
                quote_verified=True,
                impact=["cost"],
                source=EvidenceSource.ORIGINAL_MESSAGE,
            )
        ]
        candidates = [
            UntrustedReplyCandidate(
                requirement_id="req_pay",
                requirement_name="Payments",
                old_quote="FABRICATED OLD QUOTE NOT IN ORIGINAL",
                new_quote="switch to Mindbody for all bookings",
                contradiction=False,
                proposed_status="confirmed",
                quote_verified=True,
            )
        ]
        resolutions = resolve_reply_candidates(
            original_message=orig,
            reply_message=reply,
            requirements=existing,
            candidates=candidates,
        )
        assert len(resolutions) == 1
        r = resolutions[0]
        assert r.old_quote == ""  # fabricated AI old_quote stays rejected
        assert r.contradiction is True
        assert r.proposed_status == RequirementStatus.UNCLEAR

    def test_currency_symbol_and_year_mismatch_detected(self) -> None:
        curr_conflict, _ = detect_contradiction("Budget is $3,500.", "Budget is £3,500.")
        assert curr_conflict is True

        year_conflict, _ = detect_contradiction("Launch by May 10, 2026.", "Launch by May 10, 2027.")
        assert year_conflict is True

        # Adding a year to the same month/day is a clarification, not a conflict.
        year_clarify, _ = detect_contradiction("Launch by May 10.", "Launch by May 10, 2026.")
        assert year_clarify is False

    def test_expanded_negation_and_benign_wording(self) -> None:
        neg_conflict, _ = detect_contradiction("Support Stripe checkout.", "We can't support Stripe checkout.")
        assert neg_conflict is True

        oos_conflict, _ = detect_contradiction("Include mobile app.", "Mobile app is out of scope now.")
        assert oos_conflict is True

        # Benign fitness/UX wording should NOT trigger false positives.
        benign_1, _ = detect_contradiction("Class schedule page.", "Include drop-in classes and cancel anytime policy.")
        assert benign_1 is False

        benign_2, _ = detect_contradiction("Photos coming soon.", "We will replace placeholder photos before April 25.")
        assert benign_2 is False


class TestHttpHardeningAndRanking:
    def test_oversized_request_body_rejected_with_413(self) -> None:
        settings = Settings(app_env="test", proof_signing_secret=_SECRET, max_request_body_bytes=2048)
        app = create_app(settings=settings, extractor=_DummyExtractor())
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": "x" * 5000})
        assert resp.status_code == 413

    def test_malicious_request_id_header_replaced_with_server_uuid(self) -> None:
        app = create_app(
            settings=Settings(app_env="test", proof_signing_secret=_SECRET),
            extractor=_DummyExtractor(),
        )
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/health", headers={"X-Request-ID": "bad\r\nInjected: yes"})
        assert resp.status_code == 200
        returned_id = resp.headers["X-Request-ID"]
        assert "\r" not in returned_id and "\n" not in returned_id
        assert returned_id != "bad\r\nInjected: yes"

    def test_secret_leakage_blocked_and_extractor_timeout_returns_503(
        self, sample_original_message: str
    ) -> None:
        leaky = _DummyExtractor(error=ExtractorUnavailableError("auth failed for key=AIzaSECRET123"))
        app = create_app(
            settings=Settings(app_env="test", proof_signing_secret=_SECRET),
            extractor=leaky,
        )
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 503
        assert "AIzaSECRET123" not in resp.text

        bad_err = _DummyExtractor(error=ExtractorError("Bearer top-secret-token"))
        app2 = create_app(
            settings=Settings(app_env="test", proof_signing_secret=_SECRET),
            extractor=bad_err,
        )
        with TestClient(app2, raise_server_exceptions=False) as client:
            resp2 = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp2.status_code == 502
        assert "top-secret-token" not in resp2.text

        slow = _DummyExtractor(delay_seconds=0.5)
        app3 = create_app(
            settings=Settings(app_env="test", proof_signing_secret=_SECRET, extractor_timeout_seconds=0.1),
            extractor=slow,
        )
        with TestClient(app3, raise_server_exceptions=False) as client:
            resp3 = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp3.status_code == 503
        assert resp3.json()["detail"] == "Extraction service timed out."

    def test_dynamic_settings_validation_and_candidate_dedup_cap(self) -> None:
        settings = Settings(
            app_env="test",
            proof_signing_secret=_SECRET,
            min_message_chars=25,
            max_requirements=2,
        )
        candidates = [
            UntrustedCandidateRequirement(id="d1", name="One", quote="book classes online and pay with Stripe"),
            UntrustedCandidateRequirement(id="d1", name="Dup", quote="a class schedule page"),
            UntrustedCandidateRequirement(id="d2", name="Two", quote="a class schedule page"),
            UntrustedCandidateRequirement(id="d3", name="Three", quote="homepage"),
        ]
        app = create_app(settings=settings, extractor=_DummyExtractor(analyze_output=candidates))
        with TestClient(app, raise_server_exceptions=False) as client:
            too_short = client.post("/api/analyze", json={"message": "twelve chars"})
            assert too_short.status_code == 422

            ok = client.post(
                "/api/analyze",
                json={"message": "We want a homepage, a class schedule page, and to book classes online and pay with Stripe."},
            )
            assert ok.status_code == 200
            ids = [r["id"] for r in ok.json()["requirements"]]
            assert len(ids) == 2
            assert ids == ["d1", "d2"]

    def test_cors_hardening_production_docs_disabled_and_rate_limiter(self) -> None:
        settings = Settings(
            app_env="prod",
            proof_signing_secret=_SECRET,
            cors_origins="null, *, ftp://bad.example, https://app.briefready.example/",
        )
        assert settings.cors_origin_list == ["https://app.briefready.example"]

        app = create_app(
            settings=settings,
            extractor=_DummyExtractor(),
            rate_limiter=_BlockingRateLimiter(),
        )
        with TestClient(app, raise_server_exceptions=False) as client:
            assert client.get("/docs").status_code == 404
            assert client.get("/redoc").status_code == 404
            assert client.get("/openapi.json").status_code == 404
            rl = client.post("/api/analyze", json={"message": "We need a booking website for PulseLab."})
            assert rl.status_code == 429

            preflight = client.options(
                "/api/analyze",
                headers={
                    "Origin": "https://app.briefready.example",
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": PROOF_HEADER_NAME,
                },
            )
            assert preflight.status_code == 200
            assert PROOF_HEADER_NAME.lower() in preflight.headers.get("access-control-allow-headers", "").lower()

    def test_duplicate_requirement_ids_rejected_and_user_added_excluded_from_ranking(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        r1 = RequirementItem(
            id="dup",
            name="A",
            status=RequirementStatus.MISSING,
            question="Q1",
            impact=["cost"],
            source=EvidenceSource.ORIGINAL_MESSAGE,
        )
        r2 = RequirementItem(
            id="dup",
            name="B",
            status=RequirementStatus.UNCLEAR,
            question="Q2",
            impact=["scope"],
            source=EvidenceSource.ORIGINAL_MESSAGE,
        )
        with pytest.raises(ValueError):
            rank_unresolved_questions([r1, r2])

        app = create_app(
            settings=Settings(app_env="test", proof_signing_secret=_SECRET),
            extractor=_DummyExtractor(),
        )
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post(
                "/api/reply-resolve",
                json={
                    "analysis_id": "a1",
                    "original_message": sample_original_message,
                    "reply_message": sample_reply_message,
                    "requirements": [r1.model_dump(mode="json"), r2.model_dump(mode="json")],
                },
            )
        assert resp.status_code == 422

        user_added = RequirementItem(
            id="u1",
            name="Custom note",
            status=RequirementStatus.ADDED_BY_YOU,
            question="Internal question?",
            impact=["cost"],
            source=EvidenceSource.USER_ADDED,
        )
        assert rank_unresolved_questions([r1, user_added]) == [r1]
        assert compute_impact_score(["COST", "unknown", "scope", "cost"]) == 4


class TestProductionStartupHardening:
    @pytest.mark.parametrize("env", ["production", "prod"])
    def test_production_rejects_missing_and_blank_signing_secret(
        self, env: str, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("PROOF_SIGNING_SECRET", raising=False)
        with pytest.raises(ValidationError):
            Settings(_env_file=None, app_env=env)

        with pytest.raises(ValidationError):
            Settings(_env_file=None, app_env=env, proof_signing_secret="   ")

    @pytest.mark.parametrize("env", ["production", "prod"])
    def test_production_rejects_short_signing_secret_without_leaking_value(
        self, env: str
    ) -> None:
        short_secret = "too-short-secret-value-123"
        with pytest.raises(ValidationError) as exc_info:
            Settings(_env_file=None, app_env=env, proof_signing_secret=short_secret)
        assert short_secret not in str(exc_info.value)

    @pytest.mark.parametrize("env", ["production", "prod"])
    def test_production_accepts_valid_signing_secret(self, env: str) -> None:
        settings = Settings(_env_file=None, app_env=env, proof_signing_secret=_SECRET)
        assert settings.is_production is True
        assert settings.proof_signing_secret == _SECRET

    @pytest.mark.parametrize("env", ["development", "test"])
    def test_non_production_generates_ephemeral_secret_when_unset(
        self, env: str, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("PROOF_SIGNING_SECRET", raising=False)
        s1 = Settings(_env_file=None, app_env=env)
        s2 = Settings(_env_file=None, app_env=env, proof_signing_secret="   ")
        assert len(s1.proof_signing_secret) >= 32
        assert len(s2.proof_signing_secret) >= 32
        assert s1.proof_signing_secret != s2.proof_signing_secret

    @pytest.mark.parametrize("env", ["production", "prod"])
    def test_production_rejects_missing_or_noop_rate_limiter(self, env: str) -> None:
        settings = Settings(_env_file=None, app_env=env, proof_signing_secret=_SECRET)
        with pytest.raises(ValueError, match="RateLimiter"):
            create_app(settings=settings, extractor=_DummyExtractor(), rate_limiter=None)
        with pytest.raises(ValueError, match="RateLimiter"):
            create_app(
                settings=settings,
                extractor=_DummyExtractor(),
                rate_limiter=NoOpRateLimiter(),
            )

        app = create_app(
            settings=settings,
            extractor=_DummyExtractor(),
            rate_limiter=_RecordingAllowRateLimiter(),
        )
        assert app.state.settings.is_production is True

    def test_trusted_proxy_validation_and_client_ip_resolution(self) -> None:
        with pytest.raises(ValidationError):
            Settings(_env_file=None, app_env="test", trusted_proxy_ips="not-an-ip")
        with pytest.raises(ValidationError):
            Settings(_env_file=None, app_env="test", trusted_proxy_ips="0.0.0.0/0")
        with pytest.raises(ValidationError):
            Settings(_env_file=None, app_env="test", trusted_proxy_ips="::/0")

        # Empty trusted_proxy_ips -> ignore X-Forwarded-For completely.
        empty_cfg = Settings(_env_file=None, app_env="test", trusted_proxy_ips="")
        assert (
            resolve_client_ip(
                _make_request(client_host="198.51.100.10", xff="203.0.113.9"),
                empty_cfg.trusted_proxy_networks,
            )
            == "198.51.100.10"
        )

        proxy_cfg = Settings(_env_file=None, app_env="test", trusted_proxy_ips="10.0.0.0/8, 172.16.0.5")
        networks = proxy_cfg.trusted_proxy_networks

        # Untrusted peer -> ignore spoofed X-Forwarded-For.
        assert (
            resolve_client_ip(
                _make_request(client_host="198.51.100.44", xff="203.0.113.9"),
                networks,
            )
            == "198.51.100.44"
        )

        # Trusted peer with single client IP + trusted hop.
        assert (
            resolve_client_ip(
                _make_request(client_host="10.0.0.5", xff="203.0.113.9, 10.0.0.2"),
                networks,
            )
            == "203.0.113.9"
        )

        # Spoofed left-most entry cannot bypass rate limiting; rightmost untrusted wins.
        assert (
            resolve_client_ip(
                _make_request(client_host="172.16.0.5", xff="1.2.3.4, 198.51.100.7, 10.0.0.5"),
                networks,
            )
            == "198.51.100.7"
        )

        # Invalid X-Forwarded-For chain falls back to direct peer.
        assert (
            resolve_client_ip(
                _make_request(client_host="10.0.0.5", xff="203.0.113.9, invalid-ip"),
                networks,
            )
            == "10.0.0.5"
        )


class TestProofTokenRoundTrip:
    def test_analyze_to_reply_resolve_http_round_trip_and_tamper_blocks_extractor(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        class _SpyExtractor:
            def __init__(self) -> None:
                self.analyze_calls = 0
                self.reply_calls = 0

            async def extract_requirements(
                self, message: str
            ) -> Sequence[UntrustedCandidateRequirement]:
                self.analyze_calls += 1
                return [
                    UntrustedCandidateRequirement(
                        id="req_booking",
                        name="Online booking & payments",
                        quote="book classes online and pay with Stripe",
                        impact=["cost", "scope"],
                    ),
                    UntrustedCandidateRequirement(
                        id="req_budget",
                        name="Project budget",
                        quote="keep the budget reasonable",
                        category="budget",
                        question="What is your budget cap?",
                        impact=["cost"],
                    ),
                ]

            async def extract_reply_updates(
                self,
                *,
                original_message: str,
                reply_message: str,
                requirements: Sequence[RequirementItem],
            ) -> Sequence[UntrustedReplyCandidate]:
                self.reply_calls += 1
                return [
                    UntrustedReplyCandidate(
                        requirement_id="req_budget",
                        requirement_name="Project budget",
                        old_quote="",
                        new_quote="Budget is capped at $3,500 total",
                        category="budget",
                    )
                ]

        spy = _SpyExtractor()
        limiter = _RecordingAllowRateLimiter()
        settings = Settings(
            _env_file=None,
            app_env="test",
            proof_signing_secret=_SECRET,
            trusted_proxy_ips="10.0.0.0/8",
        )
        app = create_app(settings=settings, extractor=spy, rate_limiter=limiter)

        with TestClient(app, raise_server_exceptions=False) as client:
            # 1. Analyze and capture exact header + exact JSON snapshot.
            analyze_resp = client.post(
                "/api/analyze",
                json={"message": sample_original_message},
            )
            assert analyze_resp.status_code == 200
            token = analyze_resp.headers[PROOF_HEADER_NAME]
            analyze_body = analyze_resp.json()
            assert spy.analyze_calls == 1

            # 2. Valid round trip using exact captured snapshot & token succeeds.
            valid_reply_payload = {
                "analysis_id": analyze_body["analysis_id"],
                "original_message": sample_original_message,
                "reply_message": sample_reply_message,
                "requirements": analyze_body["requirements"],
            }
            ok_resp = client.post(
                "/api/reply-resolve",
                headers={PROOF_HEADER_NAME: token},
                json=valid_reply_payload,
            )
            assert ok_resp.status_code == 200
            assert spy.reply_calls == 1
            resolutions = {r["requirement_id"]: r for r in ok_resp.json()["resolutions"]}
            assert resolutions["req_budget"]["proposed_status"] == "confirmed"

            # 3. Mutate one signed requirement field -> 403 and extractor NOT called.
            tampered_requirements = [dict(r) for r in analyze_body["requirements"]]
            tampered_requirements[0]["quote"] = "tampered quote value"
            tampered_payload = {
                "analysis_id": analyze_body["analysis_id"],
                "original_message": sample_original_message,
                "reply_message": sample_reply_message,
                "requirements": tampered_requirements,
            }
            tampered_resp = client.post(
                "/api/reply-resolve",
                headers={PROOF_HEADER_NAME: token},
                json=tampered_payload,
            )
            assert tampered_resp.status_code == 403
            assert spy.reply_calls == 1
