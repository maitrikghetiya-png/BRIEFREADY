"""POST /api/analyze endpoint routing extraction strictly through Proof Lock."""

from __future__ import annotations

import asyncio
import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from app.config import Settings
from app.schemas import AnalyzeRequest, AnalyzeResponse, EvidenceSource, RequirementItem
from app.services.evidence_proof import PROOF_HEADER_NAME, create_evidence_proof_token
from app.services.extractor import (
    ExtractorError,
    ExtractorUnavailableError,
    RequirementExtractor,
    get_extractor,
)
from app.services.proof_lock import verify_requirement_candidate
from app.services.ranking import order_requirements_with_ranked_unresolved
from app.services.rate_limiter import enforce_rate_limit

logger = logging.getLogger("briefready.backend")

router = APIRouter(prefix="/api", tags=["analysis"])


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def analyze_message(
    payload: AnalyzeRequest,
    request: Request,
    response: Response,
    extractor: RequirementExtractor = Depends(get_extractor),
) -> AnalyzeResponse:
    """Extract candidate requirements from a client message and verify via Proof Lock.

    - Preserves `{ message }` -> `{ analysis_id, requirements }`.
    - Forces `source=ORIGINAL_MESSAGE` on every Gemini candidate.
    - Returns signed `X-BriefReady-Proof` header for tamper-evident reply resolution.
    - Returns static safe 502/503 messages on extractor failure or timeout.
    """
    settings: Settings = request.app.state.settings
    trimmed_len = len(payload.message.strip())
    if trimmed_len < settings.min_message_chars:
        raise HTTPException(
            status_code=422,
            detail=f"Client message must contain at least {settings.min_message_chars} non-whitespace characters.",
        )
    if len(payload.message) > settings.max_message_chars:
        raise HTTPException(
            status_code=422,
            detail=f"Client message must not exceed {settings.max_message_chars} characters.",
        )

    try:
        candidates = await asyncio.wait_for(
            extractor.extract_requirements(payload.message),
            timeout=settings.extractor_timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        logger.warning("analyze_extractor_timeout message_len=%d", len(payload.message))
        raise HTTPException(
            status_code=503,
            detail="Extraction service timed out.",
        ) from exc
    except ExtractorUnavailableError as exc:
        logger.warning("analyze_extractor_unavailable message_len=%d", len(payload.message))
        raise HTTPException(
            status_code=503,
            detail="Extraction service is unavailable.",
        ) from exc
    except ExtractorError as exc:
        logger.error("analyze_extractor_error message_len=%d", len(payload.message))
        raise HTTPException(
            status_code=502,
            detail="Extraction service returned an invalid response.",
        ) from exc

    verified_items: list[RequirementItem] = []
    seen_ids: set[str] = set()
    for candidate in candidates:
        if len(verified_items) >= settings.max_requirements:
            break
        if candidate.id in seen_ids:
            continue
        seen_ids.add(candidate.id)

        # Force ORIGINAL_MESSAGE: Gemini must never select USER_ADDED or REPLY_MESSAGE.
        locked_candidate = candidate.model_copy(
            update={"source": EvidenceSource.ORIGINAL_MESSAGE}
        )
        item, _ = verify_requirement_candidate(
            locked_candidate,
            original_message=payload.message,
        )
        verified_items.append(item)

    ordered_items = order_requirements_with_ranked_unresolved(verified_items)
    analysis_id = uuid.uuid4().hex

    proof_token = create_evidence_proof_token(
        analysis_id=analysis_id,
        original_message=payload.message,
        requirements=ordered_items,
        secret=settings.proof_signing_secret,
        ttl_seconds=settings.proof_token_ttl_seconds,
    )
    response.headers[PROOF_HEADER_NAME] = proof_token

    logger.info(
        "analyze_completed analysis_id=%s message_len=%d requirement_count=%d",
        analysis_id,
        len(payload.message),
        len(ordered_items),
    )

    return AnalyzeResponse(
        analysis_id=analysis_id,
        requirements=ordered_items,
    )
