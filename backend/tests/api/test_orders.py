import asyncio
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import update

from app.auth.service import find_account
from app.catalogue.models import Restaurant
from app.config import get_settings
from app.orders.models import Order, OrderPreview
from app.orders.stream import order_events
from tests.api.conftest import pick, pick_two_restaurants


def place(user, confirmation_id):
    return user.call("POST", "/api/orders", 201, json={"confirmation_id": confirmation_id})


def refuse(user, confirmation_id, code):
    return user.fails("POST", "/api/orders", 409, code, json={"confirmation_id": confirmation_id})


def rewind(db, order_id, minutes):
    """Pretend the order was placed earlier."""
    db.execute(
        update(Order)
        .where(Order.id == uuid.UUID(order_id))
        .values(placed_at=datetime.now(UTC) - timedelta(minutes=minutes))
    )
    db.commit()


def test_preview_then_place(shopper):
    user, dish = shopper(), pick()
    user.fails("POST", "/api/orders/preview", 409, "cart_empty")
    user.add(dish, 2)
    preview = user.call("POST", "/api/orders/preview")
    assert preview["total"] == 2 * dish["price"] and preview["address"] == "Bengaluru city centre"
    assert preview["deliveries"][0]["eta_minutes"] > dish["prep_minutes"] and preview["second_yes_for"] == []
    assert user.call("GET", "/api/orders") == []  # a preview orders nothing

    [order] = place(user, preview["confirmation_id"])
    assert (order["status"], order["total"]) == ("PLACED", preview["total"])
    assert order["items"][0]["name"] == dish["name"]
    assert user.call("GET", "/api/cart")["restaurants"] == []
    assert [o["id"] for o in user.call("GET", "/api/orders")] == [order["id"]]
    user.add(dish, 2)
    refuse(user, preview["confirmation_id"], "confirmation_used")


def test_each_restaurant_gets_its_own_order(shopper):
    user = shopper()
    first, second = pick_two_restaurants()
    user.add(second)
    user.add(first)
    preview = user.call("POST", "/api/orders/preview")
    assert preview["total"] == first["price"] + second["price"]
    orders = place(user, preview["confirmation_id"])
    for dish, delivery, order in zip((first, second), preview["deliveries"], orders, strict=True):
        assert order["restaurant_id"] == delivery["restaurant_id"] == dish["restaurant_id"]
        assert order["eta_minutes"] == delivery["eta_minutes"]
        assert ([i["dish_id"] for i in order["items"]], order["total"]) == ([dish["id"]], dish["price"])

    user.call("POST", f"/api/orders/{orders[0]['id']}/cancel")
    assert [o["status"] for o in user.call("GET", "/api/orders")] == ["CANCELLED", "PLACED"]


def test_splitting_across_restaurants_does_not_avoid_the_second_yes(shopper):
    first, second = pick_two_restaurants()
    user = shopper(budget=first["price"] + second["price"] - 1)
    user.add(first)
    user.add(second)
    preview = user.call("POST", "/api/orders/preview")
    assert "budget" in preview["second_yes_for"][0]
    again = refuse(user, preview["confirmation_id"], "second_confirmation_required")
    assert user.call("GET", "/api/orders") == []
    assert len(place(user, again["confirmation_id"])) == 2


def test_place_needs_a_real_confirmation_id(shopper, db):
    user, other = shopper(), shopper()
    dish = pick()
    user.add(dish)
    other.add(dish)
    preview = user.call("POST", "/api/orders/preview")
    refuse(user, "made-up", "confirmation_invalid")
    refuse(other, preview["confirmation_id"], "confirmation_invalid")
    user.call("POST", "/api/orders", 422, json={})

    past = datetime.now(UTC) - timedelta(seconds=1)
    db.execute(update(OrderPreview).where(OrderPreview.id == preview["confirmation_id"]).values(expires_at=past))
    db.commit()
    refuse(user, preview["confirmation_id"], "confirmation_expired")
    assert user.call("GET", "/api/orders") == []


