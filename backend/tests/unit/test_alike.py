import json

import pytest

from app.catalogue.alike import KINDS, dishes_like
from app.catalogue.service import base_name
from app.config import DATA_DIR

SOLD = {base_name(dish["name"]) for dish in json.loads((DATA_DIR / "dishes.json").read_text(encoding="utf-8"))}


def test_every_dish_has_a_kind_and_every_kind_has_real_dishes():
    assert set().union(*(dishes for _, dishes in KINDS)) == SOLD


@pytest.mark.parametrize(
    "food", ["chapathi", "Chapatis", "chappathi", "naan", "butter roti", "parotta", "Aloo Paratha"]
)
def test_breads_are_like_other_breads(food):
    alike = dishes_like(food)
    assert "Masala Dosa" in alike and "Chole Bhature" in alike
    assert not {"Mutton Biryani", "Kung Pao Chicken", food} & set(alike)


@pytest.mark.parametrize(
    ("food", "like"),
    [
        ("butter chicken", "Rogan Josh"),
        ("mutton biriyani", "Hyderabadi Chicken Biryani"),
        ("Pani Puri", "Bhel Puri"),
        ("ramen", "Veg Hakka Noodles"),
        ("chocolate cake", "Chocolate Brownie"),
    ],
)
def test_a_food_is_like_others_of_its_kind(food, like):
    assert like in dishes_like(food)


@pytest.mark.parametrize("food", ["sushi", "something nice", ""])
def test_an_unknown_food_is_like_nothing(food):
    assert dishes_like(food) == []
