"""Catches prices the model made up, and things it says it did but did not."""

import re

MAX_PLATES = 100

_AMOUNT = re.compile(r"₹\s*(\d[\d,]*)")
_NUMBER = re.compile(r"\d[\d,]*")
_CHANGED = r"(added|removed|swapped|replaced)"
_SAYS_CHANGED = re.compile(
    rf"\b(i('ve| have)?|have been|has been|is|are)( just| now)? {_CHANGED}\b|\b{_CHANGED}\b[^.?!]*\bcart\b",
    re.IGNORECASE,
)
_SAYS_NOT = re.compile(rf"(\b(not|nothing|never)|n't)\b[^.?!]*\b{_CHANGED}\b", re.IGNORECASE)
_SAYS_ORDERED = re.compile(
    r"\border (is|has been|was)( now| just)? (placed|confirmed|on its way)\b|\border (placed|confirmed)\b"
    r"|\bi('ve| have)?( just)? (placed|ordered)\b",
    re.IGNORECASE,
)
_ASKS_TO_PLACE = re.compile(r"\bplace (the|your|this|that|an) order\b[^.?!]*\?", re.IGNORECASE)
_NOT_YET = re.compile(r"\b(not|nothing|never|once|until|before|after|when|if|no)\b|n't", re.IGNORECASE)


def says_changed(reply: str) -> bool:
    text = reply.replace("’", "'")
    return bool(_SAYS_CHANGED.search(text)) and not _SAYS_NOT.search(text)


def says_ordered(reply: str) -> bool:
    sentences = re.split(r"[.?!\n]+", reply.replace("’", "'"))
    return any(_SAYS_ORDERED.search(sentence) and not _NOT_YET.search(sentence) for sentence in sentences)


def asks_to_place(reply: str) -> bool:
    return bool(_ASKS_TO_PLACE.search(reply))


def invented_amounts(reply: str, evidence: str, prices: list[int]) -> list[int]:
    """Amounts in the reply that are neither in the evidence nor a sum worked out from the dishes found.

    `evidence` is what the user said and what the tools returned. `prices` are the dishes', so "two for ₹456" is fine.
    """
    known = {_value(number) for number in _NUMBER.findall(evidence)}
    amounts = [_value(amount) for amount in _AMOUNT.findall(reply)]
    said_prices = [amount for amount in amounts if amount in prices]
    return [
        amount
        for amount in amounts
        if amount not in known and amount != sum(said_prices) and not _is_several_of(amount, prices)
    ]


def _is_several_of(amount: int, prices: list[int]) -> bool:
    return any(price and amount % price == 0 and amount // price <= MAX_PLATES for price in prices)


def _value(number: str) -> int:
    return int(number.replace(",", ""))
