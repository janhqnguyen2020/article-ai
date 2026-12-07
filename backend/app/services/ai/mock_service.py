"""
A free, offline provider for development and tests. No API key, no network.

It builds a predictable "summary" straight from the article text so the full
request -> response path can be exercised without spending money.
"""
import re

from app.schemas.article import AISummary, VocabularyTerm
from app.services.ai.base import AIProvider
from app.services.article_service import PreparedArticle

_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")
_LONG_WORD = re.compile(r"\b[A-Za-z][A-Za-z-]{8,}\b")


def _first_sentence(text: str) -> str:
    return _SENTENCE_END.split(text.strip(), maxsplit=1)[0].strip()


class MockProvider(AIProvider):
    name = "mock"
    model = "mock"

    async def summarize(self, article: PreparedArticle) -> AISummary:
        paragraphs = [p for p in article.text.split("\n\n") if p.strip()] or [article.text]
        sentences = [s for s in _SENTENCE_END.split(article.text) if s.strip()]

        main_idea = "[Mock] " + " ".join(sentences[:2]).strip()
        key_points = [_first_sentence(p) for p in paragraphs[:5]]

        vocabulary: list[VocabularyTerm] = []
        seen: set[str] = set()
        for word in _LONG_WORD.findall(article.text):
            if word.lower() in seen:
                continue
            seen.add(word.lower())
            vocabulary.append(
                VocabularyTerm(
                    term=word,
                    definition=f"[Mock] A placeholder definition for “{word}”.",
                    example=None,
                )
            )
            if len(vocabulary) == 3:
                break

        return AISummary(main_idea=main_idea, key_points=key_points, vocabulary=vocabulary)