def test_changes_after_the_preview_void_it(shopper):
    user, dish = shopper(), pick()
    user.add(dish)
    first = user.call("POST", "/api/orders/preview")["confirmation_id"]
    user.add(dish)
    refuse(user, first, "cart_changed")

    second = user.call("POST", "/api/orders/preview")["confirmation_id"]
    moved = {"diet": "nonveg", "city": "Bengaluru", "address": "Elsewhere"}
    user.call("PUT", "/api/profile", json=moved)
    refuse(user, second, "cart_changed")


def test_moving_away_lists_every_dish_that_cannot_come(shopper):
    user = shopper()
    dishes = pick_two_restaurants()
    for dish in dishes:
        user.add(dish)
    user.call("PUT", "/api/profile", json={"diet": "nonveg", "city": "Hyderabad"})
    nearby = pick(city="Hyderabad")
    user.add(nearby)
    error = user.fails("POST", "/api/orders/preview", 422, "out_of_range")
    assert {(p["dish_id"], p["code"]) for p in error["problems"]} == {(d["id"], "out_of_range") for d in dishes}

    for dish in dishes:
        user.call("DELETE", f"/api/cart/items/{dish['id']}")
    assert user.call("POST", "/api/orders/preview")["total"] == nearby["price"]


def test_new_allergy_blocks_checkout(shopper):
    dish = pick(where=lambda d: "dairy" in d["allergens"])
    user = shopper()
    user.add(dish)
    confirmation_id = user.call("POST", "/api/orders/preview")["confirmation_id"]
    user.call("PUT", "/api/profile", json={"diet": "nonveg", "city": "Bengaluru", "allergens": ["dairy"]})
    user.fails("POST", "/api/orders", 422, "dish_blocked", json={"confirmation_id": confirmation_id})
    user.fails("POST", "/api/orders/preview", 422, "dish_blocked")


@pytest.mark.xdist_group("catalogue_writes")
def test_restaurant_closing_blocks_checkout(shopper, db):
    """Uses Delhi, where no other test looks at who is open."""
    user, dish = shopper(city="Delhi"), pick(city="Delhi")
    user.add(dish)
    confirmation_id = user.call("POST", "/api/orders/preview")["confirmation_id"]

    def set_open(is_open):
        db.execute(update(Restaurant).where(Restaurant.id == dish["restaurant_id"]).values(is_open=is_open))
        db.commit()

    set_open(False)
    try:
        refuse(user, confirmation_id, "restaurant_closed")
    finally:
        set_open(True)


def test_large_orders_need_two_yeses(shopper):
    user, dish = shopper(), pick(where=lambda d: d["price"] > 200)
    user.add(dish, 10)
    preview = user.call("POST", "/api/orders/preview")
    assert preview["total"] > 2000 and len(preview["second_yes_for"]) == 1
    again = refuse(user, preview["confirmation_id"], "second_confirmation_required")
    assert user.call("GET", "/api/orders") == []
    refuse(user, preview["confirmation_id"], "confirmation_used")
    assert place(user, again["confirmation_id"])[0]["total"] == preview["total"]


def test_over_budget_orders_need_two_yeses(shopper):
    dish = pick()
    user = shopper(budget=dish["price"] - 1)
    user.add(dish)
    preview = user.call("POST", "/api/orders/preview")
    assert "budget" in preview["second_yes_for"][0]
    again = refuse(user, preview["confirmation_id"], "second_confirmation_required")
    user.add(dish)
    refuse(user, again["confirmation_id"], "cart_changed")  # the second yes covers one total only


def test_double_click_places_one_order(shopper):
    user = shopper()
    user.add(pick())
    body = {"confirmation_id": user.call("POST", "/api/orders/preview")["confirmation_id"]}

    def click(_):
        return user.http.post("/api/orders", headers=user.headers, json=body).status_code

    with ThreadPoolExecutor(3) as pool:
        assert sorted(pool.map(click, range(3))) == [201, 409, 409]
    assert len(user.call("GET", "/api/orders")) == 1


