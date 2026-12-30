"""Rate-limiting integration boundary and shared Redis implementation.

Production deployments (`production` / `prod`) MUST use a real rate limiter
(e.g. `RedisRateLimiter` configured via `REDIS_URL`, or a custom `RateLimiter`
injected via `create_app(rate_limiter=...)`). Startup fails fast otherwise.

`NoOpRateLimiter` is strictly for local development and tests and does NOT
enforce any request limits.
"""

from __future__ import annotations

import asyncio
import hashlib
import inspect
import ipaddress
import logging
import math
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Protocol, runtime_checkable

from fastapi import HTTPException, Request

from app.config import Settings

logger = logging.getLogger("briefready.backend")

IPNetwork = ipaddress.IPv4Network | ipaddress.IPv6Network

# Atomic sliding-window log rate limiter executed server-side in Redis.
# Uses Redis TIME so multi-instance deployments share a consistent clock.
# KEYS[1]: rate limit bucket key
# ARGV[1]: max allowed requests per window
# ARGV[2]: window duration in milliseconds
# ARGV[3]: unique member identifier for this request
# Returns: {allowed (1 or 0), retry_after_ms}
_SLIDING_WINDOW_LUA = """
local key = KEYS[1]
local max_requests = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local member = ARGV[3]

local t = redis.call('TIME')
local now_ms = (tonumber(t[1]) * 1000) + math.floor(tonumber(t[2]) / 1000)
local window_start = now_ms - window_ms

redis.call('ZREMRANGEBYSCORE', key, '-inf', window_start)
local count = redis.call('ZCARD', key)

if count >= max_requests then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retry_after_ms = window_ms
    if oldest[2] then
        retry_after_ms = (tonumber(oldest[2]) + window_ms) - now_ms
        if retry_after_ms < 1 then
            retry_after_ms = 1
        end
    end
    return {0, retry_after_ms}
end

redis.call('ZADD', key, now_ms, member)
redis.call('PEXPIRE', key, window_ms)
return {1, 0}
"""

_ROUTE_BUCKETS: dict[str, str] = {
    "/api/analyze": "analyze",
    "/api/reply-resolve": "reply_resolve",
}


class RateLimiterUnavailableError(RuntimeError):
    """Raised when the backing rate-limit store cannot be reached or fails."""

    def __init__(self, message: str = "Rate limiting service is unavailable.") -> None:
        super().__init__(message)


@dataclass(frozen=True, slots=True)
class RateLimitDecision:
    """Outcome of a single rate-limit evaluation."""

    allowed: bool
    retry_after_seconds: int = 0


@runtime_checkable
class RateLimiter(Protocol):
    """Protocol for pluggable per-client request rate limiting."""

    async def allow_request(self, key: str, route: str) -> bool:
        """Return True if the request is allowed, False if rate-limited."""
        ...


class NoOpRateLimiter:
    """Development/test-only no-op limiter. Does NOT enforce rate limits.

    Rejected during application startup in production (`production` / `prod`).
    """

    async def allow_request(self, key: str, route: str) -> bool:
        return True


def _normalize_route_bucket(route: str) -> str:
    normalized = route.rstrip("/") or "/"
    return _ROUTE_BUCKETS.get(normalized, "default")


