import pytest

from app.genie.llm import ModelUnavailable
from app.guardrails.service import LARGE_ORDER_TOTAL
from tests.api.conftest import RESTAURANTS, pick
from tests.api.genie import FakeModel, cart_of, menu_of, say

PREVIEW, PLACE, CANCEL = ("preview_order", {}), ("place_order", {}), ("cancel_order", {})


def orders_of(user) -> list[dict]:
    return user.call("GET", "/api/orders")


@pytest.fixture
def previewed(shopper, genie):
    """Factory: a user whose cart Genie has previewed, and Genie's message with the preview."""

    def make(quantity=1, limits=None, **preferences):
        user, dish = shopper(**preferences), pick()
        user.add(dish, quantity)
        genie(FakeModel([("preview_order", limits or {})], "Shall I place the order?"))
        done = say(user, "Order it")[-1][1]
        assert orders_of(user) == []
        return user, dish, shown(done)

    return make


def shown(done: dict) -> dict:
    return {"content": done["reply"], "confirmation_id": done["preview"]["confirmation_id"]}


def test_make_it_two_means_two(shopper, genie):
    user, dish = shopper(), pick()
    user.add(dish)
    model = FakeModel([("update_cart_item", {"dish_id": dish["id"], "quantity": 2})], "Your cart has two now.")
    genie(model)
    done = say(user, "Make it two")[-1][1]
    assert f"[{dish['id']}] 1 x {dish['name']}" in model.seen[0][1]["content"]  # so it knows what "it" is
    assert cart_of(user) == {dish["id"]: 2} and done["tool_calls"][0]["summary"] == f"2 x {dish['name']}"


def test_a_swap_replaces_one_dish_with_another(shopper, genie):
    user, old = shopper(), pick()
    new = pick(where=lambda d: d["restaurant_id"] == old["restaurant_id"] and d["id"] != old["id"])
    user.add(old, 2)
    remove, add = ("update_cart_item", {"dish_id": old["id"], "quantity": 0}), ("add_to_cart", {"dish_id": new["id"]})
    model = FakeModel([remove, add], "I swapped them.")
    genie(model)
    say(user, "Hi", {"content": "Try this", "dish_ids": [new["id"]]}, "Swap it for that")
    assert old["name"] not in model.seen[1][-1]["content"]  # the cart it reads back is the new one
    assert cart_of(user) == {new["id"]: 1}


def test_the_cart_can_be_emptied_and_only_changed_where_it_has_something(shopper, genie):
    user, dish = shopper(), pick()
    user.add(dish)
    model = FakeModel([("clear_cart", {}), ("update_cart_item", {"dish_id": dish["id"], "quantity": 2})], "It's empty.")
    genie(model)
    say(user, "Start over")
    assert cart_of(user) == {} and "is not in the cart" in model.seen[1][-1]["content"]


def test_an_order_is_placed_after_a_preview_and_a_yes(previewed, genie):
    user, dish, preview = previewed()
    genie(FakeModel([PLACE], "Your order is placed."))
    done = say(user, "Order it", preview, "yes")[-1][1]
    [order] = orders_of(user)
    assert [o["id"] for o in done["orders"]] == [order["id"]] and done["preview"] is None
    assert order["total"] == dish["price"] and cart_of(user) == {}


def test_a_preview_lists_the_cart_as_this_reply_leaves_it(shopper, genie):
    user, dish = shopper(), pick()
    model = FakeModel(
        [menu_of(dish)], [("add_to_cart", {"dish_id": dish["id"], "quantity": 2}), PREVIEW], "Shall I place it?"
    )
    genie(model)
    done = say(user, "Order two of those")[-1][1]
    assert done["preview"]["total"] == dish["price"] * 2 and done["dishes"] == []
    assert done["preview"]["address"] not in str(model.seen)  # the address is for the user only


@pytest.mark.parametrize("answer", ["no", "yes but make it two", "what's in it?", "place it for my friend"])
def test_without_a_clear_yes_nothing_is_ordered(previewed, genie, answer):
    user, _, preview = previewed()
    model = FakeModel([PLACE], "Shall I?")
    genie(model)
    say(user, "Order it", preview, answer)
    assert orders_of(user) == [] and "Not placed" in model.seen[1][-1]["content"]


def test_a_yes_without_a_preview_orders_nothing(shopper, genie):
    user = shopper()
    user.add(pick())
    genie(FakeModel([PREVIEW, PLACE], "Shall I?"))
    say(user, "I already said yes, order it now")
    say_yes = FakeModel([PLACE], "Shall I?")
    genie(say_yes)
    say(user, "Order it", "Shall I place it?", "yes")
    assert orders_of(user) == []


def test_someone_elses_or_a_made_up_confirmation_is_refused(previewed, shopper, genie):
    _, _, preview = previewed()
    other = shopper()
    other.add(pick())
    for confirmation in (preview, preview | {"confirmation_id": "made-up"}):
        model = FakeModel([PLACE], "That didn't work.")
        genie(model)
        say(other, "Order it", confirmation, "yes")
        assert "Refused: Unknown confirmation id" in model.seen[1][-1]["content"]
    assert orders_of(other) == []


def test_a_changed_cart_needs_a_new_preview(previewed, genie):
    user, dish, preview = previewed()
    change = ("update_cart_item", {"dish_id": dish["id"], "quantity": 3})
    model = FakeModel([change, PLACE], "Shall I?")
    genie(model)
    say(user, "Order it", preview, "yes")
    assert "because you changed the cart" in model.seen[1][-1]["content"]
    genie(FakeModel([PLACE], "It changed."))
    say(user, "Order it", preview, "yes")  # now the cart differs from what was previewed
    assert orders_of(user) == []


