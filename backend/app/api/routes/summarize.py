"""POST /api/summarize: turn extracted article text into a structured summary."""
import logging

from fastapi import APIRouter, Depends

from app.config import Settings, get_settings
from app.schemas.article import SummarizeRequest, SummaryResponse
from app.services.ai.ai_factory import get_ai_provider
from app.services.ai.base import AIProvider, AIProviderError, clean_summary
from app.services.article_service import normalize_text, prepare_article
from app.services.reading_time import count_words, estimate_reading_time

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["summarize"])

ERROR_RESPONSES = {
    422: {"description": "Invalid request, or the AI declined/couldn't process the content"},
    429: {"description": "AI provider rate limit or quota reached"},
    502: {"description": "AI provider returned an error or invalid output"},
    503: {"description": "AI provider unavailable or misconfigured"},
    504: {"description": "AI provider timed out"},
}


@router.post("/summarize", response_model=SummaryResponse, responses=ERROR_RESPONSES)
async def summarize(
    request: SummarizeRequest,
    settings: Settings = Depends(get_settings),
    provider: AIProvider = Depends(get_ai_provider),
) -> SummaryResponse:
    # Word count and reading time come from the full article, not the AI or the client.
    word_count = count_words(normalize_text(request.content))
    if word_count == 0:
        raise AIProviderError("The article has no readable text.", 422)

    article = prepare_article(
        title=request.title,
        url=str(request.url),
        content=request.content,
        max_chars=settings.max_ai_input_chars,
    )

    logger.info(
        "Summarizing %s (%d words, %d chars sent, truncated=%s) with %s/%s",
        article.url, word_count, len(article.text), article.truncated, provider.name, provider.model,
    )
    summary = clean_summary(await provider.summarize(article))

    return SummaryResponse(
        **summary.model_dump(),
        word_count=word_count,
        reading_time_minutes=estimate_reading_time(word_count),
        truncated=article.truncated,
        provider=provider.name,
        model=provider.model,
    )
