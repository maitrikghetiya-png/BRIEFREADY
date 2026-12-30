"""Pydantic v2 schemas for BriefReady API contracts and Proof Lock."""

from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class RequirementStatus(str, Enum):
    """Authoritative requirement status values matching frontend StatusBadge."""

    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"
    ADDED_BY_YOU = "added_by_you"


class EvidenceSource(str, Enum):
    """Tracks where a requirement or quote originated so sources never mix."""

    ORIGINAL_MESSAGE = "original_message"
    REPLY_MESSAGE = "reply_message"
    USER_ADDED = "added_by_you"


ImpactTag = Literal["cost", "timeline", "scope"]


class HealthResponse(BaseModel):
    """Safe health endpoint response."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"] = "ok"
    service: str = "briefready-backend"
    version: str
    environment: str


ReadinessCheckStatus = Literal["ok", "unavailable", "not_configured", "skipped"]


class ReadinessResponse(BaseModel):
    """Safe readiness endpoint response exposing check statuses only (no secrets/URLs)."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ready", "not_ready"]
    service: str = "briefready-backend"
    checks: dict[str, ReadinessCheckStatus]


class ErrorResponse(BaseModel):
    """Safe API error payload that never echoes raw client message content."""

    model_config = ConfigDict(extra="forbid")

    detail: str


class RequirementItem(BaseModel):
    """Verified requirement matching existing frontend POST /api/analyze contract."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=128)
    name: str = Field(..., min_length=1, max_length=200)
    status: RequirementStatus
    quote: str = Field(default="", max_length=12000)
    quote_verified: bool = Field(default=False)
    question: str = Field(default="", max_length=2000)
    impact: list[ImpactTag] = Field(default_factory=list, max_length=20)
    source: EvidenceSource | None = None
    previous_quote: str | None = Field(default=None, max_length=12000)
    user_reviewed: bool | None = None


class AnalyzeRequest(BaseModel):
    """Contract schema for POST /api/analyze (input validation bounds)."""

    model_config = ConfigDict(extra="forbid")

    message: str = Field(..., min_length=1, max_length=50000)

    @field_validator("message")
    @classmethod
    def _validate_non_blank_message(cls, value: str) -> str:
        trimmed = value.strip()
        if len(trimmed) < 10:
            raise ValueError("Client message must contain at least 10 non-whitespace characters.")
        if len(value) > 12000:
            raise ValueError("Client message exceeds maximum allowed length.")
        return value


class AnalyzeResponse(BaseModel):
    """Contract schema for POST /api/analyze response."""

    model_config = ConfigDict(extra="forbid")

    analysis_id: str
    requirements: list[RequirementItem] = Field(default_factory=list)


class ReplyResolveRequest(BaseModel):
    """Contract schema for POST /api/reply-resolve (keeps original and reply separate)."""

    model_config = ConfigDict(extra="forbid")

    analysis_id: str = Field(..., min_length=1, max_length=128)
    original_message: str = Field(..., min_length=1, max_length=50000)
    reply_message: str = Field(..., min_length=1, max_length=50000)
    requirements: list[RequirementItem] = Field(default_factory=list, max_length=500)

    @field_validator("original_message", "reply_message")
    @classmethod
    def _validate_non_blank_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message text must not be blank.")
        return value

    @model_validator(mode="after")
    def _reject_duplicate_requirement_ids(self) -> ReplyResolveRequest:
        seen: set[str] = set()
        for req in self.requirements:
            if req.id in seen:
                raise ValueError("Duplicate requirement IDs are not allowed.")
            seen.add(req.id)
        return self


class ReplyResolutionItem(BaseModel):
    """Verified reply resolution matching existing frontend POST /api/reply-resolve contract."""

    model_config = ConfigDict(extra="forbid")

    requirement_id: str
    requirement_name: str
    proposed_status: RequirementStatus
    old_quote: str = ""
    new_quote: str = ""
    quote_verified: bool = False
    contradiction: bool = False
    contradiction_reason: str = ""


class ReplyResolveResponse(BaseModel):
    """Contract schema for POST /api/reply-resolve response."""

    model_config = ConfigDict(extra="forbid")

    resolutions: list[ReplyResolutionItem] = Field(default_factory=list)


class UntrustedCandidateRequirement(BaseModel):
    """Untrusted candidate output (e.g. from Gemini extraction).

    Any AI-supplied status, quote_verified, or source fields are intentionally
    accepted only so Proof Lock and routers can explicitly ignore/override them.
    """

    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=128)
    name: str = Field(..., min_length=1, max_length=200)
    quote: str | None = Field(default="", max_length=12000)
    question: str = Field(default="", max_length=2000)
    impact: list[ImpactTag] = Field(default_factory=lambda: ["scope"], max_length=20)
    category: str | None = Field(default=None, max_length=64)
    source: EvidenceSource = Field(default=EvidenceSource.ORIGINAL_MESSAGE)
    # Untrusted AI fields — NEVER trusted by Proof Lock:
    status: str | None = Field(default=None, max_length=64)
    quote_verified: bool | None = Field(default=None)


class UntrustedReplyCandidate(BaseModel):
    """Untrusted candidate update extracted from a client follow-up reply."""

    model_config = ConfigDict(extra="ignore")

    requirement_id: str = Field(..., min_length=1, max_length=128)
    requirement_name: str = Field(..., min_length=1, max_length=200)
    old_quote: str | None = Field(default="", max_length=12000)
    new_quote: str | None = Field(default="", max_length=12000)
    contradiction: bool = Field(default=False)
    contradiction_reason: str = Field(default="", max_length=500)
    category: str | None = Field(default=None, max_length=64)
    # Untrusted AI fields — NEVER trusted by Proof Lock:
    proposed_status: str | None = Field(default=None, max_length=64)
    quote_verified: bool | None = Field(default=None)


class ProofLockResult(BaseModel):
    """Immutable audit result emitted by Proof Lock verification."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    status: RequirementStatus
    quote_verified: bool
    matched_quote: str
    candidate_quote: str
    source: EvidenceSource
    verification_reason: str
    specificity_flags: tuple[str, ...] = ()
    match_start: int | None = None
    match_end: int | None = None
    cross_source_detected: bool = False
