"""HTTPX / TestClient tests for FastAPI health, CORS, safe errors, and request schemas."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.main import create_app
from app.schemas import AnalyzeRequest, ReplyResolveRequest


class TestHealthEndpoints:
    @pytest.mark.parametrize("path", ["/health", "/api/health"])
    def test_health_endpoints_return_ok(self, client: TestClient, path: str) -> None:
        response = client.get(path)
        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "ok"
        assert payload["service"] == "briefready-backend"
        assert payload["environment"] == "test"
        assert "version" in payload
        assert response.headers.get("X-Request-ID")


class TestCorsConfiguration:
    def test_allowed_frontend_origin_receives_cors_header(self, client: TestClient) -> None:
        response = client.options(
            "/api/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert response.status_code == 200
        assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
        assert response.headers.get("access-control-allow-credentials") == "true"

    def test_untrusted_origin_not_allowed(self, client: TestClient) -> None:
        response = client.get(
            "/api/health",
            headers={"Origin": "https://evil.example.com"},
        )
        assert response.status_code == 200
        assert response.headers.get("access-control-allow-origin") is None

    def test_wildcard_origin_stripped_from_cors_settings(self) -> None:
        settings = Settings(cors_origins="*, http://localhost:3000/, http://localhost:3000")
        assert settings.cors_origin_list == ["http://localhost:3000"]


class TestSafeErrorsAndValidation:
    def test_unknown_route_returns_safe_404_json(self, client: TestClient) -> None:
        response = client.get("/api/does-not-exist")
        assert response.status_code == 404
        assert response.json() == {"detail": "Not Found"}

    def test_validation_error_does_not_echo_sensitive_client_text(self) -> None:
        settings = Settings(app_env="test")
        application = create_app(settings=settings)
        secret_snippet = "CONFIDENTIAL_CLIENT_SECRET_123"

        @application.post("/_test/echo-check")
        async def _check(payload: AnalyzeRequest) -> dict[str, str]:
            return {"ok": "true"}

        with TestClient(application, raise_server_exceptions=False) as test_client:
            # Too short (<10 non-whitespace) or blank with secret padded whitespace.
            response = test_client.post(
                "/_test/echo-check",
                json={"message": f"  {secret_snippet[:5]}  "},
            )
        assert response.status_code == 422
        body = response.json()
        assert isinstance(body["detail"], str)
        assert secret_snippet[:5] not in body["detail"]

    def test_unhandled_error_returns_safe_500(self) -> None:
        settings = Settings(app_env="test")
        application = create_app(settings=settings)

        @application.get("/_test/boom")
        async def _boom() -> None:
            raise RuntimeError("sensitive internal trace")

        with TestClient(application, raise_server_exceptions=False) as test_client:
            response = test_client.get("/_test/boom")
        assert response.status_code == 500
        assert response.json() == {"detail": "Internal server error."}
        assert "sensitive internal trace" not in response.text

    def test_analyze_request_validation_bounds(self) -> None:
        valid = AnalyzeRequest(message="We need a booking page for our studio.")
        assert valid.message.startswith("We need")

        with pytest.raises(ValidationError):
            AnalyzeRequest(message="   short ")

        with pytest.raises(ValidationError):
            AnalyzeRequest(message="a" * 12001)

    def test_reply_resolve_request_rejects_blank_and_extra_fields(self) -> None:
        with pytest.raises(ValidationError):
            ReplyResolveRequest(
                analysis_id="a1",
                original_message="Original text",
                reply_message="   ",
                requirements=[],
            )

        with pytest.raises(ValidationError):
            ReplyResolveRequest(
                analysis_id="a1",
                original_message="Original text",
                reply_message="Reply text",
                requirements=[],
                unexpected_field="nope",
            )
