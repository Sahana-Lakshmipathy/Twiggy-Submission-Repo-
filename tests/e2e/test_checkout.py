"""Feature: delivery quote and placing an order."""

HOME = {"lat": 13.04, "lng": 77.61}  # near R001, Bengaluru


def test_quote_gives_eta_and_total(mcp):
    mcp.ok("add_to_cart", dish_id="D0001")
    quote = mcp.ok("get_quote", **HOME)
    assert quote["total"] == 343 and quote["eta_minutes"] > 10 and quote["large_order"] is False


def test_quote_rejects_empty_cart_and_far_address(mcp):
    assert "empty" in mcp.error("get_quote", **HOME)
    mcp.ok("add_to_cart", dish_id="D0001")
    assert "km away" in mcp.error("get_quote", lat=19.07, lng=72.87)


def test_order_needs_the_approved_total(mcp):
    mcp.ok("add_to_cart", dish_id="D0001")
    assert "approved_total" in mcp.error("place_order", **HOME)
    assert "Cart total is 343" in mcp.error("place_order", **HOME, approved_total=100)
    assert mcp.ok("list_orders")["orders"] == []


def test_confirmed_order_is_placed(mcp):
    mcp.ok("add_to_cart", dish_id="D0001", quantity=2)
    order = mcp.ok("place_order", **HOME, approved_total=686)
    assert order["status"] == "placed" and order["total"] == 686
    assert mcp.ok("view_cart")["items"] == []
    assert [o["order_id"] for o in mcp.ok("list_orders")["orders"]] == [order["order_id"]]


def test_large_order_needs_second_confirmation(mcp):
    mcp.ok("add_to_cart", dish_id="D0001", quantity=6)
    assert mcp.ok("get_quote", **HOME)["large_order"] is True
    assert "second time" in mcp.error("place_order", **HOME, approved_total=2058)
    order = mcp.ok("place_order", **HOME, approved_total=2058, large_order_reconfirmed=True)
    assert order["status"] == "placed"
