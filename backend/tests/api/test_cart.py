from concurrent.futures import ThreadPoolExecutor

import pytest

from tests.api.conftest import pick, pick_two_restaurants


def test_cart_edits(shopper):
    user = shopper()
    first = pick()
    second = pick(where=lambda d: d["restaurant_id"] == first["restaurant_id"] and d["id"] != first["id"])
    assert user.call("GET", "/api/cart")["restaurants"] == []
    user.add(first)
    cart = user.add(second, 2)
    assert [r["restaurant_id"] for r in cart["restaurants"]] == [first["restaurant_id"]]
    assert cart["total"] == first["price"] + 2 * second["price"]
    cart = user.call("PATCH", f"/api/cart/items/{first['id']}", json={"quantity": 2})
    assert cart["total"] == 2 * (first["price"] + second["price"])
    cart = user.call("DELETE", f"/api/cart/items/{second['id']}")
    assert [i["dish_id"] for i in cart["restaurants"][0]["items"]] == [first["id"]]
    assert user.call("DELETE", "/api/cart")["total"] == 0


def test_adding_twice_sums_and_caps_at_20(shopper):
    user, dish = shopper(), pick()
    user.add(dish, 15)
    assert user.add(dish, 5)["restaurants"][0]["items"][0]["quantity"] == 20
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
    assert user.call("GET", "/api/cart")["restaurants"] == []


def test_cart_refusals(shopper):
    user, dish = shopper(), pick()
    closed = pick(is_open=False)
    user.add(dish)
    user.fails("POST", "/api/cart/items", 409, "restaurant_closed", json={"dish_id": closed["id"]})
    user.fails("POST", "/api/cart/items", 404, "not_found", json={"dish_id": "D9999"})
    user.fails("PATCH", "/api/cart/items/D9999", 404, "not_found", json={"quantity": 1})
    user.fails("DELETE", "/api/cart/items/D9999", 404, "not_found")
    assert user.call("GET", "/api/cart")["total"] == dish["price"]


def test_carts_are_private(shopper):
    user, other = shopper(), shopper()
    user.add(pick())
    assert other.call("GET", "/api/cart")["restaurants"] == []


def test_over_budget_is_flagged(shopper):
    dish = pick()
    user = shopper(budget=dish["price"])
    assert user.add(dish)["over_budget"] is False
    assert user.add(dish)["over_budget"] is True


def test_dishes_from_several_restaurants(shopper):
    user = shopper()
    first, second = pick_two_restaurants()
    user.add(second)
    cart = user.add(first, 2)
    assert [(r["restaurant_id"], r["total"]) for r in cart["restaurants"]] == [
        (first["restaurant_id"], 2 * first["price"]),
        (second["restaurant_id"], second["price"]),
    ]
    assert cart["total"] == 2 * first["price"] + second["price"]
    assert user.call("GET", "/api/cart") == cart
    cart = user.call("DELETE", f"/api/cart/items/{first['id']}")
    assert [r["restaurant_id"] for r in cart["restaurants"]] == [second["restaurant_id"]]


def test_concurrent_adds_are_all_kept(shopper):
    user = shopper()
    dishes = [*pick_two_restaurants()] * 2

    def add(dish):
        return user.http.post("/api/cart/items", headers=user.headers, json={"dish_id": dish["id"]}).status_code

    with ThreadPoolExecutor(4) as pool:
        assert list(pool.map(add, dishes)) == [200] * 4
    assert user.call("GET", "/api/cart")["total"] == sum(dish["price"] for dish in dishes)
