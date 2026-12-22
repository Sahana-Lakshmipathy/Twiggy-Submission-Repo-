import pytest

from app.catalogue.models import Dish
from app.errors import AppError
from app.guardrails.service import ensure_safe, second_yes_reasons, violations
from app.profile.models import Profile


def dish(veg_type="veg", jain=False, allergens=()):
    return Dish(id="D1", name="Test dish", veg_type=veg_type, jain_friendly=jain, allergens=list(allergens))


@pytest.mark.parametrize(
    "diet, veg_type, jain, allowed",
    [
        ("veg", "veg", False, True),
        ("veg", "egg", False, False),
        ("veg", "nonveg", False, False),
        ("jain", "veg", True, True),
        ("jain", "veg", False, False),
        ("eggetarian", "egg", False, True),
        ("eggetarian", "nonveg", False, False),
        ("nonveg", "nonveg", False, True),
    ],
)
def test_diet_rules(diet, veg_type, jain, allowed):
    assert (violations(dish(veg_type, jain), Profile(diet=diet, allergens=[])) == []) is allowed


def test_every_reason_is_reported():
    profile = Profile(diet="veg", allergens=["egg", "soy"])
    assert violations(dish("egg", allergens=["egg", "soy", "dairy"]), profile) == [
        "contains egg",
        "contains soy",
        "not veg",
    ]
    with pytest.raises(AppError, match="contains egg"):
        ensure_safe(dish("egg", allergens=["egg"]), profile)


@pytest.mark.parametrize(
    "total, budget, count", [(2000, None, 0), (2001, None, 1), (500, 500, 0), (501, 500, 1), (2500, 500, 2)]
)
def test_second_yes_thresholds(total, budget, count):
    assert len(second_yes_reasons(total, budget)) == count
