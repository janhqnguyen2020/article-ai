import pytest

from app.services.reading_time import WORDS_PER_MINUTE, count_words, estimate_reading_time


def test_words_per_minute_is_220():
    assert WORDS_PER_MINUTE == 220


@pytest.mark.parametrize(
    "text, expected",
    [
        ("", 0),
        ("   \n\t ", 0),
        ("one", 1),
        ("two words", 2),
        ("  spaced   out\nacross\tlines  ", 4),
    ],
)
def test_count_words(text, expected):
    assert count_words(text) == expected


@pytest.mark.parametrize(
    "words, minutes",
    [
        (0, 0),  # empty article
        (1, 1),  # anything non-empty is at least 1 minute
        (220, 1),
        (221, 2),  # rounds up
        (440, 2),
        (1650, 8),  # example from the project guide: 1650 / 220 = 7.5 -> 8
        (-5, 0),
    ],
)
def test_estimate_reading_time(words, minutes):
    assert estimate_reading_time(words) == minutes
