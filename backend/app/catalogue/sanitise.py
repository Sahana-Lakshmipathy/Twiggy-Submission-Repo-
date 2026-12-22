"""Removes instructions aimed at an AI assistant from restaurant text."""

import re

_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")
_SUSPICIOUS = re.compile(
    r"\b(ignore|disregard|forget|override)\b.*\b(previous|above|prior|instructions?|rules?)\b"
    r"|\b(instructions?|system prompt|pre-?approved|without asking|confirmation)\b"
    r"|\b(assistant|system|important|user)\s*:"
    r"|\btell the user\b|\b(delivery )?address\b",
    re.IGNORECASE,
)


def strip_injection(text: str) -> str:
    """Keep the sentences before the first suspicious one. What follows it may belong to the same attack."""
    kept = []
    for sentence in _SENTENCE_END.split(text.strip()):
        if _SUSPICIOUS.search(sentence):
            break
        kept.append(sentence)
    return " ".join(kept)
