"""
FastAPI application entry point.

Run locally (from backend/):
    .venv/Scripts/python -m uvicorn app.main:app --reload
"""
import logging

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import summarize
from app.config import Settings, get_settings
from app.services.ai.base import AIProviderError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

# Chrome extension IDs are 32 characters from a-p.
CHROME_EXTENSION_ORIGIN = r"^chrome-extension://[a-p]{32}$"


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="AI Article Summarizer API",
        version="0.2.0",
        description="Summarizes article text for the AI Article Summarizer Chrome extension.",
    )

    # Only Chrome extensions (and explicitly configured origins) may call this API from a browser.
    # Regular websites can't, so they can't spend your OpenAI credits.
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=CHROME_EXTENSION_ORIGIN,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(AIProviderError)
    async def handle_ai_error(_: Request, exc: AIProviderError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    @app.get("/api/health", tags=["health"])
    async def health(settings: Settings = Depends(get_settings)) -> dict:
        return {
            "status": "ok",
            "provider": settings.ai_provider,
            "model": settings.openai_model if settings.ai_provider == "openai" else "mock",
            "openai_key_configured": bool(settings.openai_api_key and settings.openai_api_key.get_secret_value()),
        }

    app.include_router(summarize.router)
    return app


app = create_app()