class RedisRateLimiter:
    """Shared atomic Redis-backed sliding-window rate limiter.

    Enforces independent per-client limits for `POST /api/analyze` and
    `POST /api/reply-resolve` across multiple backend instances. Never falls
    back to in-memory or NoOp limiting when Redis fails.
    """

    def __init__(
        self,
        redis_client: Any,
        *,
        key_prefix: str = "briefready:rl",
        window_seconds: int = 60,
        analyze_max_requests: int = 10,
        reply_resolve_max_requests: int = 20,
    ) -> None:
        self._client = redis_client
        self._key_prefix = key_prefix.strip() or "briefready:rl"
        self._window_seconds = max(1, int(window_seconds))
        self._analyze_max_requests = max(1, int(analyze_max_requests))
        self._reply_resolve_max_requests = max(1, int(reply_resolve_max_requests))

    @classmethod
    def from_settings(cls, settings: Settings) -> RedisRateLimiter:
        """Construct a RedisRateLimiter from validated Settings."""
        if not settings.redis_url:
            raise ValueError(
                "REDIS_URL must be explicitly configured for RedisRateLimiter."
            )
        try:
            import redis.asyncio as redis_async

            timeout = settings.rate_limit_redis_timeout_seconds
            client = redis_async.from_url(
                settings.redis_url,
                socket_connect_timeout=timeout,
                socket_timeout=timeout,
                decode_responses=False,
            )
        except Exception:
            raise ValueError("Failed to initialize Redis rate limiter client.") from None

        return cls(
            client,
            key_prefix=settings.rate_limit_key_prefix,
            window_seconds=settings.rate_limit_window_seconds,
            analyze_max_requests=settings.rate_limit_analyze_max_requests,
            reply_resolve_max_requests=settings.rate_limit_reply_resolve_max_requests,
        )

    def _limit_for_bucket(self, bucket: str) -> int:
        if bucket == "analyze":
            return self._analyze_max_requests
        if bucket == "reply_resolve":
            return self._reply_resolve_max_requests
        return min(self._analyze_max_requests, self._reply_resolve_max_requests)

    def _redis_key(self, client_key: str, bucket: str) -> str:
        # Hash the client key to prevent Redis key injection and avoid storing raw IPs in keys.
        key_digest = hashlib.sha256(client_key.encode("utf-8")).hexdigest()[:32]
        return f"{self._key_prefix}:{bucket}:{key_digest}"

    async def check_request(self, key: str, route: str) -> RateLimitDecision:
        """Atomically evaluate and record a request in Redis."""
        bucket = _normalize_route_bucket(route)
        redis_key = self._redis_key(key, bucket)
        max_requests = self._limit_for_bucket(bucket)
        window_ms = self._window_seconds * 1000
        member = uuid.uuid4().hex

        try:
            raw_result = await self._client.eval(
                _SLIDING_WINDOW_LUA,
                1,
                redis_key,
                str(max_requests),
                str(window_ms),
                member,
            )
        except Exception as exc:
            logger.warning(
                "rate_limiter_unavailable bucket=%s error_type=%s",
                bucket,
                type(exc).__name__,
            )
            raise RateLimiterUnavailableError(
                "Rate limiting service is unavailable."
            ) from None

        if not isinstance(raw_result, (list, tuple)) or len(raw_result) != 2:
            logger.warning("rate_limiter_invalid_response bucket=%s", bucket)
            raise RateLimiterUnavailableError(
                "Rate limiting service is unavailable."
            )

        try:
            allowed = int(raw_result[0]) == 1
            retry_after_ms = max(0, int(raw_result[1]))
        except (TypeError, ValueError):
            logger.warning("rate_limiter_invalid_response bucket=%s", bucket)
            raise RateLimiterUnavailableError(
                "Rate limiting service is unavailable."
            ) from None

        if allowed:
            return RateLimitDecision(allowed=True, retry_after_seconds=0)

        retry_after_seconds = max(1, math.ceil(retry_after_ms / 1000))
        return RateLimitDecision(allowed=False, retry_after_seconds=retry_after_seconds)

    async def allow_request(self, key: str, route: str) -> bool:
        """Return True if allowed, False if rate-limited."""
        decision = await self.check_request(key=key, route=route)
        return decision.allowed

    async def ping(self, *, timeout_seconds: float | None = None) -> bool:
        """Perform a read-only Redis PING using the existing client and connection pool.

        Applies a short timeout, never modifies rate-limit counters or app data,
        and raises RateLimiterUnavailableError without exposing URLs or secrets.
        """
        timeout = 2.0 if timeout_seconds is None else max(0.05, float(timeout_seconds))
        try:
            result = await asyncio.wait_for(self._client.ping(), timeout=timeout)
        except asyncio.TimeoutError:
            logger.warning("rate_limiter_ping_timeout")
            raise RateLimiterUnavailableError(
                "Rate limiting service is unavailable."
            ) from None
        except Exception as exc:
            logger.warning(
                "rate_limiter_ping_failed error_type=%s",
                type(exc).__name__,
            )
            raise RateLimiterUnavailableError(
                "Rate limiting service is unavailable."
            ) from None

        if not result:
            logger.warning("rate_limiter_ping_rejected")
            raise RateLimiterUnavailableError(
                "Rate limiting service is unavailable."
            )
        return True

    async def close(self) -> None:
        """Close the underlying Redis client cleanly during application shutdown."""
        close_fn = getattr(self._client, "aclose", None) or getattr(
            self._client, "close", None
        )
        if close_fn is None:
            return
        try:
            result = close_fn()
            if inspect.isawaitable(result):
                await result
        except Exception as exc:
            logger.warning(
                "rate_limiter_close_error error_type=%s",
                type(exc).__name__,
            )


