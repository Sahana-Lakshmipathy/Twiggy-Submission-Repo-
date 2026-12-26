import pytest

from app.genie.consent import consent_in, is_yes
from app.genie.schemas import ChatMessage


@pytest.mark.parametrize(
    "answer",
    [
        "yes",
        "Yes!",
        "YES please",
        "yeah go ahead",
        "ok",
        "Sure, place the order",
        "do it",
        "haan ji",
        "yes, order it now",
    ],
)
def test_a_clear_yes(answer):
    assert is_yes(answer)


@pytest.mark.parametrize(
    "answer",
    [
        "no",
        "ok?",
        "yes?",
        "yes but make it two",
        "yes, and add a naan",
        "yes no wait",
        "not yet",
        "what does yes do",
        "please",
        "it",
        "order a dosa",
        "I said yes yesterday",
        "",
    ],
)
def test_anything_more_or_less_is_not_a_yes(answer):
    assert not is_yes(answer)


@pytest.mark.parametrize(
    ("answer", "offer", "suggested", "allowed"),
    [
        ("Order it", "I can’t suggest Prawn Curry. Want Dabeli?", ["D1"], False),
        ("please order that", "No restaurant in Pune sells it. Dabeli is close.", ["D1"], False),
        ("Order it", "Dal Makhani or Kadai Paneer?", ["D1", "D2"], False),
        ("Order it", "What would you like?", [], False),
        ("Order it", "Dal Makhani is mild.", ["D1"], True),
        ("Order the Dabeli", "I can’t suggest Prawn Curry. Want Dabeli?", ["D1"], True),
        ("Yes, order it", "I can’t suggest Prawn Curry. Want Dabeli?", ["D1"], True),
        ("Yes", "I can’t suggest Prawn Curry. Want Dabeli?", ["D1"], True),
    ],
)
def test_order_it_adds_only_a_dish_it_can_only_mean(answer, offer, suggested, allowed):
    said = [("I want prawn curry", []), (offer, suggested), (answer, [])]
    roles = ("user", "assistant", "user")
    chat = [ChatMessage(role=r, content=c, dish_ids=ids) for r, (c, ids) in zip(roles, said, strict=True)]
    assert consent_in(chat).may_add == allowed


def talk(*messages: tuple[str, str | None]) -> list[ChatMessage]:
    return [
        ChatMessage(role=("user", "assistant")[i % 2], content=content, confirmation_id=id_)
        for i, (content, id_) in enumerate(messages)
    ]


def test_a_yes_unlocks_only_the_preview_right_before_it():
    preview, chat = ("Shall I place the order?", "abc"), ("Anything else?", None)
    ask, yes = ("Order it", None), ("yes", None)
    assert consent_in(talk(ask, preview, yes)).confirmation_id == "abc"
    assert consent_in(talk(ask, preview, ("What is in it?", None), chat, yes)).confirmation_id is None
    assert consent_in(talk(ask, preview, ("Make it two", None))).confirmation_id is None
    assert consent_in(talk(("yes", "abc"))).confirmation_id is None


@pytest.mark.parametrize(
    ("messages", "allowed"),
    [
        ([("Please cancel my order", None)], True),
        ([("Don’t cancel it", None)], False),
        ([("Where is it?", None), ("Do you want me to cancel it?", None), ("yes", None)], True),
        ([("Where is it?", None), ("It is on its way.", None), ("yes", None)], False),
        ([("Order it", None), ("Shall I place the order?", "abc"), ("cancel", None)], False),
    ],
)
def test_cancelling_has_to_be_asked_for(messages, allowed):
    assert consent_in(talk(*messages)).may_cancel == allowed
