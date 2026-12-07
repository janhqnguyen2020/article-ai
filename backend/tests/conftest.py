"""Shared fixtures. Tests never read backend/.env and never call OpenAI."""
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app
from app.services.ai.ai_factory import get_ai_provider
from app.services.ai.mock_service import MockProvider

EXTENSION_ORIGIN = "chrome-extension://" + "a" * 32

SAMPLE_ARTICLE = (
    "Machine learning lets computers find patterns in data. "
    "Instead of following hand-written rules, a model learns from examples.\n\n"
    "Training requires large datasets. Engineers label examples so the algorithm can improve.\n\n"
    "Human oversight remains important because models can make confident mistakes."
)


def make_settings(**overrides) -> Settings:
    values = {"ai_provider": "mock", "openai_api_key": "", "max_ai_input_chars": 60_000}
    values.update(overrides)
    return Settings(_env_file=None, **values)


@pytest.fixture
def settings() -> Settings:
    return make_settings()


@pytest.fixture
def client(settings):
    """TestClient wired to the mock provider and isolated settings."""
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_ai_provider] = lambda: MockProvider()
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def payload() -> dict:
    return {
        "url": "https://example.com/intro-to-ml",
        "title": "Intro to Machine Learning",
        "content": SAMPLE_ARTICLE,
        "word_count": 50,
    }
