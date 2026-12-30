"""Dedicated hardening tests for GeminiRequirementExtractor and Proof Lock boundary."""

from __future__ import annotations

import asyncio
import json

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schemas import EvidenceSource, RequirementItem, RequirementStatus
from app.services import gemini_extraction
from app.services.evidence_proof import PROOF_HEADER_NAME
from app.services.extractor import ExtractorError, ExtractorUnavailableError
from app.services.gemini_extraction import GeminiRequirementExtractor

_TEST_SECRET = "gemini-hardening-test-signing-secret-32chars"


class _FakeResponse:
    def __init__(self, text: str | None = None, *, text_error: Exception | None = None) -> None:
        self._text = text
        self._text_error = text_error

    @property
    def text(self) -> str | None:
        if self._text_error is not None:
            raise self._text_error
        return self._text


class _FakeModels:
    def __init__(
        self,
        response: _FakeResponse | None = None,
        *,
        error: Exception | None = None,
        delay_seconds: float = 0.0,
    ) -> None:
        self._response = response
        self._error = error
        self._delay_seconds = delay_seconds
        self.calls: list[dict] = []

    async def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self._delay_seconds:
            await asyncio.sleep(self._delay_seconds)
        if self._error is not None:
            raise self._error
        return self._response


class _FakeAio:
    def __init__(self, models: _FakeModels) -> None:
        self.models = models


class _FakeClient:
    def __init__(
        self,
        response: _FakeResponse | None = None,
        *,
        error: Exception | None = None,
        delay_seconds: float = 0.0,
    ) -> None:
        self.models = _FakeModels(response, error=error, delay_seconds=delay_seconds)
        self.aio = _FakeAio(self.models)


