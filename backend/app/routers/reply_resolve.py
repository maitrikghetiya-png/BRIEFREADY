"""POST /api/reply-resolve endpoint with HMAC proof check, source separation, and Proof Lock."""

from __future__ import annotations

import asyncio
import logging

from fastapi import APIRouter, Depends, HTTPException, Request

from app.config import Settings
from app.schemas import ReplyResolveRequest, ReplyResolveResponse
from app.services.evidence_proof import (
    PROOF_HEADER_NAME,
    ProofTokenError,
    verify_evidence_proof_token,
)
from app.services.extractor import (
    ExtractorError,
    ExtractorUnavailableError,
    RequirementExtractor,
    get_extractor,
)
from app.services.rate_limiter import enforce_rate_limit
from app.services.reply_resolver import resolve_reply_candidates

logger = logging.getLogger("briefready.backend")

router = APIRouter(prefix="/api", tags=["reply-resolve"])


@router.post(
    "/reply-resolve",
    response_model=ReplyResolveResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def reply_resolve(
    payload: ReplyResolveRequest,
    request: Request,
    extractor: RequirementExtractor = Depends(get_extractor),
) -> ReplyResolveResponse:
    """Resolve open requirements from a client follow-up reply via Proof Lock.

    - Preserves `{ analysis_id, original_message, reply_message, requirements }` -> `{ resolutions }`.
    - Verifies `X-BriefReady-Proof` HMAC token before extraction runs.
    - Old quotes are verified ONLY against `original_message`.
    - New quotes are verified ONLY against `reply_message`.
    - Contradictions are always kept `unclear`.
    - Returns static safe 502/503 messages on extractor failure or timeout.
    """
    settings: Settings = request.app.state.settings

    if len(payload.original_message) > settings.max_message_chars:
        raise HTTPException(
            status_code=422,
            detail=f"Original message must not exceed {settings.max_message_chars} characters.",
        )
    if len(payload.reply_message.strip()) < settings.min_reply_chars:
        raise HTTPException(
            status_code=422,
            detail=f"Reply message must contain at least {settings.min_reply_chars} non-whitespace characters.",
        )
    if len(payload.reply_message) > settings.max_reply_chars:
        raise HTTPException(
            status_code=422,
            detail=f"Reply message must not exceed {settings.max_reply_chars} characters.",
        )
    if len(payload.requirements) > settings.max_requirements:
        raise HTTPException(
            status_code=422,
            detail=f"Requirements count must not exceed {settings.max_requirements}.",
        )

    proof_token = request.headers.get(PROOF_HEADER_NAME)
    try:
        verify_evidence_proof_token(
            proof_token,
            analysis_id=payload.analysis_id,
            original_message=payload.original_message,
            requirements=payload.requirements,
            secret=settings.proof_signing_secret,
        )
    except ProofTokenError as exc:
        logger.warning(
            "reply_resolve_proof_rejected analysis_id=%s status=%d",
            payload.analysis_id,
            exc.status_code,
        )
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    try:
        candidates = await asyncio.wait_for(
            extractor.extract_reply_updates(
                original_message=payload.original_message,
                reply_message=payload.reply_message,
                requirements=payload.requirements,
            ),
            timeout=settings.extractor_timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        logger.warning(
            "reply_resolve_extractor_timeout analysis_id=%s reply_len=%d",
            payload.analysis_id,
            len(payload.reply_message),
        )
        raise HTTPException(
            status_code=503,
            detail="Extraction service timed out.",
        ) from exc
    except ExtractorUnavailableError as exc:
        logger.warning(
            "reply_resolve_extractor_unavailable analysis_id=%s reply_len=%d",
            payload.analysis_id,
            len(payload.reply_message),
        )
        raise HTTPException(
            status_code=503,
            detail="Extraction service is unavailable.",
        ) from exc
    except ExtractorError as exc:
        logger.error(
            "reply_resolve_extractor_error analysis_id=%s reply_len=%d",
            payload.analysis_id,
            len(payload.reply_message),
        )
        raise HTTPException(
            status_code=502,
            detail="Extraction service returned an invalid response.",
        ) from exc

    resolutions = resolve_reply_candidates(
        original_message=payload.original_message,
        reply_message=payload.reply_message,
        requirements=payload.requirements,
        candidates=candidates,
        max_candidates=settings.max_requirements,
    )

    logger.info(
        "reply_resolve_completed analysis_id=%s original_len=%d reply_len=%d resolution_count=%d",
        payload.analysis_id,
        len(payload.original_message),
        len(payload.reply_message),
        len(resolutions),
    )

    return ReplyResolveResponse(resolutions=resolutions)
