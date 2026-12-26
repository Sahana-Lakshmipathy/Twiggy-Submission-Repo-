"""Decides in code, not in the model, whether the user has agreed to something that can't be undone."""

import re
from dataclasses import dataclass

from app.genie.schemas import ChatMessage

_YES = re.compile(r"yes|yeah|yep|yup|yea|ya|sure|ok|okay|confirm|confirmed|proceed|ahead|haan|haanji")
_ORDER_IT = re.compile(r"(do|place|order) (it|the order|my order)\b")
_FILLER = re.compile(
    r"please|go|do|it|that|this|orders?|place|the|my|now|thanks|thank|you|genie|great|perfect|both|all|for|me|and|just"
    r"|i|lets|let's|ji|kar|karo"
)
_CANCEL = re.compile(r"\bcancel\b")
_DONT = re.compile(r"\b(not|never|don't|dont)\b")


@dataclass(frozen=True)
class Consent:
    confirmation_id: str | None = None  # of the preview the user has just said yes to
    may_cancel: bool = False
    drops_preview: bool = False  # "cancel" right after a preview means that, not an order placed earlier


def consent_in(conversation: list[ChatMessage]) -> Consent:
    """Only the user's last message counts, and a yes only as an answer to the message right before it."""
    answer = _plain(conversation[-1].content)
    before = conversation[-2] if len(conversation) > 1 else None
    if before is None or before.role != "assistant":
        return Consent(may_cancel=_asks_to_cancel(answer))
    if before.confirmation_id:
        return Consent(before.confirmation_id if is_yes(answer) else None, drops_preview=_asks_to_cancel(answer))
    return Consent(may_cancel=_asks_to_cancel(answer) or (is_yes(answer) and _asks_to_cancel(_plain(before.content))))


def is_yes(answer: str) -> bool:
    """A yes and nothing else. "Yes, but make it two" and "ok?" are not."""
    answer = _plain(answer)
    words = re.findall(r"[\w']+", answer)
    agrees = _ORDER_IT.match(answer) or any(_YES.fullmatch(word) for word in words)
    return "?" not in answer and bool(agrees) and all(_YES.fullmatch(w) or _FILLER.fullmatch(w) for w in words)


def _asks_to_cancel(message: str) -> bool:
    return bool(_CANCEL.search(message)) and not _DONT.search(message)


def _plain(message: str) -> str:
    return message.lower().replace("’", "'").strip()
