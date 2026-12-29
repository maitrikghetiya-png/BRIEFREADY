"""Tests for POST /api/analyze, POST /api/reply-resolve, ranking, and contracts.

Note: Injected test extractors below are strictly unit-test doubles validating
how the backend handles untrusted AI output through Proof Lock. No fake Gemini
implementation exists in production code (`UnavailableExtractor` returns 503).
"""

from __future__ import annotations

from collections.abc import Sequence

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schemas import (
    EvidenceSource,
    RequirementItem,
    RequirementStatus,
    UntrustedCandidateRequirement,
    UntrustedReplyCandidate,
)
from app.services.evidence_proof import PROOF_HEADER_NAME, create_evidence_proof_token
from app.services.extractor import (
    ExtractorError,
    ExtractorUnavailableError,
    RequirementExtractor,
)
from app.services.ranking import (
    compute_impact_score,
    rank_unresolved_questions,
    rank_unresolved_requirements,
)
from app.services.reply_resolver import detect_contradiction

_TEST_SECRET = "test-signing-secret-for-unit-tests-only-32bytes"


class StubTestExtractor:
    """Unit-test double implementing RequirementExtractor protocol."""

    def __init__(
        self,
        *,
        analyze_output: Sequence[UntrustedCandidateRequirement] = (),
        reply_output: Sequence[UntrustedReplyCandidate] = (),
        analyze_error: Exception | None = None,
        reply_error: Exception | None = None,
    ) -> None:
        self._analyze_output = list(analyze_output)
        self._reply_output = list(reply_output)
        self._analyze_error = analyze_error
        self._reply_error = reply_error

    async def extract_requirements(
        self,
        message: str,
    ) -> Sequence[UntrustedCandidateRequirement]:
        if self._analyze_error is not None:
            raise self._analyze_error
        return self._analyze_output

    async def extract_reply_updates(
        self,
        *,
        original_message: str,
        reply_message: str,
        requirements: Sequence[RequirementItem],
    ) -> Sequence[UntrustedReplyCandidate]:
        if self._reply_error is not None:
            raise self._reply_error
        return self._reply_output


def _make_settings() -> Settings:
    return Settings(app_env="test", proof_signing_secret=_TEST_SECRET)


def _make_client(extractor: RequirementExtractor | None = None) -> TestClient:
    app = create_app(settings=_make_settings(), extractor=extractor)
    return TestClient(app, raise_server_exceptions=False)


