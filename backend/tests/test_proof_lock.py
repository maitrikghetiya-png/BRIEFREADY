"""Unit tests for Proof Lock quote verification and strict source separation."""

from __future__ import annotations

from app.schemas import (
    EvidenceSource,
    RequirementStatus,
    UntrustedCandidateRequirement,
    UntrustedReplyCandidate,
)
from app.services.proof_lock import (
    verify_quote_against_source,
    verify_reply_resolution_candidate,
    verify_requirement_candidate,
)
from app.services.text_normalization import find_verbatim_match


class TestVerbatimMatching:
    def test_exact_match_preserves_original_substring(self, sample_original_message: str) -> None:
        quote = "book classes online and pay with Stripe"
        match = find_verbatim_match(sample_original_message, quote)

        assert match is not None
        assert match.matched_text == quote
        assert sample_original_message[match.start : match.end] == quote

    def test_case_insensitive_match_returns_original_source_casing(
        self, sample_original_message: str
    ) -> None:
        candidate = "BOOK CLASSES ONLINE AND PAY WITH STRIPE"
        match = find_verbatim_match(sample_original_message, candidate)

        assert match is not None
        assert match.matched_text == "book classes online and pay with Stripe"
        assert match.matched_text != candidate

    def test_fuzzy_or_modified_quote_is_rejected(self, sample_original_message: str) -> None:
        # Altered word / collapsed whitespace / missing word must all fail.
        assert find_verbatim_match(sample_original_message, "book class online and pay with Stripe") is None
        assert find_verbatim_match(sample_original_message, "book  classes online and pay with Stripe") is None
        assert find_verbatim_match(sample_original_message, "pay with PayPal") is None

    def test_unicode_case_expansion_preserves_exact_slice(self) -> None:
        source = "Project name: İstanbul Booking Portal for members."
        match = find_verbatim_match(source, "istanbul booking portal")
        # 'İ'.lower() expands to 'i\u0307', so 'istanbul' is not strictly equal verbatim.
        assert match is None

        # Exact lowercased equivalent matches with exact original slice.
        exact = find_verbatim_match(source, "İSTANBUL BOOKING PORTAL".lower())
        assert exact is not None
        assert exact.matched_text == "İstanbul Booking Portal"


class TestProofLockStatusRules:
    def test_empty_and_whitespace_quotes_become_missing(self, sample_original_message: str) -> None:
        for bad_quote in (None, "", "   \n\t  "):
            res = verify_quote_against_source(
                bad_quote,
                source_type=EvidenceSource.ORIGINAL_MESSAGE,
                original_message=sample_original_message,
            )
            assert res.status == RequirementStatus.MISSING
            assert res.quote_verified is False
            assert res.matched_quote == ""
            assert res.verification_reason == "empty_quote"

    def test_fabricated_quote_becomes_missing(self, sample_original_message: str) -> None:
        fabricated = "We need full GraphQL SSO integration with Okta by June 1"
        res = verify_quote_against_source(
            fabricated,
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message=sample_original_message,
        )
        assert res.status == RequirementStatus.MISSING
        assert res.quote_verified is False
        assert res.matched_quote == ""
        assert res.candidate_quote == fabricated
        assert res.verification_reason == "quote_not_found_verbatim"

    def test_specific_verified_evidence_becomes_confirmed(
        self, sample_original_message: str
    ) -> None:
        candidate = UntrustedCandidateRequirement(
            id="req_booking",
            name="Online booking & payments",
            quote="book classes online and pay with stripe",  # different casing
            impact=["scope", "cost"],
            source=EvidenceSource.ORIGINAL_MESSAGE,
        )
        item, audit = verify_requirement_candidate(
            candidate,
            original_message=sample_original_message,
        )

        assert item.status == RequirementStatus.CONFIRMED
        assert item.quote_verified is True
        assert item.quote == "book classes online and pay with Stripe"
        assert audit.candidate_quote == "book classes online and pay with stripe"
        assert audit.verification_reason == "verified_quote_specific"

    def test_vague_verified_evidence_becomes_unclear(self, sample_original_message: str) -> None:
        vague_cases = [
            ("req_deadline", "Launch deadline", "deadline", "built pretty quickly — ideally before next month's launch event"),
            ("req_budget", "Project budget", "budget", "let's keep the budget reasonable"),
            ("req_hosting", "Hosting & maintenance", "hosting", "Not sure yet about hosting or ongoing maintenance"),
            ("req_style", "Visual style", "design", "We need a modern website"),
        ]
        for req_id, name, category, quote in vague_cases:
            res = verify_quote_against_source(
                quote,
                source_type=EvidenceSource.ORIGINAL_MESSAGE,
                original_message=sample_original_message,
                requirement_name=name,
                category=category,
            )
            assert res.quote_verified is True, f"Expected verified quote for {req_id}"
            assert res.status == RequirementStatus.UNCLEAR, f"Expected UNCLEAR for {req_id}"
            assert res.matched_quote == quote

    def test_deadline_and_budget_require_concrete_values(self, sample_reply_message: str) -> None:
        deadline_res = verify_quote_against_source(
            "we need the live site by May 10",
            source_type=EvidenceSource.REPLY_MESSAGE,
            original_message="",
            reply_message=sample_reply_message,
            requirement_name="Launch deadline",
            category="deadline",
        )
        assert deadline_res.status == RequirementStatus.CONFIRMED
        assert deadline_res.quote_verified is True

        budget_res = verify_quote_against_source(
            "Budget is capped at $3,500 total",
            source_type=EvidenceSource.REPLY_MESSAGE,
            original_message="",
            reply_message=sample_reply_message,
            requirement_name="Project budget",
            category="budget",
        )
        assert budget_res.status == RequirementStatus.CONFIRMED
        assert budget_res.quote_verified is True

    def test_ai_false_confirmed_is_never_trusted(self, sample_original_message: str) -> None:
        # Case 1: AI claims confirmed + quote_verified=True for a fabricated quote.
        fabricated = UntrustedCandidateRequirement(
            id="req_fake",
            name="Admin portal",
            quote="Build a full HIPAA-compliant admin dashboard",
            status="confirmed",
            quote_verified=True,
            source=EvidenceSource.ORIGINAL_MESSAGE,
        )
        item_fake, _ = verify_requirement_candidate(
            fabricated, original_message=sample_original_message
        )
        assert item_fake.status == RequirementStatus.MISSING
        assert item_fake.quote_verified is False
        assert item_fake.quote == ""

        # Case 2: AI claims confirmed + quote_verified=True for a vague quote.
        vague = UntrustedCandidateRequirement(
            id="req_budget",
            name="Budget",
            quote="keep the budget reasonable",
            category="budget",
            status="confirmed",
            quote_verified=True,
            source=EvidenceSource.ORIGINAL_MESSAGE,
        )
        item_vague, _ = verify_requirement_candidate(
            vague, original_message=sample_original_message
        )
        assert item_vague.status == RequirementStatus.UNCLEAR
        assert item_vague.quote_verified is True

    def test_user_added_requirement_not_attributed_to_client(
        self, sample_original_message: str
    ) -> None:
        user_item = UntrustedCandidateRequirement(
            id="user_1",
            name="Analytics setup",
            quote="book classes online and pay with Stripe",  # even if text appears in message
            status="confirmed",
            quote_verified=True,
            source=EvidenceSource.USER_ADDED,
        )
        item, audit = verify_requirement_candidate(
            user_item, original_message=sample_original_message
        )
        assert item.status == RequirementStatus.ADDED_BY_YOU
        assert item.source == EvidenceSource.USER_ADDED
        assert item.quote_verified is False
        assert item.quote == ""
        assert audit.verification_reason == "user_added_not_client_evidence"