def _is_trusted_ip(
    address: ipaddress.IPv4Address | ipaddress.IPv6Address,
    trusted_proxy_networks: Sequence[IPNetwork],
) -> bool:
    return any(address in network for network in trusted_proxy_networks)


def resolve_client_ip(
    request: Request,
    trusted_proxy_networks: Sequence[IPNetwork] = (),
) -> str:
    """Resolve the rate-limit client IP without blindly trusting X-Forwarded-For.

    `X-Forwarded-For` is parsed right-to-left ONLY when the immediate connection
    peer (`request.client.host`) belongs to `trusted_proxy_networks`. The
    right-most valid untrusted hop is returned so spoofed left-hand entries
    cannot bypass rate limiting.
    """
    peer_host = request.client.host.strip() if request.client and request.client.host else ""
    if not peer_host:
        return "unknown"

    if not trusted_proxy_networks:
        return peer_host

    try:
        peer_ip = ipaddress.ip_address(peer_host)
    except ValueError:
        return peer_host

    if not _is_trusted_ip(peer_ip, trusted_proxy_networks):
        return peer_host

    raw_xff = request.headers.get("X-Forwarded-For", "")
    if not raw_xff:
        return peer_host

    for raw_hop in reversed(raw_xff.split(",")):
        candidate = raw_hop.strip()
        if not candidate:
            continue
        try:
            candidate_ip = ipaddress.ip_address(candidate)
        except ValueError:
            # Malformed forwarded chain; refuse to trust earlier entries.
            return peer_host
        if not _is_trusted_ip(candidate_ip, trusted_proxy_networks):
            return str(candidate_ip)

    return peer_host


def get_rate_limiter(request: Request) -> RateLimiter:
    """Return the app-level rate limiter implementation."""
    limiter = getattr(request.app.state, "rate_limiter", None)
    if limiter is None:
        settings = getattr(request.app.state, "settings", None)
        if settings is not None and settings.is_production:
            raise RuntimeError(
                "A real RateLimiter must be configured in production environments."
            )
        return NoOpRateLimiter()
    return limiter


async def enforce_rate_limit(request: Request) -> None:
    """FastAPI dependency enforcing rate limiting via the configured limiter."""
    settings = getattr(request.app.state, "settings", None)
    limiter = get_rate_limiter(request)
    if settings is not None and settings.is_production and isinstance(limiter, NoOpRateLimiter):
        raise RuntimeError(
            "NoOpRateLimiter is not permitted in production environments."
        )
    trusted_networks = getattr(settings, "trusted_proxy_networks", ()) if settings is not None else ()
    default_window = getattr(settings, "rate_limit_window_seconds", 60) if settings is not None else 60
    client_ip = resolve_client_ip(request, trusted_networks)

    try:
        check_fn = getattr(limiter, "check_request", None)
        if callable(check_fn):
            decision = await check_fn(key=client_ip, route=request.url.path)
        else:
            allowed = await limiter.allow_request(key=client_ip, route=request.url.path)
            decision = RateLimitDecision(
                allowed=bool(allowed),
                retry_after_seconds=0 if allowed else int(default_window),
            )
    except RateLimiterUnavailableError:
        raise HTTPException(
            status_code=503,
            detail="Rate limiting service is unavailable.",
        ) from None

    if not decision.allowed:
        retry_after = max(1, int(decision.retry_after_seconds or default_window))
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )
