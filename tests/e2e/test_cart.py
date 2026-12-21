"""Feature: the per-user cart."""

from conftest import Mcp, login


def test_add_view_remove_clear(mcp):
    cart = mcp.ok("add_to_cart", dish_id="D0001", quantity=2)
    assert cart["restaurant_id"] == "R001" and cart["total"] == 686
    mcp.ok("add_to_cart", dish_id="D0002")
    assert mcp.ok("view_cart")["total"] == 686 + 286
    assert [i["dish_id"] for i in mcp.ok("remove_from_cart", dish_id="D0001")["items"]] == ["D0002"]
    assert mcp.ok("clear_cart")["items"] == []


def test_carts_are_isolated_between_users(mcp, http):
    mcp.ok("add_to_cart", dish_id="D0001")
    other = Mcp(http, login(http))
    assert other.ok("view_cart")["items"] == []


def test_closed_restaurant_rejects_items(mcp):
    assert "closed" in mcp.error("add_to_cart", dish_id="D0301")


def test_one_restaurant_per_cart(mcp):
    mcp.ok("add_to_cart", dish_id="D0001")
    assert "clear it first" in mcp.error("add_to_cart", dish_id="D0026")


def test_cart_errors(mcp):
    assert "Unknown dish" in mcp.error("add_to_cart", dish_id="D9999")
    assert "Quantity" in mcp.error("add_to_cart", dish_id="D0001", quantity=0)
    assert "not in the cart" in mcp.error("remove_from_cart", dish_id="D0001")
