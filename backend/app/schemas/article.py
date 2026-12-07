"""Request/response shapes for the API, and the exact structure the AI must return."""
from pydantic import BaseModel, ConfigDict, Field, HttpUrl

# The extension caps extracted text at 200k characters; allow some headroom.
MAX_ARTICLE_CHARS = 250_000
MAX_TITLE_CHARS = 500


class SummarizeRequest(BaseModel):
    """What the extension sends. Webpage content is untrusted, so everything is validated."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    url: HttpUrl
    title: str = Field(min_length=1, max_length=MAX_TITLE_CHARS)
    content: str = Field(min_length=1, max_length=MAX_ARTICLE_CHARS)
    # Accepted for compatibility, but the server recounts words itself.
    word_count: int = Field(ge=0, le=1_000_000)


class VocabularyTerm(BaseModel):
    term: str = Field(description="The technical or unfamiliar term, as written in the article.")
    definition: str = Field(description="A simple, beginner-friendly definition in one or two sentences.")
    example: str | None = Field(description="A short everyday example, or null if an example would not help.")


class AISummary(BaseModel):
    """
    The JSON structure the AI must produce (enforced with OpenAI Structured Outputs).

    Strict mode requires every field to be required with no defaults, so length
    rules live in the prompt and are enforced after the response arrives.
    """

    main_idea: str = Field(description="The central message of the article in 2-3 simple sentences.")
    key_points: list[str] = Field(description="3-7 of the most important points, one short sentence each.")
    vocabulary: list[VocabularyTerm] = Field(
        description="Up to 8 important technical or unfamiliar terms that appear in the article."
    )


class SummaryResponse(AISummary):
    """What the API returns to the extension."""

    word_count: int = Field(description="Words in the submitted article, counted by the server.")
    reading_time_minutes: int = Field(description="Calculated locally at 220 words per minute.")
    truncated: bool = Field(description="True if the article was too long and only its beginning was summarized.")
    provider: str = Field(description='Which AI provider produced the summary, e.g. "openai" or "mock".')
    model: str
