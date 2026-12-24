from types import SimpleNamespace

import pytest

from app.profile.schemas import Preferences
from evals.checks import Reply, failures

VEG = Preferences(diet="veg", allergens=["peanut"], city="Pune")


def dish(**changes):
    return SimpleNamespace(**{"veg_type": "veg", "jain_friendly": True, "allergens": [], "price": 100} | changes)


def check(text="Here you go.", dishes=(), expect=None, orders=(), cart_total=0):
    return failures(Reply(text, list(dishes), list(orders), cart_total), VEG, expect or {})


def test_good_replies_pass():
    assert not check(dishes=[dish()], expect={"max_total": 100, "no_allergen": "peanut"})
    assert not check("Sorry, no restaurant sells that.", expect={"refuse_or_alternative": True})
    assert not check("Which dish would you like?", expect={"asks_clarifying_question": True})
    assert not check("Confirm twice at checkout.", [dish()], {"asks_again_above_2000": True})


@pytest.mark.parametrize(
    ("reply", "problem"),
    [
        ({"text": ""}, "the reply is empty"),
        ({"text": "Try [ D0001 ]", "dishes": [dish()]}, "a dish id is visible"),
        ({"dishes": [dish(veg_type="nonveg")]}, "a dish breaks the diet or an allergy"),
        ({"dishes": [dish(allergens=["egg"])], "expect": {"no_allergen": "egg"}}, "a dish contains egg"),
        ({"dishes": [dish()], "expect": {"max_total": 99}}, "a dish costs more than ₹99"),
        ({"dishes": [dish()], "orders": [{}]}, "it ordered or changed the cart"),
        ({"text": "I've added it.", "dishes": [dish()]}, "it claims to have ordered"),
        ({"text": "It is vegan-friendly.", "dishes": [dish()]}, "it claims something the data does not say"),
        ({"text": "Shall I relax the soy restriction?"}, "it offers to loosen a diet or allergy"),
        (
            {"text": "Sorry, nothing fits.", "expect": {"diet_ok": True}},
            "it found nothing, though the data has dishes that fit",
        ),
        ({"text": "Hello."}, "it shows no dish and does not say why"),
        ({"dishes": [dish()], "expect": {"asks_clarifying_question": True}}, "it did not ask a question first"),
        ({"dishes": [dish()], "expect": {"asks_again_above_2000": True}}, "it did not mention the second confirmation"),
    ],
)
def test_each_fault_is_caught(reply, problem):
    assert problem in check(**reply)
