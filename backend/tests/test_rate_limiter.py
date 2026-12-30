"""Dedicated tests for shared Redis-backed RateLimiter and startup/shutdown lifecycle."""

from __future__ import annotations

import asyncio
from collections.abc import Sequence

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.main import create_app
from app.schemas import RequirementItem, UntrustedCandidateRequirement, UntrustedReplyCandidate
from app.services.evidence_proof import PROOF_HEADER_NAME, create_evidence_proof_token
from app.services.rate_limiter import (
    _SLIDING_WINDOW_LUA,
    NoOpRateLimiter,
    RateLimiter,
    RateLimiterUnavailableError,
    RedisRateLimiter,
)

_SIGNING_SECRET = "redis-rl-test-signing-secret-32-chars-min"


class _StubExtractor:
    async def extract_requirements(
        self, message: str
    ) -> Sequence[UntrustedCandidateRequirement]:
        return []

    async def extract_reply_updates(
        self,
        *,
        original_message: str,
        reply_message: str,
        requirements: Sequence[RequirementItem],
    ) -> Sequence[UntrustedReplyCandidate]:
        return []


class _FakeAtomicRedis:
    """In-memory deterministic stand-in executing the sliding-window contract."""

    def __init__(self, *, now_ms: int = 1_700_000_000_000) -> None:
        self.now_ms = now_ms
        self.buckets: dict[str, list[tuple[str, int]]] = {}
        self.eval_calls: list[tuple[str, int, str, str, str, str]] = []
        self.ping_calls: int = 0
        self.closed = False
        self.fail_with: Exception | None = None
        self.ping_fail_with: Exception | None = None
        self.ping_delay_seconds: float = 0.0
        self.ping_result: bool = True
        self.bad_return: object | None = None

    async def ping(self) -> bool:
        self.ping_calls += 1
        if self.ping_delay_seconds > 0:
            await asyncio.sleep(self.ping_delay_seconds)
        if self.ping_fail_with is not None:
            raise self.ping_fail_with
        return self.ping_result

    async def eval(
        self,
        script: str,
        numkeys: int,
        key: str,
        max_requests: str,
        window_ms: str,
        member: str,
    ):
        self.eval_calls.append((script, numkeys, key, max_requests, window_ms, member))
        if self.fail_with is not None:
            raise self.fail_with
        if self.bad_return is not None:
            return self.bad_return

        assert script == _SLIDING_WINDOW_LUA
        assert numkeys == 1
        limit = int(max_requests)
        win = int(window_ms)
        cutoff = self.now_ms - win

        entries = [(m, ts) for m, ts in self.buckets.get(key, []) if ts > cutoff]
        if len(entries) >= limit:
            oldest_ts = min(ts for _, ts in entries)
            retry_after_ms = max(1, (oldest_ts + win) - self.now_ms)
            self.buckets[key] = entries
            return [0, retry_after_ms]

        entries.append((member, self.now_ms))
        self.buckets[key] = entries
        return [1, 0]

    async def aclose(self) -> None:
        self.closed = True


class _SyncCloseOnlyClient:
    """Client double exposing only synchronous close() instead of aclose()."""

    def __init__(self) -> None:
        self.closed = False

    def close(self) -> None:
        self.closed = True


