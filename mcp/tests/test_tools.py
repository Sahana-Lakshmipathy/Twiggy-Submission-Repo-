import re

import pytest

from tests.helpers import Refusal, assistant, web, web_app

pytestmark = pytest.mark.anyio


@pytest.fixture(scope="module")
def anyio_backend():
    return "asyncio"


async def first_dish(call, **search) -> dict:
    return (await call("search_restaurants", **search))["restaurants"][0]["dishes"][0]


async def test_the_tools_of_the_brief_are_there(token):
    async with assistant(token()) as call:
        tools = {tool.name for tool in (await call.session.list_tools()).tools}
    brief = {"search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order"}
    assert tools == brief | {"track_order", "cancel_order", "update_cart_item", "clear_cart"}


@pytest.mark.parametrize("bearer", [None, "made-up"])
async def test_a_token_is_needed(bearer):
    async with web(bearer) as client:
        assert (await client.post("/mcp", json={})).status_code == 401


async def test_the_cart_and_orders_are_the_web_apps(token):
    user = token()
    async with assistant(user) as call:
        dish = await first_dish(call, query="masala dosa")
        cart = await call("add_to_cart", dish_id=dish["id"], quantity=2)
        assert cart["total"] == 2 * dish["price"] == web_app(user, "GET", "/api/cart")["total"]

        web_app(user, "PATCH", f"/api/cart/items/{dish['id']}", json={"quantity": 1})
        preview = await call("preview_order")
        assert preview["total"] == dish["price"]
        [order] = (await call("place_order", confirmation_id=preview["confirmation_id"]))["orders"]
        assert [o["id"] for o in web_app(user, "GET", "/api/orders")] == [order["id"]]
        assert (await call("view_cart"))["restaurants"] == []
        with pytest.raises(Refusal, match="already used"):
            await call("place_order", confirmation_id=preview["confirmation_id"])

        assert (await call("cancel_order", order_id=order["id"]))["status"] == "CANCELLED"
        assert web_app(user, "GET", "/api/orders")[0]["status"] == "CANCELLED"


async def test_a_cart_can_hold_several_restaurants(token):
    async with assistant(token()) as call:
        found = (await call("search_restaurants", sort_by="price"))["restaurants"][:2]
        for restaurant in found:
            cart = await call("add_to_cart", dish_id=restaurant["dishes"][0]["id"])
        assert {part["restaurant_id"] for part in cart["restaurants"]} == {r["id"] for r in found}
        preview = await call("preview_order")
        placed = (await call("place_order", confirmation_id=preview["confirmation_id"]))["orders"]
        assert len(preview["deliveries"]) == len(placed) == 2
        latest = (await call("track_order"))["orders"]
        assert {o["id"] for o in latest} == {o["id"] for o in placed}
        [one] = (await call("track_order", order_id=placed[0]["id"]))["orders"]
        assert one["id"] == placed[0]["id"]


async def test_a_large_order_needs_a_second_yes(token):
    async with assistant(token(budget=100)) as call:
        dish = await first_dish(call, sort_by="price")
        await call("add_to_cart", dish_id=dish["id"], quantity=20)
        preview = await call("preview_order")
        assert preview["second_yes_for"]
        with pytest.raises(Refusal, match="confirm again") as refusal:
            await call("place_order", confirmation_id=preview["confirmation_id"])
        again = re.search(r"new confirmation_id is (\S+)\.$", str(refusal.value))[1]
        assert (await call("place_order", confirmation_id=again))["orders"]


async def test_limits_for_one_order(token):
    async with assistant(token()) as call:
        dish = await first_dish(call, query="paneer")
        await call("add_to_cart", dish_id=dish["id"])
        with pytest.raises(Refusal, match="over the"):
            await call("preview_order", max_total=dish["price"] - 1)
        with pytest.raises(Refusal, match="contains dairy"):
            await call("preview_order", exclude_allergens=["dairy"])


async def test_search_keeps_every_limit_and_says_what_it_left_out(token):
    async with assistant(token(diet="veg", allergens=["peanut"])) as call:
        found = await call("search_restaurants", min_spice=4, max_price=300, max_eta_minutes=40, min_rating=3)
        assert found["restaurants"] and found["left_out"] == {}
        for restaurant in found["restaurants"]:
            assert restaurant["rating"] >= 3 and "description" not in restaurant
            for dish in restaurant["dishes"]:
                assert dish["veg_type"] == "veg" and "peanut" not in dish["allergens"]
                assert dish["spice_level"] >= 4 and dish["price"] <= 300 and dish["eta_minutes"] <= 40
        jain = await call("search_restaurants", diet="jain")
        assert all(dish["jain_friendly"] for r in jain["restaurants"] for dish in r["dishes"])
    async with assistant(token(allergens=["shellfish"], city="Chennai")) as call:
        nothing = await call("search_restaurants", query="prawn curry")
        assert nothing == {"restaurants": [], "left_out": {"Prawn Curry": "contains shellfish"}}


async def test_a_menu_shows_what_is_blocked_and_the_cart_refuses_it(token):
    async with assistant(token(diet="veg")) as call:
        nearby = (await call("search_restaurants", limit=20))["restaurants"]
        menus = [await call("get_menu", restaurant_id=r["id"]) for r in nearby[:6]]
        blocked = next(d for menu in menus for d in menu["dishes"] if d["blocked_by"])
        with pytest.raises(Refusal, match="not veg"):
            await call("add_to_cart", dish_id=blocked["id"])
        assert "description" not in menus[0]["restaurant"]


async def test_changing_and_clearing_the_cart(token):
    async with assistant(token()) as call:
        dish = await first_dish(call)
        await call("add_to_cart", dish_id=dish["id"])
        assert (await call("update_cart_item", dish_id=dish["id"], quantity=3))["total"] == 3 * dish["price"]
        assert (await call("update_cart_item", dish_id=dish["id"], quantity=0))["restaurants"] == []
        await call("add_to_cart", dish_id=dish["id"])
        assert (await call("clear_cart"))["total"] == 0
        with pytest.raises(Refusal, match="cart is empty"):
            await call("preview_order")
        assert (await call("track_order"))["orders"] == []


@pytest.mark.parametrize("dish_id", ["..", "D1/../../cart", "masala dosa"])
async def test_an_id_cannot_reach_another_address(token, dish_id):
    async with assistant(token()) as call:
        with pytest.raises(Refusal, match="pattern"):
            await call("update_cart_item", dish_id=dish_id, quantity=0)


async def test_one_user_cannot_see_anothers_order(token):
    async with assistant(token()) as call:
        await call("add_to_cart", dish_id=(await first_dish(call))["id"])
        preview = await call("preview_order")
        [order] = (await call("place_order", confirmation_id=preview["confirmation_id"]))["orders"]
    async with assistant(token()) as other:
        with pytest.raises(Refusal, match="not found"):
            await other("track_order", order_id=order["id"])
