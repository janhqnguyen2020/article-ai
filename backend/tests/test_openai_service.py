"""OpenAIProvider tests using a fake client. No network calls, no API key needed."""
import asyncio
from types import SimpleNamespace

import httpx
import openai
import pytest
from pydantic import ValidationError

from app.prompts.summary_prompt import SYSTEM_PROMPT
from app.schemas.article import AISummary
from app.services.ai.base import AIProviderError
from app.services.ai.openai_service import OpenAIProvider
from app.services.article_service import prepare_article

SECRET = "sk-test-SECRET-should-never-appear"
ARTICLE = prepare_article("Title", "https://example.com/a", "Some article text.", 60_000)
GOOD = AISummary(main_idea="Main idea.", key_points=["Point."], vocabulary=[])
REQUEST = httpx.Request("POST", "https://api.openai.com/v1/responses")


def response(parsed=GOOD, status="completed", incomplete_reason=None, refusal=None):
    content = [SimpleNamespace(type="refusal", refusal=refusal)] if refusal else [SimpleNamespace(type="output_text")]
    return SimpleNamespace(
        status=status,
        incomplete_details=SimpleNamespace(reason=incomplete_reason) if incomplete_reason else None,
        output=[SimpleNamespace(type="reasoning"), SimpleNamespace(type="message", content=content)],
        output_parsed=parsed,
    )


class FakeClient:
    def __init__(self, result=None, error=None):
        self.result, self.error, self.calls = result, error, []
        self.responses = SimpleNamespace(parse=self._parse)

    async def _parse(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return self.result


def run(client: FakeClient) -> AISummary:
    provider = OpenAIProvider(api_key=SECRET, model="test-model", client=client)
    return asyncio.run(provider.summarize(ARTICLE))


def status_error(cls, code: int, message="boom"):
    return cls(message, response=httpx.Response(code, request=REQUEST), body=None)


def test_success_sends_structured_request():
    client = FakeClient(result=response())
    assert run(client) == GOOD

    call = client.calls[0]
    assert call["model"] == "test-model"
    assert call["text_format"] is AISummary
    assert call["instructions"] == SYSTEM_PROMPT
    assert "<article>\nSome article text.\n</article>" in call["input"]
    assert call["store"] is False


def test_missing_key_is_a_clear_503():
    with pytest.raises(AIProviderError) as exc:
        OpenAIProvider(api_key="", model="m")
    assert exc.value.status_code == 503
    assert "OPENAI_API_KEY" in exc.value.message


@pytest.mark.parametrize(
    "result, status",
    [
        (response(refusal="I can't help with that."), 422),
        (response(status="incomplete", incomplete_reason="max_output_tokens"), 502),
        (response(status="incomplete", incomplete_reason="content_filter"), 422),
        (response(parsed=None), 502),
    ],
    ids=["refusal", "cut-off", "content-filter", "empty"],
)
def test_invalid_responses(result, status):
    with pytest.raises(AIProviderError) as exc:
        run(FakeClient(result=result))
    assert exc.value.status_code == status


def validation_error() -> ValidationError:
    try:
        AISummary.model_validate({"main_idea": 1})
    except ValidationError as e:
        return e
    raise AssertionError("expected ValidationError")


@pytest.mark.parametrize(
    "error, status",
    [
        (openai.APITimeoutError(request=REQUEST), 504),
        (openai.APIConnectionError(request=REQUEST), 503),
        (status_error(openai.AuthenticationError, 401, f"Incorrect API key provided: {SECRET}"), 503),
        (status_error(openai.PermissionDeniedError, 403), 503),
        (status_error(openai.NotFoundError, 404), 503),
        (status_error(openai.RateLimitError, 429), 429),
        (status_error(openai.BadRequestError, 400), 502),
        (status_error(openai.InternalServerError, 500), 502),
        (validation_error(), 502),
    ],
    ids=["timeout", "connection", "auth", "permission", "not-found", "rate-limit", "bad-request", "server", "bad-json"],
)
def test_api_errors_are_mapped_and_never_leak_the_key(error, status):
    with pytest.raises(AIProviderError) as exc:
        run(FakeClient(error=error))
    assert exc.value.status_code == status
    assert SECRET not in exc.value.message
    assert "boom" not in exc.value.message  # raw provider messages aren't shown to users
