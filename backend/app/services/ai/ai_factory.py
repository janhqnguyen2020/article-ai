"""Chooses the AI provider from settings. The rest of the app only sees `AIProvider`."""
from fastapi import Depends

from app.config import Settings, get_settings
from app.services.ai.base import AIProvider, AIProviderError
from app.services.ai.mock_service import MockProvider
from app.services.ai.openai_service import OpenAIProvider

# One provider (and one HTTP connection pool) per configuration, reused across requests.
_providers: dict[tuple, AIProvider] = {}


def create_provider(settings: Settings) -> AIProvider:
    if settings.ai_provider == "mock":
        return MockProvider()
    if settings.ai_provider == "openai":
        api_key = settings.openai_api_key.get_secret_value() if settings.openai_api_key else ""
        return OpenAIProvider(
            api_key=api_key,
            model=settings.openai_model,
            timeout_seconds=settings.openai_timeout_seconds,
        )
    raise AIProviderError(f"Unknown AI provider: {settings.ai_provider}", 500)


def get_ai_provider(settings: Settings = Depends(get_settings)) -> AIProvider:
    """FastAPI dependency. Tests override this to inject fakes."""
    key = (
        settings.ai_provider,
        settings.openai_model,
        settings.openai_timeout_seconds,
        settings.openai_api_key.get_secret_value() if settings.openai_api_key else "",
    )
    if key not in _providers:
        _providers[key] = create_provider(settings)
    return _providers[key]
