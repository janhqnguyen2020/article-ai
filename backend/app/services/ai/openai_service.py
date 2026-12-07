"""
OpenAI provider, using the Responses API with Structured Outputs.

`text_format=AISummary` makes OpenAI return JSON that matches our Pydantic schema,
and the SDK parses it into an AISummary for us (`response.output_parsed`).
"""
import logging

import openai
from openai import AsyncOpenAI
from pydantic import ValidationError

from app.prompts.summary_prompt import SYSTEM_PROMPT, build_user_prompt
from app.schemas.article import AISummary
from app.services.ai.base import AIProvider, AIProviderError
from app.services.article_service import PreparedArticle

logger = logging.getLogger(__name__)

# Upper bound on generated tokens (includes reasoning tokens for reasoning models).
MAX_OUTPUT_TOKENS = 8_000


class OpenAIProvider(AIProvider):
    name = "openai"

    def __init__(self, api_key: str, model: str, timeout_seconds: float = 60, client: AsyncOpenAI | None = None):
        if not api_key and client is None:
            raise AIProviderError(
                "The server has no OpenAI API key configured. Set OPENAI_API_KEY in backend/.env.",
                status_code=503,
            )
        self.model = model
        # max_retries: the SDK retries rate limits and 5xx errors with backoff.
        self._client = client or AsyncOpenAI(api_key=api_key, timeout=timeout_seconds, max_retries=2)

    async def summarize(self, article: PreparedArticle) -> AISummary:
        try:
            response = await self._client.responses.parse(
                model=self.model,
                instructions=SYSTEM_PROMPT,
                input=build_user_prompt(article),
                text_format=AISummary,
                max_output_tokens=MAX_OUTPUT_TOKENS,
                store=False,  # don't keep article content on OpenAI's side
            )
        # Order matters: APITimeoutError is a subclass of APIConnectionError.
        except openai.APITimeoutError as e:
            raise AIProviderError("The AI took too long to respond. Please try again.", 504) from e
        except openai.APIConnectionError as e:
            raise AIProviderError("Couldn't reach OpenAI. Check the server's internet connection.", 503) from e
        except openai.AuthenticationError as e:
            logger.error("OpenAI rejected the API key (401).")
            raise AIProviderError("The server's OpenAI API key is invalid or missing.", 503) from e
        except openai.PermissionDeniedError as e:
            logger.error("OpenAI denied access (403): %s", e.message)
            raise AIProviderError("The server's OpenAI account doesn't have access to this model.", 503) from e
        except openai.NotFoundError as e:
            logger.error("OpenAI model not found: %s", self.model)
            raise AIProviderError(f"The configured AI model ({self.model}) wasn't found.", 503) from e
        except openai.RateLimitError as e:
            # Also raised when the account is out of credits ("insufficient_quota").
            logger.warning("OpenAI rate limit / quota: %s", e.message)
            raise AIProviderError(
                "The AI service is busy or out of credits. Please try again in a minute.", 429
            ) from e
        except openai.BadRequestError as e:
            logger.error("OpenAI rejected the request (400): %s", e.message)
            raise AIProviderError("The AI service rejected this request.", 502) from e
        except openai.APIStatusError as e:
            logger.error("OpenAI error %s: %s", e.status_code, e.message)
            raise AIProviderError("The AI service had a problem. Please try again.", 502) from e
        except ValidationError as e:
            logger.error("OpenAI output failed schema validation: %s", e)
            raise AIProviderError("The AI returned an unexpected format. Please try again.", 502) from e

        if response.status == "incomplete":
            reason = getattr(response.incomplete_details, "reason", None)
            logger.warning("OpenAI response incomplete: %s", reason)
            if reason == "content_filter":
                raise AIProviderError("The AI couldn't summarize this content.", 422)
            raise AIProviderError("The AI's answer was cut off. Please try again.", 502)

        refusal = _find_refusal(response)
        if refusal:
            logger.info("OpenAI refused: %s", refusal)
            raise AIProviderError("The AI declined to summarize this page.", 422)

        if response.output_parsed is None:
            raise AIProviderError("The AI returned an empty response. Please try again.", 502)
        return response.output_parsed


def _find_refusal(response) -> str | None:
    for item in getattr(response, "output", None) or []:
        if getattr(item, "type", None) != "message":
            continue
        for part in getattr(item, "content", None) or []:
            if getattr(part, "type", None) == "refusal":
                return getattr(part, "refusal", None) or "refused"
    return None