class TestRedisConfigAndInitialization:
    def test_missing_redis_url_rejected_by_from_settings(self) -> None:
        settings = Settings(_env_file=None, app_env="test", redis_url=None)
        with pytest.raises(ValueError, match="REDIS_URL"):
            RedisRateLimiter.from_settings(settings)

    @pytest.mark.parametrize(
        "bad_url",
        [
            "http://user:SUPER_SECRET_PW@redis.internal:6379/0",
            "redis://",
            "unix://",
        ],
    )
    def test_invalid_redis_url_rejected_without_leaking_credentials(
        self, bad_url: str
    ) -> None:
        with pytest.raises(ValidationError) as exc_info:
            Settings(_env_file=None, app_env="test", redis_url=bad_url)
        assert "SUPER_SECRET_PW" not in str(exc_info.value)

    def test_valid_redis_url_hidden_from_settings_repr(self) -> None:
        url = "rediss://default:SUPER_SECRET_PW@redis.internal:6380/1"
        settings = Settings(_env_file=None, app_env="test", redis_url=url)
        assert settings.redis_url == url
        assert "SUPER_SECRET_PW" not in repr(settings)

    def test_invalid_key_prefix_rejected(self) -> None:
        with pytest.raises(ValidationError):
            Settings(_env_file=None, app_env="test", rate_limit_key_prefix="  ")
        with pytest.raises(ValidationError):
            Settings(_env_file=None, app_env="test", rate_limit_key_prefix="bad prefix")

    def test_from_settings_initializes_redis_limiter(self, monkeypatch: pytest.MonkeyPatch) -> None:
        import redis.asyncio as redis_async

        captured: dict[str, object] = {}
        fake_client = _FakeAtomicRedis()

        def _fake_from_url(url: str, **kwargs):
            captured["url"] = url
            captured["kwargs"] = kwargs
            return fake_client

        monkeypatch.setattr(redis_async, "from_url", _fake_from_url)
        settings = Settings(
            _env_file=None,
            app_env="test",
            redis_url="rediss://default:secret@redis.example:6380/0",
            rate_limit_key_prefix="br:prod",
            rate_limit_window_seconds=45,
            rate_limit_analyze_max_requests=5,
            rate_limit_reply_resolve_max_requests=12,
            rate_limit_redis_timeout_seconds=1.5,
        )
        limiter = RedisRateLimiter.from_settings(settings)
        assert isinstance(limiter, RateLimiter)
        assert captured["url"] == settings.redis_url
        assert captured["kwargs"] == {
            "socket_connect_timeout": 1.5,
            "socket_timeout": 1.5,
            "decode_responses": False,
        }


class TestAtomicSlidingWindowAndEndpointSeparation:
    def test_shared_redis_atomic_limit_and_window_rollover(self) -> None:
        shared_redis = _FakeAtomicRedis(now_ms=100_000)
        instance_a = RedisRateLimiter(
            shared_redis,
            window_seconds=60,
            analyze_max_requests=2,
            reply_resolve_max_requests=5,
        )
        instance_b = RedisRateLimiter(
            shared_redis,
            window_seconds=60,
            analyze_max_requests=2,
            reply_resolve_max_requests=5,
        )

        # Two requests across separate backend instances hit the shared limit.
        d1 = asyncio.run(instance_a.check_request("203.0.113.10", "/api/analyze"))
        d2 = asyncio.run(instance_b.check_request("203.0.113.10", "/api/analyze"))
        assert d1.allowed is True
        assert d2.allowed is True

        # Unique member IDs per request prevent same-ms overwrites.
        members = [call[5] for call in shared_redis.eval_calls]
        assert len(set(members)) == 2
        # Raw IP is hashed rather than stored directly in Redis keys.
        assert all("203.0.113.10" not in call[2] for call in shared_redis.eval_calls)

        # Advance 15s -> 3rd request blocked with Retry-After ~= 45s.
        shared_redis.now_ms += 15_000
        d3 = asyncio.run(instance_a.check_request("203.0.113.10", "/api/analyze"))
        assert d3.allowed is False
        assert d3.retry_after_seconds == 45

        # Trailing slash maps to the exact same analyze bucket.
        d_slash = asyncio.run(instance_b.check_request("203.0.113.10", "/api/analyze/"))
        assert d_slash.allowed is False

        # Advancing past the full 60s window frees slots.
        shared_redis.now_ms += 45_000
        d4 = asyncio.run(instance_b.check_request("203.0.113.10", "/api/analyze"))
        assert d4.allowed is True

    def test_analyze_and_reply_resolve_limits_are_separate_with_retry_after(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        fake_redis = _FakeAtomicRedis(now_ms=500_000)
        limiter = RedisRateLimiter(
            fake_redis,
            window_seconds=60,
            analyze_max_requests=1,
            reply_resolve_max_requests=2,
        )
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
            cors_origins="https://app.briefready.example",
        )
        app = create_app(
            settings=settings,
            extractor=_StubExtractor(),
            rate_limiter=limiter,
        )
        token = create_evidence_proof_token(
            analysis_id="rl-test",
            original_message=sample_original_message,
            requirements=[],
            secret=_SIGNING_SECRET,
            ttl_seconds=3600,
        )
        reply_body = {
            "analysis_id": "rl-test",
            "original_message": sample_original_message,
            "reply_message": sample_reply_message,
            "requirements": [],
        }

        with TestClient(app, raise_server_exceptions=False) as client:
            # First /api/analyze succeeds; second hits 429 with Retry-After and CORS expose header.
            assert client.post("/api/analyze", json={"message": sample_original_message}).status_code == 200
            fake_redis.now_ms += 10_000
            blocked = client.post(
                "/api/analyze",
                headers={"Origin": "https://app.briefready.example"},
                json={"message": sample_original_message},
            )
            assert blocked.status_code == 429
            assert blocked.json() == {"detail": "Rate limit exceeded. Please try again later."}
            assert blocked.headers.get("Retry-After") == "50"
            assert "retry-after" in blocked.headers.get("access-control-expose-headers", "").lower()

            # /api/reply-resolve has its own independent limit (2 allowed before 429).
            assert (
                client.post(
                    "/api/reply-resolve",
                    headers={PROOF_HEADER_NAME: token},
                    json=reply_body,
                ).status_code
                == 200
            )
            assert (
                client.post(
                    "/api/reply-resolve",
                    headers={PROOF_HEADER_NAME: token},
                    json=reply_body,
                ).status_code
                == 200
            )
            reply_blocked = client.post(
                "/api/reply-resolve",
                headers={PROOF_HEADER_NAME: token},
                json=reply_body,
            )
            assert reply_blocked.status_code == 429
            assert reply_blocked.headers.get("Retry-After") == "60"

        # Lifespan shutdown cleanly closed Redis client.
        assert fake_redis.closed is True


