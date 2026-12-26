import pytest
from pydantic import ValidationError

from app.delivery.service import CITY_CENTRES
from app.profile.schemas import ProfileIn


def profile(**changes):
    return ProfileIn(**{"diet": "veg", "city": "Pune"} | changes)


def test_allergen_names_are_normalised():
    assert profile(allergens=["Peanuts", "tree nuts", "milk"]).allergens == ["dairy", "peanut", "tree_nut"]
    assert profile(allergens=["nuts"]).allergens == ["peanut", "tree_nut"]


@pytest.mark.parametrize(
    "changes",
    [
        {"allergens": ["sesame"]},
        {"allergens": "peanut"},
        {"allergens": [1]},
        {"diet": "keto"},
        {"city": "Paris"},
        {"city": 5},
        {"budget": 0},
        {"lat": 18.5},
        {"lat": 91, "lng": 0},
        {"address": ""},
    ],
)
def test_bad_profiles_are_refused(changes):
    with pytest.raises(ValidationError):
        profile(**changes)


def test_location_defaults_to_the_city_centre():
    p = profile(city="bangalore")
    assert (p.city, p.address) == ("Bengaluru", "Bengaluru city centre")
    assert (p.lat, p.lng) == CITY_CENTRES["Bengaluru"]
    pinned = profile(lat=18.5, lng=73.8)
    assert (pinned.lat, pinned.address) == (18.5, "Pinned spot in Pune")
