"""Typed environment configuration for the BriefReady backend."""

from __future__ import annotations

import ipaddress
import secrets
from functools import lru_cache
from urllib.parse import urlparse

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_MIN_PRODUCTION_SECRET_CHARS = 32
_PRODUCTION_ENVS = frozenset({"production", "prod"})
IPNetwork = ipaddress.IPv4Network | ipaddress.IPv6Network


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "BriefReady Backend"
    app_version: str = "0.2.0"
    app_env: str = Field(default="development")
    app_host: str = Field(default="0.0.0.0")
    app_port: int = Field(default=8000, ge=1, le=65535)

    # Stored as comma-separated string so env parsing never breaks on simple lists.
    cors_origins: str = Field(default="http://localhost:3000,http://127.0.0.1:3000")

    # Comma-separated exact IP addresses or CIDR ranges of trusted reverse proxies.
    # Leave empty unless the backend sits behind a known proxy you control;
    # X-Forwarded-For is ignored for any peer outside this list.
    trusted_proxy_ips: str = Field(default="")

    # Server-side HMAC-SHA256 secret for tamper-evident X-BriefReady-Proof tokens.
    # Production/prod MUST explicitly configure >=32 characters.
    # In development/test, an empty/unset value triggers ephemeral CSPRNG generation.
    proof_signing_secret: str = Field(default="", repr=False)
    proof_token_ttl_seconds: int = Field(default=3600, ge=60, le=86400)

    # Request and AI extraction safety boundaries.
    max_request_body_bytes: int = Field(default=262144, ge=1024, le=5 * 1024 * 1024)
    extractor_timeout_seconds: float = Field(default=20.0, ge=0.1, le=120.0)

    # Dynamic input validation boundaries aligned with frontend constraints.
    min_message_chars: int = Field(default=10, ge=1)
    max_message_chars: int = Field(default=12000, ge=100)
    min_reply_chars: int = Field(default=1, ge=1)
    max_reply_chars: int = Field(default=12000, ge=100)
    max_requirements: int = Field(default=100, ge=1, le=500)

    # Reserved for server-side Gemini integration (never sent to clients).
    gemini_api_key: str | None = Field(default=None, repr=False)
    gemini_model: str = Field(default="gemini-3.5-flash-lite")

    # Shared Redis-backed rate limiting configuration (required in production
    # unless a custom RateLimiter instance is injected into create_app).
    redis_url: str | None = Field(default=None, repr=False)
    rate_limit_key_prefix: str = Field(default="briefready:rl")
    rate_limit_window_seconds: int = Field(default=60, ge=1, le=86400)
    rate_limit_analyze_max_requests: int = Field(default=10, ge=1, le=10000)
    rate_limit_reply_resolve_max_requests: int = Field(default=20, ge=1, le=10000)
    rate_limit_redis_timeout_seconds: float = Field(default=2.0, ge=0.1, le=30.0)

    @field_validator("app_env")
    @classmethod
    def _normalize_env(cls, value: str) -> str:
        return value.strip().lower() or "development"

    @field_validator("proof_signing_secret", mode="before")
    @classmethod
    def _normalize_signing_secret(cls, value: object) -> str:
        if value is None:
            return ""
        if not isinstance(value, str):
            raise ValueError("PROOF_SIGNING_SECRET must be a string.")
        return value.strip()

    @field_validator("trusted_proxy_ips")
    @classmethod
    def _validate_trusted_proxy_ips(cls, value: str) -> str:
        for raw in value.split(","):
            entry = raw.strip()
            if not entry:
                continue
            try:
                network = ipaddress.ip_network(entry, strict=False)
            except ValueError as exc:
                raise ValueError(
                    "TRUSTED_PROXY_IPS contains an invalid IP address or CIDR entry."
                ) from exc
            if network.prefixlen == 0:
                raise ValueError(
                    "TRUSTED_PROXY_IPS must not include overly broad /0 networks."
                )
        return value

    @field_validator("redis_url", mode="before")
    @classmethod
    def _validate_redis_url(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("REDIS_URL must be a string.")
        stripped = value.strip()
        if not stripped:
            return None
        parsed = urlparse(stripped)
        if parsed.scheme not in {"redis", "rediss", "unix"}:
            raise ValueError(
                "REDIS_URL must use a redis://, rediss://, or unix:// scheme."
            )
        if parsed.scheme in {"redis", "rediss"} and not parsed.hostname:
            raise ValueError("REDIS_URL must include a valid hostname.")
        if parsed.scheme == "unix" and not parsed.path:
            raise ValueError("REDIS_URL with unix:// must include a socket path.")
        return stripped

    @field_validator("rate_limit_key_prefix")
    @classmethod
    def _validate_rate_limit_key_prefix(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped or any(ch.isspace() for ch in stripped):
            raise ValueError(
                "RATE_LIMIT_KEY_PREFIX must be non-empty and contain no whitespace."
            )
        return stripped

    @model_validator(mode="after")
    def _enforce_signing_secret_policy(self) -> Settings:
        secret = self.proof_signing_secret
        if self.is_production:
            if not secret:
                raise ValueError(
                    "PROOF_SIGNING_SECRET must be explicitly configured in production environments."
                )
            if len(secret) < _MIN_PRODUCTION_SECRET_CHARS:
                raise ValueError(
                    f"PROOF_SIGNING_SECRET must be at least {_MIN_PRODUCTION_SECRET_CHARS} "
                    "characters long in production environments."
                )
        elif not secret:
            self.proof_signing_secret = secrets.token_urlsafe(32)
        return self

    @property
    def is_production(self) -> bool:
        return self.app_env in _PRODUCTION_ENVS

    @property
    def trusted_proxy_networks(self) -> tuple[IPNetwork, ...]:
        """Return parsed trusted reverse-proxy IP networks."""
        networks: list[IPNetwork] = []
        for raw in self.trusted_proxy_ips.split(","):
            entry = raw.strip()
            if not entry:
                continue
            networks.append(ipaddress.ip_network(entry, strict=False))
        return tuple(networks)

    @property
    def cors_origin_list(self) -> list[str]:
        """Return validated, deduplicated http/https CORS origins (no wildcards or 'null')."""
        origins: list[str] = []
        for raw in self.cors_origins.split(","):
            origin = raw.strip().rstrip("/")
            if not origin or origin == "*" or origin.lower() == "null":
                continue
            parsed = urlparse(origin)
            if parsed.scheme not in {"http", "https"} or not parsed.netloc:
                continue
            normalized = f"{parsed.scheme}://{parsed.netloc}"
            if normalized not in origins:
                origins.append(normalized)
        return origins


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