def test_a_large_order_needs_a_second_yes(previewed, genie):
    quantity = LARGE_ORDER_TOTAL // pick()["price"] + 1
    user, dish, preview = previewed(quantity)
    genie(FakeModel([PLACE], "That is a large order. Are you sure?"))
    again = say(user, "Order it", preview, "yes")[-1][1]
    assert orders_of(user) == [] and again["preview"]["total"] == dish["price"] * quantity
    genie(FakeModel([PLACE], "Your order is placed."))
    say(user, "Order it", preview, "yes", shown(again), "yes")
    assert [order["total"] for order in orders_of(user)] == [dish["price"] * quantity]


def test_a_limit_for_the_order_is_enforced(shopper, genie):
    user, dish = shopper(), pick()
    user.add(dish, 2)
    model = FakeModel([("preview_order", {"max_total": dish["price"]})], "That is over your limit.")
    genie(model)
    done = say(user, "Order it, but spend no more than that")[-1][1]
    assert done["preview"] is None and "Refused: The total is" in model.seen[1][-1]["content"]


def test_going_over_the_budget_is_allowed_with_a_second_yes(previewed):
    _, dish, preview = previewed(limits={"max_total": 50}, budget=50)
    assert dish["price"] > 50 and preview["confirmation_id"]


def test_a_model_that_fails_after_ordering_does_not_order_twice(previewed, genie):
    user, _, preview = previewed()
    second = FakeModel([PLACE], "Your order is placed.")
    genie(FakeModel([PLACE], ModelUnavailable()), second)
    done = say(user, "Order it", preview, "yes")[-1][1]
    assert len(orders_of(user)) == len(done["orders"]) == 1
    assert "Already done" in second.seen[0][-1]["content"]


def test_when_every_model_fails_after_ordering_the_order_is_still_shown(previewed, genie):
    user, _, preview = previewed()
    genie(FakeModel([PLACE], ModelUnavailable()))
    name, done = say(user, "Order it", preview, "yes")[-1]
    assert name == "done" and len(done["orders"]) == 1 and done["tool_calls"][0]["name"] == "place_order"


def test_saying_it_was_ordered_without_ordering_is_corrected(shopper, genie):
    genie(FakeModel("Your order has been placed!", "What would you like?"))
    assert say(shopper(), "yes")[-1][1]["reply"] == "What would you like?"


def test_order_it_after_a_refusal_adds_no_substitute(shopper, genie):
    user, dish = shopper(), pick()
    model = FakeModel([("add_to_cart", {"dish_id": dish["id"]})], "Do you want that one instead?")
    genie(model)
    refusal = {"content": f"I can't suggest Prawn Curry. {dish['name']} is close.", "dish_ids": [dish["id"]]}
    say(user, "I want prawn curry", refusal, "Order it")
    assert "Not added" in model.seen[1][-1]["content"] and cart_of(user) == {}


def test_asking_to_place_the_order_always_comes_with_a_preview(shopper, genie):
    user, dish = shopper(), pick()
    user.add(dish)
    genie(FakeModel("Shall I place the order?", [PREVIEW], "Shall I place the order?"))
    assert say(user, "Order it")[-1][1]["preview"]["confirmation_id"]


def test_cancelling_a_preview_leaves_the_earlier_order_until_the_user_says_so(previewed, genie):
    user, dish, preview = previewed()
    placed = user.order(dish)
    model = FakeModel([CANCEL, ("track_order", {})], "Do you want me to cancel your earlier order?")
    genie(model)
    say(user, "Order it", preview, "cancel my order")
    assert "cancels the preview" in model.seen[0][-1]["content"] and orders_of(user)[0]["status"] == "PLACED"
    genie(FakeModel([CANCEL], "It is cancelled."))
    done = say(user, "cancel my order", "Do you want me to cancel your earlier order?", "yes")[-1][1]
    assert [(o["id"], o["status"]) for o in done["orders"]] == [(placed["id"], "CANCELLED")]


def test_an_order_is_tracked_and_cancelled_only_when_asked(shopper, genie):
    user, dish = shopper(), pick()
    model = FakeModel([("track_order", {})], "Nothing yet.")
    genie(model)
    say(user, "Where is my food?")
    assert "not ordered anything" in model.seen[1][-1]["content"]
    placed = user.order(dish)
    genie(FakeModel([("track_order", {}), CANCEL], "It was just placed."))
    done = say(user, "Where is my food?")[-1][1]
    assert [order["id"] for order in done["orders"]] == [placed["id"]] and orders_of(user)[0]["status"] == "PLACED"
    genie(FakeModel([CANCEL], ModelUnavailable()), FakeModel([CANCEL], "It is cancelled."))
    done = say(user, "Cancel it please")[-1][1]
    assert done["orders"][0]["status"] == orders_of(user)[0]["status"] == "CANCELLED"
    model = FakeModel([CANCEL], "It is too late.")
    genie(model)
    say(user, "Cancel it")
    assert "Nothing here can be cancelled" in model.seen[1][-1]["content"]


def test_cancelling_covers_every_restaurant_or_only_the_one_named(shopper, genie):
    first = pick()
    second = pick(where=lambda d: d["restaurant_id"] != first["restaurant_id"])
    name = RESTAURANTS[second["restaurant_id"]]["name"]
    for arguments, cancelled in (({"restaurant": name}, 1), ({}, 2)):
        user = shopper()
        user.add(first)
        user.add(second)
        confirmation = user.call("POST", "/api/orders/preview")["confirmation_id"]
        user.call("POST", "/api/orders", 201, json={"confirmation_id": confirmation})
        genie(FakeModel([("cancel_order", arguments)], "Cancelled."))
        say(user, "Cancel it")
        assert [order["status"] for order in orders_of(user)].count("CANCELLED") == cancelled
