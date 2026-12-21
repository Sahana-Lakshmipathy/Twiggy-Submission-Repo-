import math

import pytest

from twiggy_mcp import catalog
from twiggy_mcp.orders import MAX_QUANTITY, SPEED_KMPH, Orders, OrderError, distance_km

HOME = (13.04, 77.61)  # under 1 km from R001 in Bengaluru


@pytest.fixture
def orders():
    return Orders()


def test_distance_km():
    assert distance_km(0, 0, 0, 0) == 0
    assert distance_km(12.97, 77.59, 19.07, 72.87) == pytest.approx(845, rel=0.02)


def test_add_view_and_total(orders):
    orders.add("asha", "D0001", 2)
    cart = orders.add("asha", "D0002")
    assert cart["restaurant_id"] == "R001"
    assert cart["total"] == 343 * 2 + 286
    assert orders.add("asha", "D0001")["items"][0]["quantity"] == 3


def test_carts_are_per_user(orders):
    orders.add("asha", "D0001")
    assert orders.cart("ravi").summary()["items"] == []


@pytest.mark.parametrize("quantity", [0, -1, 21])
def test_bad_quantity_rejected(orders, quantity):
    with pytest.raises(OrderError):
        orders.add("asha", "D0001", quantity)


def test_quantity_cap_is_per_dish_total(orders):
    orders.add("asha", "D0001", MAX_QUANTITY)
    with pytest.raises(OrderError):
        orders.add("asha", "D0001")


def test_closed_restaurant_takes_no_orders(orders):
    with pytest.raises(OrderError, match="closed"):
        orders.add("asha", "D0301")  # R013 is closed


def test_cart_holds_one_restaurant(orders):
    orders.add("asha", "D0001")
    with pytest.raises(OrderError, match="clear it first"):
        orders.add("asha", "D0026")  # R002


def test_unknown_dish(orders):
    with pytest.raises(LookupError):
        orders.add("asha", "D9999")


def test_remove_and_clear(orders):
    orders.add("asha", "D0001")
    orders.add("asha", "D0002")
    assert [i["dish_id"] for i in orders.remove("asha", "D0001")["items"]] == ["D0002"]
    with pytest.raises(OrderError):
        orders.remove("asha", "D0001")
    assert orders.clear("asha") == {"restaurant_id": None, "items": [], "total": 0}


def test_quote_eta_is_prep_plus_travel(orders):
    orders.add("asha", "D0001")  # 10 prep minutes
    quote = orders.quote("asha", *HOME)
    assert quote["distance_km"] < 1
    r001 = catalog.get_restaurant("R001")
    assert quote["eta_minutes"] == 10 + math.ceil(distance_km(r001["lat"], r001["lng"], *HOME) / SPEED_KMPH * 60)
    assert quote["large_order"] is False


def test_quote_errors(orders):
    with pytest.raises(OrderError, match="empty"):
        orders.quote("asha", *HOME)
    orders.add("asha", "D0001")
    with pytest.raises(OrderError, match="km away"):
        orders.quote("asha", 19.07, 72.87)
    with pytest.raises(OrderError, match="lat must be"):
        orders.quote("asha", 373.04, 77.61)


def test_large_order_flagged(orders):
    orders.add("asha", "D0001", 6)
    assert orders.quote("asha", *HOME)["large_order"] is True


def test_place_needs_the_quoted_total(orders):
    orders.add("asha", "D0001")
    orders.quote("asha", *HOME)
    orders.add("asha", "D0001")  # cart changed after the user approved 343
    with pytest.raises(OrderError, match="Cart total is 686"):
        orders.place("asha", *HOME, approved_total=343)
    assert orders.history("asha") == []


def test_large_order_needs_second_confirmation(orders):
    orders.add("asha", "D0001", 6)
    with pytest.raises(OrderError, match="second time"):
        orders.place("asha", *HOME, approved_total=2058)
    assert orders.place("asha", *HOME, approved_total=2058, large_reconfirmed=True)["total"] == 2058


def test_place_order_records_and_empties_cart(orders):
    orders.add("asha", "D0001")
    order = orders.place("asha", *HOME, approved_total=343)
    assert order["order_id"] == "O00001" and order["status"] == "placed" and order["total"] == 343
    assert orders.history("asha") == [order]
    assert orders.cart("asha").summary()["items"] == []
