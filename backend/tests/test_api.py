import pytest

from app.config import get_settings
from app.main import app
from app.schemas.article import AISummary
from app.services.ai import ai_factory
from app.services.ai.ai_factory import get_ai_provider
from app.services.ai.base import AIProvider, AIProviderError
from tests.conftest import EXTENSION_ORIGIN, make_settings


class RecordingProvider(AIProvider):
    """Fake provider that records what it was sent."""

    name = "fake"
    model = "fake-model"

    def __init__(self, result: AISummary | None = None, error: AIProviderError | None = None):
        self.result = result or AISummary(main_idea="Main.", key_points=["One."], vocabulary=[])
        self.error = error
        self.received = None

    async def summarize(self, article):
        self.received = article
        if self.error:
            raise self.error
        return self.result


def use_provider(provider: AIProvider):
    app.dependency_overrides[get_ai_provider] = lambda: provider


class TestHealth:
    def test_reports_provider_without_leaking_key(self, client, settings):
        res = client.get("/api/health")
        assert res.status_code == 200
        assert res.json() == {"status": "ok", "provider": "mock", "model": "mock", "openai_key_configured": False}


class TestSummarizeSuccess:
    def test_returns_structured_summary(self, client, payload):
        res = client.post("/api/summarize", json=payload)
        assert res.status_code == 200, res.text
        body = res.json()
        assert set(body) == {
            "main_idea", "key_points", "vocabulary", "word_count",
            "reading_time_minutes", "truncated", "provider", "model",
        }
        assert body["main_idea"].startswith("[Mock]")
        assert isinstance(body["key_points"], list) and body["key_points"]
        for term in body["vocabulary"]:
            assert set(term) == {"term", "definition", "example"}
        assert body["provider"] == "mock"
        assert body["truncated"] is False

    def test_word_count_and_reading_time_are_computed_by_server(self, client, payload):
        payload["content"] = "word " * 1650
        payload["word_count"] = 3  # client value is ignored
        body = client.post("/api/summarize", json=payload).json()
        assert body["word_count"] == 1650
        assert body["reading_time_minutes"] == 8

    def test_short_article(self, client, payload):
        payload["content"] = "A tiny note."
        body = client.post("/api/summarize", json=payload).json()
        assert body["word_count"] == 3
        assert body["reading_time_minutes"] == 1

    def test_long_article_is_truncated_before_ai(self, client, payload, settings):
        provider = RecordingProvider()
        use_provider(provider)
        app.dependency_overrides[get_settings] = lambda: make_settings(max_ai_input_chars=1_000)
        payload["content"] = ("This is a sentence in a long article. " * 30 + "\n\n") * 50  # ~57k chars

        body = client.post("/api/summarize", json=payload).json()

        assert body["truncated"] is True
        assert len(provider.received.text) <= 1_000
        # Reading time still reflects the whole article, not just what the AI saw.
        assert body["word_count"] == 8 * 30 * 50
        assert body["reading_time_minutes"] == 55

    def test_ai_output_is_cleaned(self, client, payload):
        messy = AISummary(main_idea="  Padded.  ", key_points=["", " a "], vocabulary=[])
        use_provider(RecordingProvider(result=messy))
        body = client.post("/api/summarize", json=payload).json()
        assert body["main_idea"] == "Padded."
        assert body["key_points"] == ["a"]
        assert body["provider"] == "fake" and body["model"] == "fake-model"


class TestSummarizeValidation:
    @pytest.mark.parametrize(
        "change",
        [
            {"url": "not-a-url"},
            {"title": ""},
            {"content": ""},
            {"content": "x" * 250_001},
            {"word_count": -1},
            {"unexpected": "field"},
        ],
    )
    def test_rejects_bad_input(self, client, payload, change):
        res = client.post("/api/summarize", json={**payload, **change})
        assert res.status_code == 422

    def test_rejects_non_json(self, client):
        res = client.post("/api/summarize", content="hello", headers={"Content-Type": "text/plain"})
        assert res.status_code == 422

    def test_whitespace_only_content_rejected(self, client, payload):
        res = client.post("/api/summarize", json={**payload, "content": " \n\t "})
        assert res.status_code == 422

    def test_get_not_allowed(self, client):
        assert client.get("/api/summarize").status_code == 405


class TestSummarizeErrors:
    @pytest.mark.parametrize("status", [422, 429, 502, 503, 504])
    def test_provider_errors_become_clean_json(self, client, payload, status):
        use_provider(RecordingProvider(error=AIProviderError("Friendly message.", status)))
        res = client.post("/api/summarize", json=payload)
        assert res.status_code == status
        assert res.json() == {"detail": "Friendly message."}

    def test_openai_mode_without_key_returns_503(self, client, payload):
        # Use the real factory instead of the mock override.
        app.dependency_overrides.pop(get_ai_provider)
        app.dependency_overrides[get_settings] = lambda: make_settings(ai_provider="openai", openai_api_key="")
        ai_factory._providers.clear()

        res = client.post("/api/summarize", json=payload)

        assert res.status_code == 503
        assert "OPENAI_API_KEY" in res.json()["detail"]

    def test_factory_builds_openai_provider_with_key_and_never_exposes_it(self, client, payload):
        secret = "sk-test-SECRET-should-never-appear"
        s = make_settings(ai_provider="openai", openai_api_key=secret)
        ai_factory._providers.clear()
        provider = ai_factory.get_ai_provider(s)
        assert provider.name == "openai"
        assert ai_factory.get_ai_provider(s) is provider  # reused, not rebuilt per request
        assert secret not in repr(s) and secret not in str(s)
        ai_factory._providers.clear()


class TestCors:
    def test_allows_chrome_extension_origin(self, client):
        res = client.options(
            "/api/summarize",
            headers={"Origin": EXTENSION_ORIGIN, "Access-Control-Request-Method": "POST",
                     "Access-Control-Request-Headers": "content-type"},
        )
        assert res.status_code == 200
        assert res.headers["access-control-allow-origin"] == EXTENSION_ORIGIN

    @pytest.mark.parametrize("origin", ["https://evil.example.com", "chrome-extension://short", "http://localhost:3000"])
    def test_blocks_other_origins(self, client, origin):
        res = client.options(
            "/api/summarize",
            headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
        )
        assert "access-control-allow-origin" not in res.headers
