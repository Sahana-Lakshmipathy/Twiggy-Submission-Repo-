from concurrent.futures import ThreadPoolExecutor

import pytest

from tests.api.conftest import DISHES, pick


def test_cart_edits(shopper):
    user = shopper()
    first = pick()
    second = pick(where=lambda d: d["restaurant_id"] == first["restaurant_id"] and d["id"] != first["id"])
    assert user.call("GET", "/api/cart")["items"] == []
    user.add(first)
    cart = user.add(second, 2)
    assert cart["restaurant_id"] == first["restaurant_id"]
    assert cart["total"] == first["price"] + 2 * second["price"]
    cart = user.call("PATCH", f"/api/cart/items/{first['id']}", json={"quantity": 2})
    assert cart["total"] == 2 * (first["price"] + second["price"])
    cart = user.call("DELETE", f"/api/cart/items/{second['id']}")
    assert [i["dish_id"] for i in cart["items"]] == [first["id"]]
    assert user.call("DELETE", "/api/cart")["total"] == 0
    assert user.call("GET", "/api/cart")["restaurant_id"] is None


def test_adding_twice_sums_and_caps_at_20(shopper):
    user, dish = shopper(), pick()
    user.add(dish, 15)
    assert user.add(dish, 5)["items"][0]["quantity"] == 20
    user.fails("POST", "/api/cart/items", 422, "too_many", json={"dish_id": dish["id"]})


@pytest.mark.parametrize("quantity", [0, -1, 21])
def test_bad_quantities(shopper, quantity):
    shopper().call("POST", "/api/cart/items", 422, json={"dish_id": "D0001", "quantity": quantity})


@pytest.mark.parametrize(
    "profile, dish",
    [
        ({"allergens": ["peanut"]}, pick(where=lambda d: "peanut" in d["allergens"])),
        ({"allergens": ["egg"]}, pick(where=lambda d: "egg" in d["allergens"])),
        ({"diet": "veg"}, pick(where=lambda d: d["veg_type"] == "nonveg")),
        ({"diet": "veg"}, pick(where=lambda d: d["veg_type"] == "egg")),
        ({"diet": "jain"}, pick(where=lambda d: d["veg_type"] == "veg" and not d["jain_friendly"])),
        ({"diet": "eggetarian"}, pick(where=lambda d: d["veg_type"] == "nonveg")),
    ],
)
def test_unsafe_dishes_never_enter_the_cart(shopper, profile, dish):
    user = shopper(**profile)
    user.fails("POST", "/api/cart/items", 422, "dish_blocked", json={"dish_id": dish["id"]})
    assert user.call("GET", "/api/cart")["items"] == []


def test_cart_refusals(shopper):
    user, dish = shopper(), pick()
    closed, elsewhere = pick(is_open=False), pick(where=lambda d: d["restaurant_id"] != dish["restaurant_id"])
    user.add(dish)
    user.fails("POST", "/api/cart/items", 409, "restaurant_closed", json={"dish_id": closed["id"]})
    user.fails("POST", "/api/cart/items", 409, "other_restaurant", json={"dish_id": elsewhere["id"]})
    user.fails("POST", "/api/cart/items", 404, "not_found", json={"dish_id": "D9999"})
    user.fails("PATCH", "/api/cart/items/D9999", 404, "not_found", json={"quantity": 1})
    user.fails("DELETE", "/api/cart/items/D9999", 404, "not_found")
    assert user.call("GET", "/api/cart")["total"] == dish["price"]


def test_carts_are_private(shopper):
    user, other = shopper(), shopper()
    user.add(pick())
    assert other.call("GET", "/api/cart")["items"] == []


def test_over_budget_is_flagged(shopper):
    dish = pick()
    user = shopper(budget=dish["price"])
    assert user.add(dish)["over_budget"] is False
    assert user.add(dish)["over_budget"] is True


def test_concurrent_adds_keep_one_restaurant(shopper):
    user = shopper()
    restaurants = sorted({d["restaurant_id"] for d in DISHES[:200]})
    dishes = [pick(where=lambda d, r=r: d["restaurant_id"] == r) for r in restaurants if r in ("R001", "R007")]
    assert len(dishes) == 2

    def add(dish):
        return user.http.post("/api/cart/items", headers=user.headers, json={"dish_id": dish["id"]}).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(add, dishes)) == [200, 409]
