"""Catches prices the model made up, and dishes it says it added but did not."""

import re

MAX_PLATES = 100

_AMOUNT = re.compile(r"₹\s*(\d[\d,]*)")
_NUMBER = re.compile(r"\d[\d,]*")
_SAYS_ADDED = re.compile(
    r"\b(i('ve| have)?|have been|has been|is|are)( just| now)? added\b|\badded\b[^.?!]*\bcart\b", re.IGNORECASE
)
_SAYS_NOT = re.compile(r"(\b(not|nothing|never)|n't)\b[^.?!]*\badded\b", re.IGNORECASE)


def says_added(reply: str) -> bool:
    text = reply.replace("’", "'")
    return bool(_SAYS_ADDED.search(text)) and not _SAYS_NOT.search(text)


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
