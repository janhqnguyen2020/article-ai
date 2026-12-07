"""Word count and reading time. Calculated locally, never by the AI."""
import math

WORDS_PER_MINUTE = 220


def count_words(text: str) -> int:
    """Number of whitespace-separated words."""
    return len(text.split())


def estimate_reading_time(word_count: int) -> int:
    """Minutes to read, rounded up. At least 1 minute for any non-empty text; 0 for empty."""
    if word_count <= 0:
        return 0
    return max(1, math.ceil(word_count / WORDS_PER_MINUTE))
