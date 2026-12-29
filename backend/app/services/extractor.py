"""Extractor protocol and unavailable default for Gemini integration.

Integration boundary for Member 3 (Shubham):
- Implement `RequirementExtractor` using Gemini.
- Return UNTRUSTED candidate objects only (`UntrustedCandidateRequirement` /
  `UntrustedReplyCandidate`).
- Never treat AI-supplied `status`, `proposed_status`, or `quote_verified` as
  authoritative — Proof Lock independently verifies every quote.
- Never fabricate fallback requirements when Gemini is unavailable; raise
  `ExtractorUnavailableError` so the API returns HTTP 503.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol, runtime_checkable

from fastapi import Request

from app.schemas import (
    RequirementItem,
    UntrustedCandidateRequirement,
    UntrustedReplyCandidate,
)


class ExtractorUnavailableError(RuntimeError):
    """Raised when the configured AI extraction service is unavailable."""

    def __init__(self, message: str = "Extraction service is unavailable.") -> None:
        super().__init__(message)


class ExtractorError(RuntimeError):
    """Raised when the extraction provider returns malformed or invalid output."""

    def __init__(self, message: str = "Extraction service returned an invalid response.") -> None:
        super().__init__(message)


@runtime_checkable
class RequirementExtractor(Protocol):
    """Protocol that Shubham's Gemini extraction service must satisfy."""

    async def extract_requirements(
        self,
        message: str,
    ) -> Sequence[UntrustedCandidateRequirement]:
        """Extract untrusted candidate requirements from the original client message."""
        ...

    async def extract_reply_updates(
        self,
        *,
        original_message: str,
        reply_message: str,
        requirements: Sequence[RequirementItem],
    ) -> Sequence[UntrustedReplyCandidate]:
        """Extract untrusted candidate updates from a client follow-up reply."""
        ...


class UnavailableExtractor:
    """Default safe extractor used when no real Gemini provider is wired.

    Intentionally returns zero fake data and always raises
    `ExtractorUnavailableError` so endpoints respond with HTTP 503.
    """

    async def extract_requirements(
        self,
        message: str,
    ) -> Sequence[UntrustedCandidateRequirement]:
        raise ExtractorUnavailableError(
            "Gemini extraction service is not configured yet."
        )

    async def extract_reply_updates(
        self,
        *,
        original_message: str,
        reply_message: str,
        requirements: Sequence[RequirementItem],
    ) -> Sequence[UntrustedReplyCandidate]:
        raise ExtractorUnavailableError(
            "Gemini extraction service is not configured yet."
        )


def get_extractor(request: Request) -> RequirementExtractor:
    """FastAPI dependency returning the app-level extractor implementation."""
    extractor = getattr(request.app.state, "extractor", None)
    if extractor is None:
        return UnavailableExtractor()
    return extractor
