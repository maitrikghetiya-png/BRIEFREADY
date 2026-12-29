"""Shared pytest fixtures for BriefReady backend tests."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture
def test_settings() -> Settings:
    """Isolated settings for test runs (no reliance on local .env)."""
    return Settings(
        app_env="test",
        cors_origins="http://localhost:3000,http://127.0.0.1:3000",
        gemini_api_key=None,
    )


@pytest.fixture
def client(test_settings: Settings) -> TestClient:
    """HTTPX-backed FastAPI TestClient."""
    application = create_app(settings=test_settings)
    with TestClient(application, raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture
def sample_original_message() -> str:
    return (
        "Hey! We need a modern website for our fitness studio, PulseLab, "
        "built pretty quickly — ideally before next month's launch event.\n\n"
        "We definitely want a homepage, a class schedule page, and a way for members "
        "to book classes online and pay with Stripe. Mobile responsiveness is super important.\n\n"
        "Not sure yet about hosting or ongoing maintenance, and let's keep the budget reasonable."
    )


@pytest.fixture
def sample_reply_message() -> str:
    return (
        "Thanks for the questions!\n"
        "1. Launch event is on May 15, so we need the live site by May 10.\n"
        "2. Budget is capped at $3,500 total.\n"
        "3. We actually already use Mindbody — can we embed Mindbody instead of building custom Stripe checkout?\n"
        "4. We will provide all copy and photos by April 25."
    )
