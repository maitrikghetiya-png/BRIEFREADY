
"""Gemini-backed implementation of the RequirementExtractor protocol."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Literal, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.config import Settings, get_settings
from app.schemas import (
    RequirementItem,
    UntrustedCandidateRequirement,
    UntrustedReplyCandidate,
)
from app.services.extractor import (
    ExtractorError,
    ExtractorUnavailableError,
)

ImpactTag = Literal["cost", "timeline", "scope"]
T = TypeVar("T", bound=BaseModel)


class GeminiRequirementItem(BaseModel):
    """Strict Gemini output schema for one requirement."""
    model_config = ConfigDict(extra="ignore")

    id: str
    name: str
    quote: str | None = ""
    question: str = ""
    impact: list[ImpactTag] = Field(default_factory=lambda: ["scope"])
    category: str | None = None
    source: str | None = None
    status: str | None = None
    quote_verified: bool | None = None


class GeminiReplyItem(BaseModel):
    """Strict Gemini output schema for one reply update."""
    model_config = ConfigDict(extra="ignore")

    requirement_id: str
    requirement_name: str
    old_quote: str | None = ""
    new_quote: str | None = ""
    contradiction: bool = False
    contradiction_reason: str = ""
    category: str | None = None
    proposed_status: str | None = None
    quote_verified: bool | None = None


class RequirementOutput(BaseModel):
    model_config = ConfigDict(extra="ignore")
    requirements: list[GeminiRequirementItem] = Field(default_factory=list)


class ReplyOutput(BaseModel):
    model_config = ConfigDict(extra="ignore")
    updates: list[GeminiReplyItem] = Field(default_factory=list)


class GeminiRequirementExtractor:
    """Extract untrusted requirement candidates using Gemini."""

    def __init__(
        self,
        settings: Settings | None = None,
        client=None,
        model: str | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.api_key = (
            self.settings.gemini_api_key or os.getenv("GEMINI_API_KEY")
        )
        self.model = (
            model or self.settings.gemini_model
        )
        self.client = client

    def _get_client(self):
        if not self.api_key and self.client is None:
            raise ExtractorUnavailableError(
                "Gemini API key is not configured."
            )
        if self.client is None:
            self.client = genai.Client(api_key=self.api_key)
        return self.client

    def _load_prompt(self) -> str:
        prompt_path = (
            Path(__file__).parent
            / "prompt_templates"
            / "requirement_extraction_v1.txt"
        )
        try:
            return prompt_path.read_text(encoding="utf-8")
        except OSError as exc:
            raise ExtractorUnavailableError(
                "Extraction prompt is unavailable."
            ) from exc

    async def _generate(
        self,
        *,
        instruction: str,
        payload: dict,
        response_schema: type[T],
    ) -> T:
        """Generate and validate structured JSON from Gemini."""
        client = self._get_client()

        try:
            response = await client.aio.models.generate_content(
                model=self.model,
                contents=json.dumps(payload, ensure_ascii=False),
                config=types.GenerateContentConfig(
                    system_instruction=instruction,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                    temperature=0.1,
                ),
            )
        except Exception as exc:
            raise ExtractorUnavailableError(
                "Gemini provider request failed."
            ) from exc

        response_text = response.text
        if not response_text:
            raise ExtractorError(
                "Gemini returned an empty response."
            )

        try:
            return response_schema.model_validate_json(response_text)
        except (ValidationError, ValueError, TypeError) as exc:
            raise ExtractorError(
                "Gemini returned malformed structured JSON."
            ) from exc

    async def extract_requirements(
        self,
        message: str,
    ) -> list[UntrustedCandidateRequirement]:
        """Extract untrusted candidates from the original client message."""
        result = await self._generate(
            instruction=self._load_prompt(),
            payload={
                "task": "original_message_extraction",
                "client_message": message,
            },
            response_schema=RequirementOutput,
        )

        candidates = []
        for item in result.requirements:
            try:
                candidate = UntrustedCandidateRequirement.model_validate(
                    item.model_dump()
                )
            except ValidationError as exc:
                raise ExtractorError(
                    "Gemini returned an invalid requirement candidate."
                ) from exc

            candidates.append(candidate)

        return candidates

    async def extract_reply_updates(
        self,
        *,
        original_message: str,
        reply_message: str,
        requirements: list[RequirementItem],
    ) -> list[UntrustedReplyCandidate]:
        """Extract untrusted updates from a client's follow-up reply."""
        existing_requirements = [
            {
                "id": requirement.id,
                "name": requirement.name,
                "quote": requirement.quote,
                "status": requirement.status.value,
            }
            for requirement in requirements
        ]

        result = await self._generate(
            instruction=self._load_prompt(),
            payload={
                "task": "client_reply_extraction",
                "original_message": original_message,
                "reply_message": reply_message,
                "existing_requirements": existing_requirements,
            },
            response_schema=ReplyOutput,
        )

        requirement_map = {
            requirement.id: requirement
            for requirement in requirements
        }

        candidates = []
        for item in result.updates:
            try:
                candidate = UntrustedReplyCandidate.model_validate(
                    item.model_dump()
                )
            except ValidationError as exc:
                raise ExtractorError(
                    "Gemini returned an invalid reply candidate."
                ) from exc

            existing = requirement_map.get(candidate.requirement_id)

            # Never allow Gemini to invent requirement identities.
            if existing is None:
                continue

            # Preserve authoritative requirement identity and original quote.
            candidate = candidate.model_copy(
                update={
                    "requirement_name": existing.name,
                    "old_quote": existing.quote,
                }
            )

            candidates.append(candidate)

        return candidates

