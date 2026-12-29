"""Rate-limiting integration boundary for BriefReady endpoints.

Production deployments (`production` / `prod`) MUST inject a real rate limiter
implementation (e.g. Redis sliding window or edge-backed store) via
`create_app(rate_limiter=...)`. Startup fails fast otherwise.

`NoOpRateLimiter` is strictly for local development and tests and does NOT
enforce any request limits.
"""

from __future__ import annotations

import ipaddress
from collections.abc import Sequence
from typing import Protocol, runtime_checkable

from fastapi import HTTPException, Request

IPNetwork = ipaddress.IPv4Network | ipaddress.IPv6Network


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
    client_ip = resolve_client_ip(request, trusted_networks)
    allowed = await limiter.allow_request(key=client_ip, route=request.url.path)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please try again later.",
        )
