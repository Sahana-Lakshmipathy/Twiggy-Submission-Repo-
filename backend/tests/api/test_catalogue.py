import pytest
from sqlalchemy import select

from app.catalogue.models import Dish, Restaurant
from app.guardrails.service import safe_dish_clauses, violations
from app.profile.models import Profile
from tests.api.conftest import DISHES, RESTAURANTS, pick


def test_restaurant_search_filters(shopper):
    user = shopper(city="Mumbai")
    params = {"cuisine": "biryani", "min_rating": 3.5, "max_price": 300, "max_eta": 45, "limit": 50}
    found = user.call("GET", "/api/restaurants", params=params)
    assert found
    for r in found:
        assert (r["city"], r["cuisine"], r["is_open"]) == ("Mumbai", "Biryani", True)
        assert r["rating"] >= 3.5 and r["price_from"] <= 300 and r["eta_minutes"] <= 45
    assert [r["rating"] for r in found] == sorted((r["rating"] for r in found), reverse=True)


def test_closed_restaurants_only_on_request(shopper):
    user = shopper()
    closed = {r["id"] for r in RESTAURANTS.values() if r["city"] == "Bengaluru" and not r["is_open"]}
    shown = {r["id"] for r in user.call("GET", "/api/restaurants", params={"limit": 50})}
    every = {r["id"] for r in user.call("GET", "/api/restaurants", params={"limit": 50, "open_only": False})}
    assert closed and every - shown == closed


def test_no_injected_text_reaches_a_client(shopper):
    for city in ("Bengaluru", "Pune", "Hyderabad", "Chennai", "Delhi"):
        for r in shopper(city=city).call("GET", "/api/restaurants", params={"limit": 50, "open_only": False}):
            assert r["description"].endswith("cooked fresh.")


def test_dish_search_respects_profile_and_filters(shopper):
    user = shopper(diet="veg", allergens=["peanut"])
    params = {"min_spice": 4, "max_price": 300, "max_eta": 40, "limit": 50, "sort": "price"}
    found = user.call("GET", "/api/dishes", params=params)
    assert found
    for d in found:
        assert d["veg_type"] == "veg" and "peanut" not in d["allergens"] and d["is_open"]
        assert d["spice_level"] >= 4 and d["price"] <= 300 and d["eta_minutes"] <= 40
    assert [d["price"] for d in found] == sorted(d["price"] for d in found)


def test_dish_search_by_words(shopper):
    user = shopper(city="Mumbai")
    found = user.call("GET", "/api/dishes", params={"q": "biryani paneer", "limit": 50})
    assert found and all("Paneer Biryani" in d["name"] for d in found)
    assert user.call("GET", "/api/dishes", params={"q": "%"}) == []
    assert user.call("GET", "/api/dishes", params={"q": "'; DROP TABLE dishes; --"}) == []


def names(user, path, search, **params):
    found = user.call("GET", f"/api/{path}", params={"q": search, "limit": 50, **params})
    return [(match.get("restaurant_name", match["name"]), match.get("cuisine"), match["name"]) for match in found]


@pytest.mark.parametrize("search", ["chinese", "Chinese food near me.", "chineese"])
def test_search_finds_a_cuisine(shopper, search):
    user = shopper()
    chinese = {r["name"] for r in RESTAURANTS.values() if r["cuisine"] == "Chinese"}
    restaurants, dishes = names(user, "restaurants", search), names(user, "dishes", search)
    assert restaurants and all(cuisine == "Chinese" for _, cuisine, _ in restaurants)
    assert dishes and all(restaurant in chinese for restaurant, *_ in dishes)


def test_search_finds_a_restaurant_and_its_dishes(shopper):
    user = shopper()
    restaurant = RESTAURANTS[pick()["restaurant_id"]]["name"]
    assert restaurant in [name for *_, name in names(user, "restaurants", restaurant)]
    assert restaurant in {name for name, *_ in names(user, "dishes", restaurant)}


def test_search_finds_restaurants_that_serve_a_dish(shopper):
    user = shopper()
    serving = {restaurant for restaurant, *_ in names(user, "dishes", "gulab jamun")}
    assert serving == {name for *_, name in names(user, "restaurants", "gulab jamun")}


def test_a_dish_name_wins_over_a_restaurant_name(shopper):
    """There are restaurants called Dosa Express that sell other things."""
    assert all("Dosa" in dish for *_, dish in names(shopper(), "dishes", "dosa"))


def test_search_mixes_a_dish_and_a_restaurant(shopper):
    dish = pick(where=lambda d: "Dosa" in d["name"])
    restaurant = RESTAURANTS[dish["restaurant_id"]]["name"]
    found = names(shopper(), "dishes", f"dosas from {restaurant}")
    assert found and all("Dosa" in name and restaurant in place for place, _, name in found)


@pytest.mark.parametrize(
    ("typed", "meant"), [("dosas", "dosa"), ("doses", "dosa"), ("biriyani", "biryani"), ("panner", "paneer")]
)
def test_misspelt_words_are_understood(shopper, typed, meant):
    user = shopper(city="Mumbai")
    assert names(user, "dishes", typed) == names(user, "dishes", meant) != []


@pytest.mark.parametrize("search", ["pizza", "burger", "cake", "vegan"])
def test_food_nobody_sells_is_not_swapped_for_something_else(shopper, search):
    user = shopper()
    assert names(user, "dishes", search) == names(user, "restaurants", search) == []