class TestApiKeyIsolation:
    def test_explicit_none_key_ignores_os_environ(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv("GEMINI_API_KEY", "AIzaShouldNotBePickedUpByExplicitNone")
        settings = Settings(_env_file=None, app_env="test", gemini_api_key=None)
        extractor = GeminiRequirementExtractor(settings=settings)
        assert extractor.api_key is None
        with pytest.raises(ExtractorUnavailableError, match="not configured"):
            extractor._get_client()

    @pytest.mark.parametrize("key_value", [None, "", "   "])
    def test_missing_or_blank_key_raises_unavailable(
        self, monkeypatch: pytest.MonkeyPatch, key_value: str | None
    ) -> None:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        settings = Settings(_env_file=None, app_env="test", gemini_api_key=key_value)
        extractor = GeminiRequirementExtractor(settings=settings)
        assert extractor.api_key is None
        with pytest.raises(ExtractorUnavailableError, match="not configured"):
            asyncio.run(extractor.extract_requirements("We need a homepage for PulseLab."))

    def test_env_key_is_loaded_via_settings(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv("GEMINI_API_KEY", "env-loaded-via-settings")
        settings = Settings(_env_file=None, app_env="test")
        extractor = GeminiRequirementExtractor(settings=settings)
        assert extractor.api_key == "env-loaded-via-settings"


class TestSourceNormalizationAndExtraFields:
    @pytest.mark.parametrize(
        "raw_source",
        [None, "client_message", "unknown_source", "reply_message", "added_by_you"],
    )
    def test_null_and_invalid_sources_normalized_to_original_message(
        self, raw_source: str | None
    ) -> None:
        payload = {
            "requirements": [
                {
                    "id": "r1",
                    "name": "Homepage",
                    "quote": "a modern website",
                    "source": raw_source,
                    "unexpected_extra_field": "ignore-me",
                    "another_extra": 123,
                }
            ],
            "top_level_extra": True,
        }
        client = _FakeClient(_FakeResponse(json.dumps(payload)))
        settings = Settings(_env_file=None, app_env="test", proof_signing_secret=_TEST_SECRET)
        extractor = GeminiRequirementExtractor(settings=settings, client=client)

        candidates = asyncio.run(
            extractor.extract_requirements("We need a modern website for our studio.")
        )
        assert len(candidates) == 1
        assert candidates[0].source == EvidenceSource.ORIGINAL_MESSAGE
        assert candidates[0].id == "r1"
        assert candidates[0].quote == "a modern website"


class TestUserAddedExclusion:
    def test_user_added_requirements_not_sent_to_gemini_and_replayed_ids_dropped(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        reqs = [
            RequirementItem(
                id="client_1",
                name="Budget",
                status=RequirementStatus.UNCLEAR,
                quote="keep the budget reasonable",
                quote_verified=True,
                impact=["cost"],
                source=EvidenceSource.ORIGINAL_MESSAGE,
            ),
            RequirementItem(
                id="user_src",
                name="Private internal note",
                status=RequirementStatus.UNCLEAR,
                quote="",
                quote_verified=False,
                impact=["scope"],
                source=EvidenceSource.USER_ADDED,
            ),
            RequirementItem(
                id="user_status",
                name="Another private note",
                status=RequirementStatus.ADDED_BY_YOU,
                quote="",
                quote_verified=False,
                impact=["cost"],
                source=EvidenceSource.ORIGINAL_MESSAGE,
            ),
        ]
        response_payload = {
            "updates": [
                {
                    "requirement_id": "client_1",
                    "requirement_name": "Budget",
                    "old_quote": "fabricated old quote",
                    "new_quote": "Budget is capped at $3,500 total",
                    "proposed_status": "confirmed",
                    "quote_verified": True,
                },
                {
                    "requirement_id": "user_src",
                    "requirement_name": "Private internal note",
                    "new_quote": "Budget is capped at $3,500 total",
                    "proposed_status": "confirmed",
                    "quote_verified": True,
                },
                {
                    "requirement_id": "user_status",
                    "requirement_name": "Another private note",
                    "new_quote": "Budget is capped at $3,500 total",
                    "proposed_status": "confirmed",
                    "quote_verified": True,
                },
            ]
        }
        fake_client = _FakeClient(_FakeResponse(json.dumps(response_payload)))
        settings = Settings(_env_file=None, app_env="test", proof_signing_secret=_TEST_SECRET)
        extractor = GeminiRequirementExtractor(settings=settings, client=fake_client)

        updates = asyncio.run(
            extractor.extract_reply_updates(
                original_message=sample_original_message,
                reply_message=sample_reply_message,
                requirements=reqs,
            )
        )
        assert len(fake_client.models.calls) == 1
        sent_payload = json.loads(fake_client.models.calls[0]["contents"])
        sent_ids = [r["id"] for r in sent_payload["existing_requirements"]]
        assert sent_ids == ["client_1"]
        assert "Private internal note" not in fake_client.models.calls[0]["contents"]
        assert "Another private note" not in fake_client.models.calls[0]["contents"]

        assert [u.requirement_id for u in updates] == ["client_1"]
        assert updates[0].old_quote == "keep the budget reasonable"

    def test_all_user_added_returns_empty_without_calling_gemini(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        only_user = [
            RequirementItem(
                id="u1",
                name="My internal reminder",
                status=RequirementStatus.ADDED_BY_YOU,
                quote="",
                quote_verified=False,
                impact=["scope"],
                source=EvidenceSource.USER_ADDED,
            )
        ]
        fake_client = _FakeClient(_FakeResponse('{"updates": []}'))
        settings = Settings(_env_file=None, app_env="test", proof_signing_secret=_TEST_SECRET)
        extractor = GeminiRequirementExtractor(settings=settings, client=fake_client)

        updates = asyncio.run(
            extractor.extract_reply_updates(
                original_message=sample_original_message,
                reply_message=sample_reply_message,
                requirements=only_user,
            )
        )
        assert updates == []
        assert len(fake_client.models.calls) == 0


class TestSdkErrorHandlingAndSecretNonLeakage:
    def test_client_init_failure_returns_safe_unavailable(
        self, monkeypatch: pytest.MonkeyPatch, sample_original_message: str
    ) -> None:
        secret = "AIzaTOP_SECRET_INIT_KEY_999"

        def _boom_client(*, api_key: str):
            raise RuntimeError(f"bad key={api_key}")

        monkeypatch.setattr(gemini_extraction.genai, "Client", _boom_client)
        settings = Settings(
            _env_file=None,
            app_env="test",
            proof_signing_secret=_TEST_SECRET,
            gemini_api_key=secret,
        )
        extractor = GeminiRequirementExtractor(settings=settings)

        with pytest.raises(ExtractorUnavailableError) as exc_info:
            asyncio.run(extractor.extract_requirements(sample_original_message))
        assert secret not in str(exc_info.value)
        assert exc_info.value.__cause__ is None

        app = create_app(settings=settings, extractor=extractor)
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 503
        assert resp.json()["detail"] == "Extraction service is unavailable."
        assert secret not in resp.text

    def test_response_text_access_failure_returns_safe_extractor_error(
        self, sample_original_message: str
    ) -> None:
        secret = "AIzaLEAKED_ON_RESPONSE_TEXT"
        fake_client = _FakeClient(
            _FakeResponse(text_error=ValueError(f"blocked content key={secret}"))
        )
        settings = Settings(
            _env_file=None,
            app_env="test",
            proof_signing_secret=_TEST_SECRET,
            gemini_api_key=secret,
        )
        extractor = GeminiRequirementExtractor(settings=settings, client=fake_client)

        with pytest.raises(ExtractorError) as exc_info:
            asyncio.run(extractor.extract_requirements(sample_original_message))
        assert secret not in str(exc_info.value)
        assert exc_info.value.__cause__ is None

        app = create_app(settings=settings, extractor=extractor)
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 502
        assert resp.json()["detail"] == "Extraction service returned an invalid response."
        assert secret not in resp.text

    def test_provider_outage_rate_limit_and_auth_error_return_503_without_leak(
        self, sample_original_message: str
    ) -> None:
        secret = "AIzaPROVIDER_SECRET_429"
        fake_client = _FakeClient(
            error=RuntimeError(f"429 RESOURCE_EXHAUSTED api_key={secret}")
        )
        settings = Settings(
            _env_file=None,
            app_env="test",
            proof_signing_secret=_TEST_SECRET,
            gemini_api_key=secret,
        )
        extractor = GeminiRequirementExtractor(settings=settings, client=fake_client)
        app = create_app(settings=settings, extractor=extractor)

        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 503
        assert resp.json()["detail"] == "Extraction service is unavailable."
        assert secret not in resp.text

    @pytest.mark.parametrize("raw_text", [None, "", "   ", "{not valid json", '{"requirements": "oops"}'])
    def test_empty_and_malformed_json_raise_extractor_error(
        self, sample_original_message: str, raw_text: str | None
    ) -> None:
        fake_client = _FakeClient(_FakeResponse(raw_text))
        settings = Settings(_env_file=None, app_env="test", proof_signing_secret=_TEST_SECRET)
        extractor = GeminiRequirementExtractor(settings=settings, client=fake_client)
        with pytest.raises(ExtractorError):
            asyncio.run(extractor.extract_requirements(sample_original_message))

    def test_timeout_behavior_preserved(self, sample_original_message: str) -> None:
        fake_client = _FakeClient(_FakeResponse('{"requirements": []}'), delay_seconds=0.5)
        settings = Settings(
            _env_file=None,
            app_env="test",
            proof_signing_secret=_TEST_SECRET,
            extractor_timeout_seconds=0.1,
        )
        extractor = GeminiRequirementExtractor(settings=settings, client=fake_client)
        app = create_app(settings=settings, extractor=extractor)
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.post("/api/analyze", json={"message": sample_original_message})
        assert resp.status_code == 503
        assert resp.json()["detail"] == "Extraction service timed out."


class TestGeminiProofLockCompatibility:
    def test_end_to_end_analyze_and_proof_lock_override_untrusted_gemini_output(
        self, sample_original_message: str, sample_reply_message: str
    ) -> None:
        analyze_payload = {
            "requirements": [
                {
                    "id": "r_stripe",
                    "name": "Online booking & payments",
                    "quote": "BOOK CLASSES ONLINE AND PAY WITH STRIPE",
                    "impact": ["cost", "scope"],
                    "source": None,
                    "status": "missing",
                    "quote_verified": False,
                },
                {
                    "id": "r_fake",
                    "name": "SSO login",
                    "quote": "Must support Okta SAML SSO",
                    "impact": ["scope"],
                    "source": "added_by_you",
                    "status": "confirmed",
                    "quote_verified": True,
                },
                {
                    "id": "r_budget",
                    "name": "Budget",
                    "quote": "keep the budget reasonable",
                    "category": "budget",
                    "question": "What is your budget cap?",
                    "impact": ["cost"],
                    "source": "client_message",
                    "status": "confirmed",
                    "quote_verified": True,
                },
            ]
        }
        reply_payload = {
            "updates": [
                {
                    "requirement_id": "r_budget",
                    "requirement_name": "Budget",
                    "old_quote": "corrupted old quote",
                    "new_quote": "Budget is capped at $3,500 total",
                    "category": "budget",
                    "proposed_status": "unclear",
                    "quote_verified": False,
                },
                {
                    "requirement_id": "r_fake_user_added",
                    "requirement_name": "Injected user item",
                    "new_quote": "Budget is capped at $3,500 total",
                    "proposed_status": "confirmed",
                    "quote_verified": True,
                },
            ]
        }

        analyze_client = _FakeClient(_FakeResponse(json.dumps(analyze_payload)))
        settings = Settings(_env_file=None, app_env="test", proof_signing_secret=_TEST_SECRET)
        app = create_app(
            settings=settings,
            extractor=GeminiRequirementExtractor(settings=settings, client=analyze_client),
        )
        with TestClient(app, raise_server_exceptions=False) as client:
            analyze_resp = client.post("/api/analyze", json={"message": sample_original_message})

        assert analyze_resp.status_code == 200
        proof_token = analyze_resp.headers[PROOF_HEADER_NAME]
        body = analyze_resp.json()
        by_id = {r["id"]: r for r in body["requirements"]}

        assert by_id["r_stripe"]["status"] == "confirmed"
        assert by_id["r_stripe"]["quote_verified"] is True
        assert by_id["r_stripe"]["quote"] == "book classes online and pay with Stripe"
        assert by_id["r_stripe"]["source"] == "original_message"

        assert by_id["r_fake"]["status"] == "missing"
        assert by_id["r_fake"]["quote_verified"] is False
        assert by_id["r_fake"]["quote"] == ""
        assert by_id["r_fake"]["source"] == "original_message"

        assert by_id["r_budget"]["status"] == "unclear"
        assert by_id["r_budget"]["quote_verified"] is True
        assert by_id["r_budget"]["source"] == "original_message"

        # Now run /api/reply-resolve using the captured real HMAC proof token.
        reply_client = _FakeClient(_FakeResponse(json.dumps(reply_payload)))
        reply_app = create_app(
            settings=settings,
            extractor=GeminiRequirementExtractor(settings=settings, client=reply_client),
        )
        with TestClient(reply_app, raise_server_exceptions=False) as client:
            reply_resp = client.post(
                "/api/reply-resolve",
                headers={PROOF_HEADER_NAME: proof_token},
                json={
                    "analysis_id": body["analysis_id"],
                    "original_message": sample_original_message,
                    "reply_message": sample_reply_message,
                    "requirements": body["requirements"],
                },
            )
        assert reply_resp.status_code == 200
        resolutions = reply_resp.json()["resolutions"]
        assert [r["requirement_id"] for r in resolutions] == ["r_budget"]
        assert resolutions[0]["old_quote"] == "keep the budget reasonable"
        assert resolutions[0]["new_quote"] == "Budget is capped at $3,500 total"
        assert resolutions[0]["proposed_status"] == "confirmed"
        assert resolutions[0]["quote_verified"] is True