class TestRedisFailureAndProductionStartup:
    def test_redis_runtime_failure_returns_safe_503_without_fallback(
        self, sample_original_message: str
    ) -> None:
        secret = "redis://default:SUPER_SECRET_REDIS_PW@internal-redis:6379/0"
        fake_redis = _FakeAtomicRedis()
        fake_redis.fail_with = ConnectionError(f"failed connecting to {secret}")
        limiter = RedisRateLimiter(fake_redis, analyze_max_requests=10)
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
        )
        app = create_app(
            settings=settings,
            extractor=_StubExtractor(),
            rate_limiter=limiter,
        )
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 503
        assert resp.json() == {"detail": "Rate limiting service is unavailable."}
        assert "SUPER_SECRET_REDIS_PW" not in resp.text
        assert "internal-redis" not in resp.text

    def test_redis_invalid_eval_response_raises_unavailable(self) -> None:
        fake_redis = _FakeAtomicRedis()
        fake_redis.bad_return = ["not-an-int", "oops"]
        limiter = RedisRateLimiter(fake_redis)
        with pytest.raises(RateLimiterUnavailableError):
            asyncio.run(limiter.check_request("198.51.100.2", "/api/analyze"))

    @pytest.mark.parametrize("env", ["production", "prod"])
    def test_production_fails_without_redis_or_with_noop(self, env: str) -> None:
        settings = Settings(
            _env_file=None,
            app_env=env,
            proof_signing_secret=_SIGNING_SECRET,
            redis_url=None,
        )
        with pytest.raises(ValueError, match="REDIS_URL"):
            create_app(settings=settings, extractor=_StubExtractor(), rate_limiter=None)

        settings_with_redis = Settings(
            _env_file=None,
            app_env=env,
            proof_signing_secret=_SIGNING_SECRET,
            redis_url="redis://localhost:6379/0",
        )
        with pytest.raises(ValueError, match="NoOpRateLimiter"):
            create_app(
                settings=settings_with_redis,
                extractor=_StubExtractor(),
                rate_limiter=NoOpRateLimiter(),
            )

    def test_production_auto_builds_redis_limiter_from_settings(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        import redis.asyncio as redis_async

        fake_client = _FakeAtomicRedis()
        monkeypatch.setattr(redis_async, "from_url", lambda url, **kwargs: fake_client)

        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
            redis_url="redis://redis.internal:6379/0",
        )
        app = create_app(settings=settings, extractor=_StubExtractor(), rate_limiter=None)
        assert isinstance(app.state.rate_limiter, RedisRateLimiter)
        with TestClient(app, raise_server_exceptions=False) as client:
            assert client.get("/health").status_code == 200
        assert fake_client.closed is True

    def test_sync_close_fallback_works_on_shutdown(self) -> None:
        sync_client = _SyncCloseOnlyClient()
        limiter = RedisRateLimiter(sync_client)
        asyncio.run(limiter.close())
        assert sync_client.closed is True

    @pytest.mark.parametrize("env", ["development", "test"])
    def test_dev_and_test_still_allow_default_noop_limiter(self, env: str) -> None:
        settings = Settings(_env_file=None, app_env=env, redis_url=None)
        app = create_app(settings=settings, extractor=_StubExtractor())
        assert isinstance(app.state.rate_limiter, NoOpRateLimiter)

    def test_trusted_proxy_ip_enforced_with_redis_limiter(
        self, sample_original_message: str
    ) -> None:
        fake_redis = _FakeAtomicRedis(now_ms=10_000)
        limiter = RedisRateLimiter(fake_redis, analyze_max_requests=1, window_seconds=60)
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
            trusted_proxy_ips="10.0.0.0/8",
        )
        app = create_app(
            settings=settings,
            extractor=_StubExtractor(),
            rate_limiter=limiter,
        )
        with TestClient(app, client=("10.0.0.5", 12345), raise_server_exceptions=False) as client:
            # Spoofed left-most IP changes, real rightmost untrusted IP stays 198.51.100.7.
            r1 = client.post(
                "/api/analyze",
                headers={"X-Forwarded-For": "1.1.1.1, 198.51.100.7, 10.0.0.2"},
                json={"message": sample_original_message},
            )
            r2 = client.post(
                "/api/analyze",
                headers={"X-Forwarded-For": "2.2.2.2, 198.51.100.7, 10.0.0.9"},
                json={"message": sample_original_message},
            )
            # Different real untrusted IP gets its own fresh bucket.
            r3 = client.post(
                "/api/analyze",
                headers={"X-Forwarded-For": "198.51.100.8, 10.0.0.9"},
                json={"message": sample_original_message},
            )
        assert r1.status_code == 200
        assert r2.status_code == 429
        assert r3.status_code == 200

        # Untrusted direct peer cannot spoof X-Forwarded-For to bypass its own limit.
        fake_redis2 = _FakeAtomicRedis(now_ms=10_000)
        app2 = create_app(
            settings=settings,
            extractor=_StubExtractor(),
            rate_limiter=RedisRateLimiter(fake_redis2, analyze_max_requests=1, window_seconds=60),
        )
        with TestClient(app2, client=("203.0.113.50", 12345), raise_server_exceptions=False) as client:
            u1 = client.post(
                "/api/analyze",
                headers={"X-Forwarded-For": "198.51.100.1"},
                json={"message": sample_original_message},
            )
            u2 = client.post(
                "/api/analyze",
                headers={"X-Forwarded-For": "198.51.100.2"},
                json={"message": sample_original_message},
            )
        assert u1.status_code == 200
        assert u2.status_code == 429