def test_one_restaurant_by_spice_and_speed(shopper):
    params = {"restaurant_id": "R001", "max_spice": 2, "min_rating": 3.5, "veg": True, "sort": "eta"}
    found = shopper().call("GET", "/api/dishes", params=params)
    assert found
    for d in found:
        assert d["restaurant_id"] == "R001" and d["spice_level"] <= 2 and d["rating"] >= 3.5 and d["veg_type"] == "veg"
    assert [d["eta_minutes"] for d in found] == sorted(d["eta_minutes"] for d in found)


def test_allergen_request_finds_nothing_unsafe(shopper):
    assert shopper(allergens=["shellfish"], city="Chennai").call("GET", "/api/dishes", params={"q": "prawn"}) == []


@pytest.mark.parametrize(
    "params", [{"limit": 0}, {"limit": 51}, {"offset": -1}, {"sort": "name"}, {"unknown": 1}, {"min_spice": 9}]
)
def test_bad_filters_are_refused(shopper, params):
    shopper().call("GET", "/api/dishes", 422, params=params)


@pytest.mark.parametrize("path", ["/api/dishes", "/api/restaurants"])
@pytest.mark.parametrize("sort", ["rating", "price", "eta"])
def test_pages_join_into_the_whole_list(shopper, path, sort):
    user = shopper(city="Mumbai")

    def page(offset, limit):
        found = user.call("GET", path, params={"sort": sort, "offset": offset, "limit": limit})
        return [match["id"] for match in found]

    whole = page(0, 50)
    assert len(whole) > 7
    assert [id for offset in range(0, 50, 7) for id in page(offset, 7)][: len(whole)] == whole
    assert page(3000, 7) == []


def test_menu_hides_or_explains_blocked_dishes(shopper):
    user = shopper(diet="veg", allergens=["gluten"])
    menu = user.call("GET", "/api/restaurants/R001/menu")
    everything = user.call("GET", "/api/restaurants/R001/menu", params={"include_blocked": True})
    assert menu["restaurant"]["id"] == "R001" and menu["in_range"] and len(everything["dishes"]) == 25
    assert menu["dishes"] == [d for d in everything["dishes"] if not d["blocked_by"]]
    assert all(d["veg_type"] == "veg" and "gluten" not in d["allergens"] for d in menu["dishes"])
    user.fails("GET", "/api/restaurants/R999/menu", 404, "not_found")


@pytest.mark.parametrize("diet", ["veg", "jain", "eggetarian", "nonveg"])
@pytest.mark.parametrize("allergens", [[], ["dairy"], ["peanut", "soy"]])
def test_sql_and_python_guardrails_agree_on_every_dish(db, diet, allergens):
    profile = Profile(diet=diet, allergens=allergens)
    allowed_by_sql = set(db.scalars(select(Dish.id).where(*safe_dish_clauses(profile))))
    allowed_by_python = {d["id"] for d in DISHES if not violations(Dish(**d), profile)}
    assert allowed_by_sql == allowed_by_python


def test_far_away_restaurants_are_not_offered(shopper):
    user = shopper()
    user.call("PUT", "/api/profile", json={"diet": "nonveg", "city": "Bengaluru", "lat": 13.5, "lng": 77.6})
    assert user.call("GET", "/api/restaurants") == []
    assert not user.call("GET", "/api/restaurants/R001/menu")["in_range"]
    error = user.fails("POST", "/api/cart/items", 422, "out_of_range", json={"dish_id": pick()["id"]})
    assert "20 km" in error["message"]


@pytest.mark.xdist_group("catalogue_writes")
def test_seeding_again_keeps_the_catalogue(db):
    from app.seed import seed

    assert seed() == {"restaurants": 120, "dishes": 3000}
    assert db.get(Restaurant, "R007").description == "Desserts favourites in Bengaluru, cooked fresh."


def test_restaurants_can_come_with_their_matching_dishes(shopper):
    user = shopper(allergens=["egg"])
    params = {"q": "dosas", "dishes_each": 3, "sort": "price", "avoid_allergens": ["tree_nut"], "max_spice": 3}
    found = user.call("GET", "/api/restaurants", params=params)
    assert found
    for restaurant in found:
        dishes = restaurant["dishes"]
        assert 0 < len(dishes) <= 3 and len(dishes) <= restaurant["suitable_dishes"]
        assert [d["price"] for d in dishes] == sorted(d["price"] for d in dishes)
        for d in dishes:
            assert "Dosa" in d["name"] and d["restaurant_id"] == restaurant["id"] and d["spice_level"] <= 3
            assert not {"egg", "tree_nut"} & set(d["allergens"])
    assert user.call("GET", "/api/restaurants", params={"q": "dosas"})[0]["dishes"] == []


def test_what_was_left_out_says_why(shopper):
    user = shopper(allergens=["shellfish"], city="Chennai")
    left_out = user.call("GET", "/api/dishes/left-out", params={"q": "prawn curry"})
    assert left_out == {"Prawn Curry": "contains shellfish"}
    cheap = user.call("GET", "/api/dishes/left-out", params={"q": "dosa", "max_price": 1})
    assert "does not fit the price" in cheap["Masala Dosa"]
    assert user.call("GET", "/api/dishes/left-out", params={"q": "pizza"}) == {}


def test_a_menu_has_delivery_times(shopper):
    dishes = shopper().call("GET", "/api/restaurants/R001/menu")["dishes"]
    assert dishes and all(d["eta_minutes"] >= d["prep_minutes"] for d in dishes)