def test_lifecycle_and_history(shopper, db):
    user = shopper()
    order = user.order(pick())
    rewind(db, order["id"], 60)
    order = user.call("GET", f"/api/orders/{order['id']}")
    assert order["status"] == "DELIVERED"
    assert {e["status"] for e in order["events"]} == {
        "PLACED",
        "ACCEPTED",
        "PREPARING",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
    }
    assert user.call("GET", "/api/orders")[0]["status"] == "DELIVERED"


def test_cancel(shopper, db):
    user = shopper()
    order = user.order(pick())
    path = f"/api/orders/{order['id']}"
    assert user.call("POST", f"{path}/cancel")["status"] == "CANCELLED"
    rewind(db, order["id"], 60)
    assert user.call("GET", path)["status"] == "CANCELLED"
    user.fails("POST", f"{path}/cancel", 409, "too_late_to_cancel")

    late = user.order(pick())
    rewind(db, late["id"], 1.5)  # 7.5 simulated minutes: the kitchen has started
    error = user.fails("POST", f"/api/orders/{late['id']}/cancel", 409, "too_late_to_cancel")
    assert error["order_status"] == "PREPARING"


def test_orders_are_private(shopper):
    path = f"/api/orders/{shopper().order(pick())['id']}"
    other = shopper()
    other.fails("GET", path, 404, "not_found")
    other.fails("GET", f"{path}/events", 404, "not_found")
    other.fails("POST", f"{path}/cancel", 404, "not_found")
    assert other.call("GET", "/api/orders") == []


def test_live_tracking_streams_until_final(shopper, db):
    user = shopper()
    order = user.order(pick())
    rewind(db, order["id"], 60)
    with user.http.stream("GET", f"/api/orders/{order['id']}/events", headers=user.headers) as response:
        assert response.headers["content-type"].startswith("text/event-stream")
        text = "".join(response.iter_text())
    assert text.startswith("event: status\ndata: ") and '"status":"DELIVERED"' in text


def test_live_tracking_ends_when_time_is_up(shopper, monkeypatch):
    monkeypatch.setattr("app.orders.stream.POLL_SECONDS", 0.01)
    monkeypatch.setattr(get_settings(), "tracking_seconds", 0.5)
    user = shopper()
    order = user.order(pick())
    events = user.http.get(f"/api/orders/{order['id']}/events", headers=user.headers).text
    assert '"status":"PLACED"' in events and events.endswith("\n\n")


def test_live_tracking_sends_each_change(shopper, db, monkeypatch):
    """Drives the generator directly, because TestClient only returns a stream once it has ended."""
    monkeypatch.setattr("app.orders.stream.POLL_SECONDS", 0)
    user = shopper()
    order_id = uuid.UUID(user.order(pick())["id"])
    profile = find_account(db, user.token).profile

    async def watch():
        events = order_events(profile, order_id)
        first, idle = await anext(events), await anext(events)
        rewind(db, str(order_id), 60)
        return first, idle, [event async for event in events]

    # Own thread, so a running loop in this one does not matter.
    with ThreadPoolExecutor(1) as pool:
        first, idle, rest = pool.submit(asyncio.run, watch()).result()
    assert '"status":"PLACED"' in first and idle == ": keep-alive\n\n"
    assert len(rest) == 1 and '"status":"DELIVERED"' in rest[0]


def test_limits_for_one_order_stop_its_preview(shopper):
    user, dish = shopper(), pick(where=lambda d: "dairy" in d["allergens"])
    user.add(dish)
    preview = "/api/orders/preview"
    user.fails("POST", preview, 409, "over_limit", json={"max_total": dish["price"] - 1})
    error = user.fails("POST", preview, 422, "dish_blocked", json={"avoid_allergens": ["milk"]})
    assert error["dish_id"] == dish["id"] and "contains dairy" in error["message"]
    limits = {"max_total": dish["price"], "avoid_allergens": []}
    assert user.call("POST", preview, json=limits)["total"] == dish["price"]