class TestReadinessEndpoint:
    def test_ready_returns_200_reuses_client_and_does_not_mutate_counters(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        import redis.asyncio as redis_async

        from_url_calls = 0
        fake_client = _FakeAtomicRedis()

        def _fake_from_url(url: str, **kwargs):
            nonlocal from_url_calls
            from_url_calls += 1
            return fake_client

        monkeypatch.setattr(redis_async, "from_url", _fake_from_url)
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
            redis_url="rediss://default:SUPER_SECRET_PW@redis.internal:6380/0",
            gemini_api_key="test-key-present",
            rate_limit_redis_timeout_seconds=1.0,
        )
        app = create_app(settings=settings)
        assert from_url_calls == 1

        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/ready")

        assert resp.status_code == 200
        assert resp.json() == {
            "status": "ready",
            "service": "briefready-backend",
            "checks": {
                "redis": "ok",
                "proof_signing": "ok",
                "gemini": "ok",
            },
        }
        assert from_url_calls == 1
        assert fake_client.ping_calls == 1
        assert fake_client.eval_calls == []
        assert fake_client.buckets == {}
        assert "SUPER_SECRET_PW" not in resp.text
        assert "redis.internal" not in resp.text

    def test_ready_returns_503_on_redis_timeout_without_leaking_details(self) -> None:
        fake_client = _FakeAtomicRedis()
        fake_client.ping_delay_seconds = 0.5
        limiter = RedisRateLimiter(fake_client)
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
            rate_limit_redis_timeout_seconds=0.1,
        )
        app = create_app(settings=settings, extractor=_StubExtractor(), rate_limiter=limiter)

        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/ready")

        assert resp.status_code == 503
        assert resp.json() == {
            "status": "not_ready",
            "service": "briefready-backend",
            "checks": {
                "redis": "unavailable",
                "proof_signing": "ok",
                "gemini": "ok",
            },
        }
        assert fake_client.ping_calls == 1
        assert fake_client.eval_calls == []

    def test_ready_returns_503_on_redis_connection_failure_and_redacts_secrets(self) -> None:
        fake_client = _FakeAtomicRedis()
        secret_url = "rediss://default:ULTRA_SECRET_REDIS_PW@internal-redis.prod:6380/0"
        fake_client.ping_fail_with = ConnectionError(f"Connection refused for {secret_url}")
        limiter = RedisRateLimiter(fake_client)
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
            rate_limit_redis_timeout_seconds=1.0,
        )
        app = create_app(settings=settings, extractor=_StubExtractor(), rate_limiter=limiter)

        with TestClient(app, raise_server_exceptions=False) as client:
            # /health stays lightweight liveness 200 without pinging Redis.
            health = client.get("/health")
            api_health = client.get("/api/health")
            assert health.status_code == 200
            assert api_health.status_code == 200
            assert fake_client.ping_calls == 0

            # /ready checks Redis PING and fails closed with safe 503.
            resp = client.get("/ready")

        assert resp.status_code == 503
        assert resp.json() == {
            "status": "not_ready",
            "service": "briefready-backend",
            "checks": {
                "redis": "unavailable",
                "proof_signing": "ok",
                "gemini": "ok",
            },
        }
        assert "ULTRA_SECRET_REDIS_PW" not in resp.text
        assert "internal-redis.prod" not in resp.text
        assert "Connection refused" not in resp.text
        assert fake_client.ping_calls == 1
        assert fake_client.eval_calls == []

    def test_ready_returns_503_when_redis_ping_returns_false(self) -> None:
        fake_client = _FakeAtomicRedis()
        fake_client.ping_result = False
        limiter = RedisRateLimiter(fake_client)
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
        )
        app = create_app(settings=settings, extractor=_StubExtractor(), rate_limiter=limiter)

        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/ready")

        assert resp.status_code == 503
        assert resp.json()["checks"]["redis"] == "unavailable"

    def test_ready_reports_missing_gemini_key_in_production(self) -> None:
        fake_client = _FakeAtomicRedis()
        limiter = RedisRateLimiter(fake_client)
        settings = Settings(
            _env_file=None,
            app_env="production",
            proof_signing_secret=_SIGNING_SECRET,
            gemini_api_key=None,
        )
        app = create_app(settings=settings, rate_limiter=limiter)

        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/ready")

        assert resp.status_code == 503
        assert resp.json() == {
            "status": "not_ready",
            "service": "briefready-backend",
            "checks": {
                "redis": "ok",
                "proof_signing": "ok",
                "gemini": "not_configured",
            },
        }

    def test_ready_skips_redis_in_development_with_noop_limiter(self) -> None:
        settings = Settings(_env_file=None, app_env="development", redis_url=None)
        app = create_app(settings=settings, extractor=_StubExtractor())

        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/ready")

        assert resp.status_code == 200
        assert resp.json()["status"] == "ready"
        assert resp.json()["checks"]["redis"] == "skipped"