class TestUnavailableExtractor:
    def test_analyze_returns_503_when_no_extractor_configured(
        self, sample_original_message: str
    ) -> None:
        with _make_client(extractor=None) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 503
        assert resp.json()["detail"] == "Extraction service is unavailable."

    def test_reply_resolve_returns_503_when_no_extractor_configured(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        token = create_evidence_proof_token(
            analysis_id="a1",
            original_message=sample_original_message,
            requirements=[],
            secret=_TEST_SECRET,
            ttl_seconds=3600,
        )
        with _make_client(extractor=None) as client:
            resp = client.post(
                "/api/reply-resolve",
                headers={PROOF_HEADER_NAME: token},
                json={
                    "analysis_id": "a1",
                    "original_message": sample_original_message,
                    "reply_message": sample_reply_message,
                    "requirements": [],
                },
            )
        assert resp.status_code == 503
        assert resp.json()["detail"] == "Extraction service is unavailable."

    def test_extractor_runtime_errors_map_to_safe_static_messages(
        self, sample_original_message: str
    ) -> None:
        unavail = StubTestExtractor(
            analyze_error=ExtractorUnavailableError("internal detail sk-secret-123")
        )
        with _make_client(extractor=unavail) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 503
        assert resp.json()["detail"] == "Extraction service is unavailable."
        assert "sk-secret" not in resp.text

        bad = StubTestExtractor(
            analyze_error=ExtractorError("raw upstream json dump")
        )
        with _make_client(extractor=bad) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 502
        assert resp.json()["detail"] == "Extraction service returned an invalid response."
        assert "upstream" not in resp.text


class TestAnalyzeEndpoint:
    def test_protocol_conformance(self) -> None:
        assert isinstance(StubTestExtractor(), RequirementExtractor)

    def test_analyze_validates_message_length(self) -> None:
        with _make_client(extractor=StubTestExtractor()) as client:
            too_short = client.post("/api/analyze", json={"message": "short"})
            blank_padded = client.post("/api/analyze", json={"message": "   hi   "})
            too_long = client.post("/api/analyze", json={"message": "a" * 12001})

        assert too_short.status_code == 422
        assert blank_padded.status_code == 422
        assert too_long.status_code == 422

    def test_analyze_runs_proof_lock_forces_source_and_signs_header(
        self, sample_original_message: str
    ) -> None:
        candidates = [
            # Valid specific quote with different casing -> CONFIRMED, original casing returned.
            UntrustedCandidateRequirement(
                id="req_booking",
                name="Online booking & payments",
                quote="BOOK CLASSES ONLINE AND PAY WITH STRIPE",
                question="Custom or embedded checkout?",
                impact=["cost", "scope"],
            ),
            # Fabricated quote where AI falsely claims Confirmed -> MISSING, quote="".
            UntrustedCandidateRequirement(
                id="req_fake",
                name="Admin SSO",
                quote="Must support Okta SAML single sign-on",
                question="Do you need SSO?",
                impact=["scope"],
                status="confirmed",
                quote_verified=True,
            ),
            # Vague quote where AI falsely claims Confirmed -> UNCLEAR.
            UntrustedCandidateRequirement(
                id="req_budget",
                name="Project budget",
                quote="keep the budget reasonable",
                category="budget",
                question="What is your exact budget cap?",
                impact=["cost"],
                status="confirmed",
                quote_verified=True,
            ),
            # Gemini attempts to set source=USER_ADDED on /api/analyze -> FORCED to ORIGINAL_MESSAGE!
            UntrustedCandidateRequirement(
                id="req_forced",
                name="Booking flow",
                quote="book classes online and pay with Stripe",
                status="confirmed",
                quote_verified=True,
                source=EvidenceSource.USER_ADDED,
            ),
        ]

        with _make_client(extractor=StubTestExtractor(analyze_output=candidates)) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})

        assert resp.status_code == 200
        assert PROOF_HEADER_NAME in resp.headers
        data = resp.json()
        assert set(data.keys()) == {"analysis_id", "requirements"}
        assert isinstance(data["analysis_id"], str) and len(data["analysis_id"]) > 0

        by_id = {req["id"]: req for req in data["requirements"]}
        assert by_id["req_booking"]["status"] == "confirmed"
        assert by_id["req_booking"]["quote_verified"] is True
        assert by_id["req_booking"]["quote"] == "book classes online and pay with Stripe"
        assert by_id["req_booking"]["question"] == ""

        assert by_id["req_fake"]["status"] == "missing"
        assert by_id["req_fake"]["quote_verified"] is False
        assert by_id["req_fake"]["quote"] == ""

        assert by_id["req_budget"]["status"] == "unclear"
        assert by_id["req_budget"]["quote_verified"] is True
        assert by_id["req_budget"]["quote"] == "keep the budget reasonable"

        # Forced to ORIGINAL_MESSAGE, never ADDED_BY_YOU.
        assert by_id["req_forced"]["source"] == "original_message"
        assert by_id["req_forced"]["status"] == "confirmed"
        assert by_id["req_forced"]["quote_verified"] is True

        required_keys = {"id", "name", "status", "quote", "quote_verified", "question", "impact"}
        for req in data["requirements"]:
            assert required_keys.issubset(req.keys())

        # Unresolved client items first sorted by descending impact score:
        # req_budget (cost=3) before req_fake (scope=1), then confirmed items in original order.
        ids_order = [req["id"] for req in data["requirements"]]
        assert ids_order == ["req_budget", "req_fake", "req_booking", "req_forced"]


