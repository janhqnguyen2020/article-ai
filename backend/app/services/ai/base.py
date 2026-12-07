"""The contract every AI provider implements, so providers can be swapped without touching routes."""
from abc import ABC, abstractmethod

from app.schemas.article import AISummary, VocabularyTerm
from app.services.article_service import PreparedArticle

MAX_KEY_POINTS = 7
MAX_VOCABULARY = 8


class AIProviderError(Exception):
    """
    A failure talking to the AI provider.

    `message` is safe to show to users: it never contains API keys or raw provider responses.
    `status_code` is the HTTP status the API should return.
    """

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class AIProvider(ABC):
    name: str
    model: str

    @abstractmethod
    async def summarize(self, article: PreparedArticle) -> AISummary:
        """Return a structured summary of the article, or raise AIProviderError."""


def clean_summary(summary: AISummary) -> AISummary:
    """
    Tidy and validate AI output: trim whitespace, drop empty entries, cap list lengths,
    and remove duplicate vocabulary terms. Raises AIProviderError if nothing usable remains.
    """
    main_idea = summary.main_idea.strip()
    if not main_idea:
        raise AIProviderError("The AI returned an empty summary. Please try again.")

    key_points = [p.strip() for p in summary.key_points if p and p.strip()][:MAX_KEY_POINTS]

    vocabulary: list[VocabularyTerm] = []
    seen: set[str] = set()
    for item in summary.vocabulary:
        term, definition = item.term.strip(), item.definition.strip()
        if not term or not definition or term.lower() in seen:
            continue
        seen.add(term.lower())
        example = item.example.strip() if item.example and item.example.strip() else None
        vocabulary.append(VocabularyTerm(term=term, definition=definition, example=example))
        if len(vocabulary) == MAX_VOCABULARY:
            break

    return AISummary(main_idea=main_idea, key_points=key_points, vocabulary=vocabulary)
