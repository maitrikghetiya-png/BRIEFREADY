"""FastAPI application entry point for the BriefReady backend."""

from __future__ import annotations

import inspect
import logging
import re
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import Settings, get_settings
from app.routers import analyze, reply_resolve
from app.schemas import HealthResponse, ReadinessCheckStatus, ReadinessResponse
from app.services.evidence_proof import PROOF_HEADER_NAME
from app.services.extractor import RequirementExtractor
from app.services.gemini_extraction import GeminiRequirementExtractor
from app.services.rate_limiter import (
    NoOpRateLimiter,
    RateLimiter,
    RateLimiterUnavailableError,
    RedisRateLimiter,
)

logger = logging.getLogger("briefready.backend")

_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_DEFAULT_EXTRACTOR = object()

def _configure_logging() -> None:
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            "%(asctime)s %(levelname)s %(name)s %(message)s"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)


class BodySizeLimitMiddleware:
    """Pure ASGI middleware enforcing a strict maximum request body size."""

    def __init__(self, app: ASGIApp, *, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        # Fast-path Content-Length check.
        headers = dict(scope.get("headers") or ())
        raw_cl = headers.get(b"content-length")
        if raw_cl is not None:
            try:
                if int(raw_cl.decode("ascii")) > self.max_bytes:
                    response = JSONResponse(
                        status_code=413,
                        content={"detail": "Request body exceeds maximum allowed size."},
                    )
                    await response(scope, receive, send)
                    return
            except ValueError:
                response = JSONResponse(
                    status_code=400,
                    content={"detail": "Invalid Content-Length header."},
                )
                await response(scope, receive, send)
                return

        # Stream-safe check for chunked transfers or missing/spoofed Content-Length.
        total_read = 0
        chunks: list[bytes] = []
        while True:
            message: Message = await receive()
            if message["type"] == "http.disconnect":
                return
            if message["type"] != "http.request":
                continue
            body_part = message.get("body", b"")
            total_read += len(body_part)
            if total_read > self.max_bytes:
                response = JSONResponse(
                    status_code=413,
                    content={"detail": "Request body exceeds maximum allowed size."},
                )
                await response(scope, receive, send)
                return
            chunks.append(body_part)
            if not message.get("more_body", False):
                break

        full_body = b"".join(chunks)
        sent = False

        async def replay_receive() -> Message:
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": full_body, "more_body": False}
            return {"type": "http.disconnect"}

        await self.app(scope, replay_receive, send)


def create_app(
    settings: Settings | None = None,
    extractor: RequirementExtractor | None = _DEFAULT_EXTRACTOR,
    rate_limiter: RateLimiter | None = None,
) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    _configure_logging()
    app_settings = settings or get_settings()

    disable_docs = app_settings.is_production

    if isinstance(rate_limiter, NoOpRateLimiter) and app_settings.is_production:
        raise ValueError(
            "A real RateLimiter must be injected in production environments "
            "(NoOpRateLimiter is for development and test only)."
        )

    resolved_rate_limiter: RateLimiter
    if rate_limiter is not None:
        resolved_rate_limiter = rate_limiter
    elif app_settings.is_production:
        if not app_settings.redis_url:
            raise ValueError(
                "A real RateLimiter or valid REDIS_URL must be configured in production "
                "environments (NoOpRateLimiter is for development and test only)."
            )
        resolved_rate_limiter = RedisRateLimiter.from_settings(app_settings)
    else:
        resolved_rate_limiter = NoOpRateLimiter()

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        try:
            yield
        finally:
            limiter = getattr(application.state, "rate_limiter", None)
            close_fn = getattr(limiter, "close", None)
            if callable(close_fn):
                try:
                    result = close_fn()
                    if inspect.isawaitable(result):
                        await result
                except Exception as exc:
                    logger.warning(
                        "rate_limiter_shutdown_error error_type=%s",
                        type(exc).__name__,
                    )

    app = FastAPI(
        title=app_settings.app_name,
        version=app_settings.app_version,
        description=(
            "BriefReady backend foundation and Proof Lock quote verification service. "
            "Core rule: No quote, no Confirmed."
        ),
        docs_url=None if disable_docs else "/docs",
        redoc_url=None if disable_docs else "/redoc",
        openapi_url=None if disable_docs else "/openapi.json",
        lifespan=lifespan,
    )

    app.state.settings = app_settings
    app.state.extractor = (
        GeminiRequirementExtractor(settings=app_settings)
        if extractor is _DEFAULT_EXTRACTOR
        else extractor
    )

    app.state.rate_limiter = resolved_rate_limiter
    if app_settings.app_env == "development" and isinstance(
        app.state.rate_limiter, NoOpRateLimiter
    ):
        logger.warning(
            "rate_limiter=NoOpRateLimiter active (development/test only; no limits enforced)."
        )

    app.include_router(analyze.router)
    app.include_router(reply_resolve.router)

    # Enforce strict request body limit before JSON parsing.
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=app_settings.max_request_body_bytes)

    # Strict allowlist CORS configured from environment (never wildcard or 'null').
    allowed_origins = app_settings.cors_origin_list
    if allowed_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=allowed_origins,
            allow_credentials=True,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["Content-Type", "Authorization", "X-Request-ID", PROOF_HEADER_NAME],
            expose_headers=["X-Request-ID", PROOF_HEADER_NAME, "Retry-After"],
        )

    @app.middleware("http")
    async def request_metadata_middleware(request: Request, call_next):
        """Attach a validated request ID and log metadata only (never log bodies/messages)."""
        raw_request_id = request.headers.get("X-Request-ID", "")
        if _SAFE_REQUEST_ID_RE.match(raw_request_id):
            request_id = raw_request_id
        else:
            request_id = uuid.uuid4().hex
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "request_id=%s method=%s path=%s status=%s duration_ms=%s",
            request_id,
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        """Return safe 422 details without echoing raw client message text."""
        sanitized_fields: list[str] = []
        for err in exc.errors():
            loc = ".".join(str(part) for part in err.get("loc", ()) if part != "body")
            msg = err.get("msg", "Invalid value")
            sanitized_fields.append(f"{loc}: {msg}" if loc else msg)
        detail = "; ".join(sanitized_fields) if sanitized_fields else "Invalid request payload."
        logger.warning(
            "validation_error path=%s error_count=%d",
            request.url.path,
            len(sanitized_fields),
        )
        return JSONResponse(status_code=422, content={"detail": detail})

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request,
        exc: StarletteHTTPException,
    ) -> JSONResponse:
        """Return safe HTTP error JSON while preserving safe response headers (e.g. Retry-After)."""
        detail = exc.detail if isinstance(exc.detail, str) else "Request could not be completed."
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": detail},
            headers=exc.headers,
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request,
        exc: Exception,
    ) -> JSONResponse:
        """Hide internal details and avoid logging untrusted client payloads."""
        logger.error(
            "unhandled_error path=%s error_type=%s",
            request.url.path,
            type(exc).__name__,
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error."},
        )

    def _build_health() -> HealthResponse:
        return HealthResponse(
            status="ok",
            service="briefready-backend",
            version=app_settings.app_version,
            environment=app_settings.app_env,
        )

    @app.get("/health", response_model=HealthResponse, tags=["health"])
    async def health() -> HealthResponse:
        """Basic liveness endpoint."""
        return _build_health()

    @app.get("/api/health", response_model=HealthResponse, tags=["health"])
    async def api_health() -> HealthResponse:
        """API-prefixed liveness endpoint."""
        return _build_health()

    @app.get("/ready", response_model=ReadinessResponse, tags=["health"])
    async def ready() -> JSONResponse:
        """Readiness check verifying Redis connectivity (PING) and required prod dependencies.

        Never exposes Redis URLs, credentials, secrets, or internal exception messages,
        and never mutates rate-limit counters or application data.
        """
        checks: dict[str, ReadinessCheckStatus] = {}
        limiter = getattr(app.state, "rate_limiter", None)

        # 1. Redis connectivity via existing rate-limiter client/pool (read-only PING).
        if isinstance(limiter, RedisRateLimiter):
            try:
                await limiter.ping(
                    timeout_seconds=app_settings.rate_limit_redis_timeout_seconds
                )
                checks["redis"] = "ok"
            except (RateLimiterUnavailableError, Exception):
                checks["redis"] = "unavailable"
        elif isinstance(limiter, NoOpRateLimiter):
            checks["redis"] = "unavailable" if app_settings.is_production else "skipped"
        elif limiter is None:
            checks["redis"] = "unavailable" if app_settings.is_production else "skipped"
        else:
            checks["redis"] = "skipped"

        # 2. Proof signing secret presence (never expose or inspect contents beyond length).
        signing_secret = app_settings.proof_signing_secret or ""
        if app_settings.is_production:
            checks["proof_signing"] = "ok" if len(signing_secret) >= 32 else "not_configured"
        else:
            checks["proof_signing"] = "ok" if signing_secret else "not_configured"

        # 3. Extraction dependency readiness (server-side Gemini key or injected extractor).
        extractor_obj = getattr(app.state, "extractor", None)
        if extractor_obj is None:
            checks["gemini"] = "not_configured"
        elif isinstance(extractor_obj, GeminiRequirementExtractor):
            has_gemini = bool(extractor_obj.api_key) or extractor_obj.client is not None
            checks["gemini"] = "ok" if has_gemini else "not_configured"
        else:
            checks["gemini"] = "ok"

        redis_ok = checks["redis"] == "ok" or (
            not app_settings.is_production and checks["redis"] == "skipped"
        )
        # In non-production, allow a custom non-NoOp limiter without ping() to remain ready.
        if checks["redis"] == "skipped" and limiter is not None and not isinstance(limiter, NoOpRateLimiter):
            redis_ok = True

        if app_settings.is_production:
            is_ready = (
                redis_ok
                and checks["proof_signing"] == "ok"
                and checks["gemini"] == "ok"
            )
        else:
            is_ready = redis_ok

        payload = ReadinessResponse(
            status="ready" if is_ready else "not_ready",
            service="briefready-backend",
            checks=checks,
        )
        status_code = 200 if is_ready else 503
        return JSONResponse(status_code=status_code, content=payload.model_dump())

    return app


app = create_app()
