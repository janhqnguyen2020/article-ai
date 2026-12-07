"""Prepares extracted article text before it's sent to the AI."""
import re
from dataclasses import dataclass

# Control characters other than tab and newline (they waste tokens and can hide text).
_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_HORIZONTAL_SPACE = re.compile(r"[ \t  -​　]+")
_EXTRA_BLANK_LINES = re.compile(r"\n\s*\n(\s*\n)+")


@dataclass(frozen=True)
class PreparedArticle:
    title: str
    url: str
    text: str
    truncated: bool


def normalize_text(text: str) -> str:
    """Remove control characters and collapse repeated whitespace, keeping paragraph breaks."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = _CONTROL_CHARS.sub("", text)
    text = _HORIZONTAL_SPACE.sub(" ", text)
    text = "\n".join(line.strip() for line in text.split("\n"))
    text = _EXTRA_BLANK_LINES.sub("\n\n", text)
    return text.strip()


def truncate_text(text: str, max_chars: int) -> tuple[str, bool]:
    """
    Shorten text to at most max_chars. Prefers to cut at a paragraph break,
    then a sentence end, then a space, as long as that keeps at least 80% of the limit.
    Returns (text, was_truncated).
    """
    if max_chars <= 0:
        raise ValueError("max_chars must be positive")
    if len(text) <= max_chars:
        return text, False

    cut = text[:max_chars]
    min_keep = int(max_chars * 0.8)
    for boundary in ("\n\n", ". ", "\n", " "):
        idx = cut.rfind(boundary)
        if idx >= min_keep:
            # Keep the period when cutting at a sentence end.
            end = idx + 1 if boundary == ". " else idx
            return cut[:end].rstrip(), True
    return cut.rstrip(), True


def prepare_article(title: str, url: str, content: str, max_chars: int) -> PreparedArticle:
    text, truncated = truncate_text(normalize_text(content), max_chars)
    return PreparedArticle(title=normalize_text(title), url=url, text=text, truncated=truncated)