class TestReplyResolveEndpoint:
    def test_reply_resolution_preserves_evidence_and_detects_contradictions(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        existing_requirements = [
            RequirementItem(
                id="req_booking",
                name="Online booking & payments",
                status=RequirementStatus.CONFIRMED,
                quote="book classes online and pay with Stripe",
                quote_verified=True,
                impact=["cost", "scope"],
                source=EvidenceSource.ORIGINAL_MESSAGE,
            ),
            RequirementItem(
                id="req_budget",
                name="Project budget",
                status=RequirementStatus.UNCLEAR,
                quote="keep the budget reasonable",
                quote_verified=True,
                question="What is your budget cap?",
                impact=["cost"],
                source=EvidenceSource.ORIGINAL_MESSAGE,
            ),
            RequirementItem(
                id="req_deadline",
                name="Launch deadline",
                status=RequirementStatus.UNCLEAR,
                quote="before next month's launch event",
                quote_verified=True,
                question="Exact launch date?",
                impact=["timeline"],
                source=EvidenceSource.ORIGINAL_MESSAGE,
            ),
        ]

        candidates = [
            UntrustedReplyCandidate(
                requirement_id="req_booking",
                requirement_name="Online booking & payments",
                old_quote="",
                new_quote="embed mindbody instead of building custom stripe checkout",
                contradiction=False,
                proposed_status="confirmed",
                quote_verified=True,
            ),
            UntrustedReplyCandidate(
                requirement_id="req_budget",
                requirement_name="Project budget",
                old_quote="",
                new_quote="Budget is capped at $3,500 total",
                category="budget",
                proposed_status="unclear",
                quote_verified=False,
            ),
            UntrustedReplyCandidate(
                requirement_id="req_deadline",
                requirement_name="Launch deadline",
                old_quote="we need the live site by May 10",
                new_quote="before next month's launch event",
                proposed_status="confirmed",
                quote_verified=True,
            ),
            UntrustedReplyCandidate(
                requirement_id="req_unknown",
                requirement_name="Ghost item",
                new_quote="Budget is capped at $3,500 total",
                proposed_status="confirmed",
                quote_verified=True,
            ),
        ]

        proof_token = create_evidence_proof_token(
            analysis_id="a1",
            original_message=sample_original_message,
            requirements=existing_requirements,
            secret=_TEST_SECRET,
            ttl_seconds=3600,
        )

        with _make_client(extractor=StubTestExtractor(reply_output=candidates)) as client:
            resp = client.post(
                "/api/reply-resolve",
                headers={PROOF_HEADER_NAME: proof_token},
                json={
                    "analysis_id": "a1",
                    "original_message": sample_original_message,
                    "reply_message": sample_reply_message,
                    "requirements": [r.model_dump(mode="json") for r in existing_requirements],
                },
            )

        assert resp.status_code == 200
        data = resp.json()
        assert set(data.keys()) == {"resolutions"}
        assert len(data["resolutions"]) == 3

        assert [r["requirement_id"] for r in data["resolutions"]] == [
            "req_booking",
            "req_budget",
            "req_deadline",
        ]

        by_id = {r["requirement_id"]: r for r in data["resolutions"]}

        booking = by_id["req_booking"]
        assert booking["old_quote"] == "book classes online and pay with Stripe"
        assert booking["new_quote"] == "embed Mindbody instead of building custom Stripe checkout"
        assert booking["quote_verified"] is True
        assert booking["contradiction"] is True
        assert booking["contradiction_reason"] != ""
        assert booking["proposed_status"] == "unclear"

        budget = by_id["req_budget"]
        assert budget["old_quote"] == "keep the budget reasonable"
        assert budget["new_quote"] == "Budget is capped at $3,500 total"
        assert budget["quote_verified"] is True
        assert budget["contradiction"] is False
        assert budget["proposed_status"] == "confirmed"

        deadline = by_id["req_deadline"]
        assert deadline["old_quote"] == ""
        assert deadline["new_quote"] == ""
        assert deadline["quote_verified"] is False
        assert deadline["proposed_status"] == "missing"

        expected_keys = {
            "requirement_id",
            "requirement_name",
            "proposed_status",
            "old_quote",
            "new_quote",
            "quote_verified",
            "contradiction",
            "contradiction_reason",
        }
        for item in data["resolutions"]:
            assert set(item.keys()) == expected_keys


class TestContradictionDetection:
    def test_detects_currency_and_date_conflicts(self) -> None:
        conflict_budget, _ = detect_contradiction(
            "Our total budget is $5,000.",
            "Actually the budget is $3,500 maximum.",
        )
        assert conflict_budget is True

        conflict_date, _ = detect_contradiction(
            "Launch target is May 20.",
            "Please go live by May 10.",
        )
        assert conflict_date is True

    def test_clarification_without_conflict_passes(self) -> None:
        no_conflict_budget, _ = detect_contradiction(
            "Let's keep the budget reasonable.",
            "Budget is capped at $3,500 total.",
        )
        assert no_conflict_budget is False

        no_conflict_date, _ = detect_contradiction(
            "Ideally before next month's launch event.",
            "We need the live site by May 10.",
        )
        assert no_conflict_date is False


class TestDeterministicRanking:
    def test_impact_weights_and_deduplication(self) -> None:
        assert compute_impact_score(["cost"]) == 3
        assert compute_impact_score(["timeline"]) == 2
        assert compute_impact_score(["scope"]) == 1
        assert compute_impact_score(["cost", "timeline", "scope"]) == 6
        assert compute_impact_score(["cost", "COST"]) == 3

    def test_stable_tie_breaking_and_confirmed_exclusion(self) -> None:
        items = [
            RequirementItem(id="r1", name="Scope A", status=RequirementStatus.MISSING, question="Q1", impact=["scope"]),
            RequirementItem(id="r2", name="Confirmed Cost", status=RequirementStatus.CONFIRMED, question="", impact=["cost"]),
            RequirementItem(id="r3", name="Timeline A", status=RequirementStatus.UNCLEAR, question="Q3", impact=["timeline"]),
            RequirementItem(id="r4", name="Scope B", status=RequirementStatus.UNCLEAR, question="Q4", impact=["scope"]),
            RequirementItem(id="r5", name="Cost + Scope", status=RequirementStatus.MISSING, question="Q5", impact=["cost", "scope"]),
            RequirementItem(id="r6", name="Timeline B", status=RequirementStatus.MISSING, question="", impact=["timeline"]),
        ]

        ranked_all = rank_unresolved_requirements(items)
        assert [r.id for r in ranked_all] == ["r5", "r3", "r6", "r1", "r4"]

        ranked_questions = rank_unresolved_questions(items, limit=3)
        assert [r.id for r in ranked_questions] == ["r5", "r3", "r1"]