class TestSourceSeparationAndReplyResolution:
    def test_cross_source_quote_rejected_from_reply_when_checking_original(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        res = verify_quote_against_source(
            "Budget is capped at $3,500 total",  # exists ONLY in reply
            source_type=EvidenceSource.ORIGINAL_MESSAGE,
            original_message=sample_original_message,
            reply_message=sample_reply_message,
            category="budget",
        )
        assert res.status == RequirementStatus.MISSING
        assert res.quote_verified is False
        assert res.matched_quote == ""
        assert res.cross_source_detected is True
        assert res.verification_reason == "cross_source_quote_rejected"

    def test_cross_source_quote_rejected_from_original_when_checking_reply(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        res = verify_quote_against_source(
            "pay with Stripe",  # exists ONLY in original
            source_type=EvidenceSource.REPLY_MESSAGE,
            original_message=sample_original_message,
            reply_message=sample_reply_message,
        )
        assert res.status == RequirementStatus.MISSING
        assert res.quote_verified is False
        assert res.matched_quote == ""
        assert res.cross_source_detected is True
        assert res.verification_reason == "cross_source_quote_rejected"

    def test_reply_resolution_keeps_sources_separate_and_blocks_contradiction_confirmed(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        candidate = UntrustedReplyCandidate(
            requirement_id="req_booking",
            requirement_name="Booking & payments",
            old_quote="pay with stripe",
            new_quote="embed mindbody instead of building custom stripe checkout",
            contradiction=True,
            contradiction_reason="Original requested Stripe; reply proposes Mindbody embed.",
            proposed_status="confirmed",  # AI wrongly tries to confirm a contradiction
            quote_verified=True,
        )

        resolution, old_audit, new_audit = verify_reply_resolution_candidate(
            candidate,
            original_message=sample_original_message,
            reply_message=sample_reply_message,
        )

        assert old_audit.quote_verified is True
        assert resolution.old_quote == "pay with Stripe"  # original casing preserved
        assert new_audit.quote_verified is True
        assert resolution.new_quote == "embed Mindbody instead of building custom Stripe checkout"
        assert resolution.proposed_status == RequirementStatus.UNCLEAR  # never CONFIRMED
        assert resolution.contradiction is True
        assert new_audit.verification_reason == "contradiction_requires_review"

    def test_reply_resolution_rejects_swapped_quotes(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        swapped = UntrustedReplyCandidate(
            requirement_id="req_budget",
            requirement_name="Budget",
            old_quote="Budget is capped at $3,500 total",  # wrong source (in reply)
            new_quote="keep the budget reasonable",  # wrong source (in original)
            proposed_status="confirmed",
            quote_verified=True,
        )

        resolution, old_audit, new_audit = verify_reply_resolution_candidate(
            swapped,
            original_message=sample_original_message,
            reply_message=sample_reply_message,
        )

        assert old_audit.cross_source_detected is True
        assert new_audit.cross_source_detected is True
        assert resolution.old_quote == ""
        assert resolution.new_quote == ""
        assert resolution.quote_verified is False
        assert resolution.proposed_status == RequirementStatus.MISSING
