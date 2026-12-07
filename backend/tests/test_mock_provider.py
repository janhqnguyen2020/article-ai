import asyncio

import pytest

from app.schemas.article import AISummary, VocabularyTerm
from app.services.ai.base import MAX_KEY_POINTS, MAX_VOCABULARY, AIProviderError, clean_summary
from app.services.ai.mock_service import MockProvider
from app.services.article_service import prepare_article
from tests.conftest import SAMPLE_ARTICLE


def summarize(text: str) -> AISummary:
    article = prepare_article("Title", "https://example.com", text, 60_000)
    return asyncio.run(MockProvider().summarize(article))


class TestMockProvider:
    def test_identifies_itself(self):
        provider = MockProvider()
        assert provider.name == "mock" and provider.model == "mock"

    def test_returns_valid_summary_from_article(self):
        summary = summarize(SAMPLE_ARTICLE)
        assert summary.main_idea.startswith("[Mock] Machine learning lets computers")
        assert summary.key_points == [
            "Machine learning lets computers find patterns in data.",
            "Training requires large datasets.",
            "Human oversight remains important because models can make confident mistakes.",
        ]
        assert 1 <= len(summary.vocabulary) <= 3
        assert all(v.definition.startswith("[Mock]") for v in summary.vocabulary)

    def test_is_deterministic(self):
        assert summarize(SAMPLE_ARTICLE) == summarize(SAMPLE_ARTICLE)

    def test_handles_single_short_sentence(self):
        summary = summarize("Hi.")
        assert summary.main_idea == "[Mock] Hi."
        assert summary.vocabulary == []

    def test_survives_clean_summary(self):
        cleaned = clean_summary(summarize(SAMPLE_ARTICLE))
        assert cleaned.key_points and cleaned.main_idea


class TestCleanSummary:
    def test_trims_and_drops_empty_entries(self):
        raw = AISummary(
            main_idea="  Main.  ",
            key_points=["  one ", "", "   ", "two"],
            vocabulary=[
                VocabularyTerm(term=" API ", definition=" A way programs talk. ", example="  "),
                VocabularyTerm(term="", definition="no term", example=None),
                VocabularyTerm(term="Empty def", definition=" ", example=None),
            ],
        )
        cleaned = clean_summary(raw)
        assert cleaned.main_idea == "Main."
        assert cleaned.key_points == ["one", "two"]
        assert cleaned.vocabulary == [VocabularyTerm(term="API", definition="A way programs talk.", example=None)]

    def test_removes_duplicate_terms_case_insensitively(self):
        raw = AISummary(
            main_idea="m",
            key_points=[],
            vocabulary=[
                VocabularyTerm(term="Model", definition="first", example=None),
                VocabularyTerm(term="model", definition="second", example=None),
            ],
        )
        assert [v.definition for v in clean_summary(raw).vocabulary] == ["first"]

    def test_caps_list_lengths(self):
        raw = AISummary(
            main_idea="m",
            key_points=[f"point {i}" for i in range(20)],
            vocabulary=[VocabularyTerm(term=f"t{i}", definition="d", example=None) for i in range(20)],
        )
        cleaned = clean_summary(raw)
        assert len(cleaned.key_points) == MAX_KEY_POINTS
        assert len(cleaned.vocabulary) == MAX_VOCABULARY

    def test_rejects_empty_main_idea(self):
        with pytest.raises(AIProviderError) as exc:
            clean_summary(AISummary(main_idea="   ", key_points=["x"], vocabulary=[]))
        assert exc.value.status_code == 502
