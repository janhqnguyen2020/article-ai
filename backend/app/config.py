"""App settings, loaded from environment variables and backend/.env."""
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ai_provider: Literal["openai", "mock"] = "mock"

    # SecretStr hides the key in logs, reprs, and error messages.
    openai_api_key: SecretStr | None = None
    openai_model: str = "gpt-5-mini"
    openai_timeout_seconds: float = 60

    max_ai_input_chars: int = 60_000

    extra_cors_origins: str = ""

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.extra_cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Settings are read once per process. Tests override this via FastAPI dependencies."""
    return Settings()
