"""Ordering rules: search, cart, confirmation and orders.

Every operation takes one user's document as its first argument. `run` loads that document, applies the
operation and saves it with a single conditional write. So confirming an order (use up the confirmation,
create the order, empty the cart) is atomic, and no operation can reach another user's data.
"""

import copy
import math
import os
import secrets
import time
from datetime import datetime, timezone

from . import catalog
from . import store as storage
from .catalog import DISHES, RESTAURANTS
from .models import (Cart, CartLine, Dish, Menu, MenuDish, Order, Preview, Profile, Restaurant, RestaurantMatch,
                     SearchResult)

SECOND_CONFIRMATION_ABOVE = 2000
CONFIRMATION_SECONDS = 600
MAX_QUANTITY = 50
MAX_ORDERS_KEPT = 50
DISHES_PER_RESTAURANT = 5
# Simulated minutes per real minute. 60 makes a 30-minute delivery take 30 seconds.
SIM_SPEED = float(os.environ.get("SIM_SPEED", "1"))

now = time.time


class TwiggyError(Exception):
    """A refused request. The message is written for the assistant to act on."""


def iso(timestamp: float) -> str:
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat(timespec="seconds")


def run(user_id: str, operation, *args, **kwargs):
    """Run operation(user, ...) and save its changes, starting again if another request saved first."""
    for _ in range(8):
        user, version = storage.store.get(f"user#{user_id}")
        if not user:
            raise TwiggyError("This user no longer exists. Log in again.")
        before, refusal, result = copy.deepcopy(user), None, None
        try:
            result = operation(user, *args, **kwargs)
        except TwiggyError as error:
            refusal = error   # a refusal can still save, e.g. the second confirmation id
        if user == before or storage.store.put(f"user#{user_id}", user, version, user["expires"]):
            if refusal:
                raise refusal
            return result
    raise TwiggyError("The cart is being changed by another request. Try again.")


# ---------- profile

def get_profile(user) -> Profile:
    return Profile(**user["profile"])


def update_profile(user, changes: dict) -> Profile:
    kept = dict(user["profile"])
    if changes.get("city", kept["city"]) != kept["city"]:
        kept.update(address=None, lat=None, lng=None)   # the old address is in another city
    profile = Profile.model_validate({**kept, **changes})
    user["profile"] = profile.model_dump()
    return profile


# ---------- search and menu

def _restaurant(r) -> dict:
    return {"restaurant_id": r["id"], **{k: r[k] for k in Restaurant.model_fields if k != "restaurant_id"}}


def _dish(d, profile) -> dict:
    r = RESTAURANTS[d["restaurant_id"]]
    eta = catalog.eta_minutes(r, d["prep_minutes"], profile) if r["city"] == profile["city"] else None
    fields = ("name", "price", "veg_type", "jain_friendly", "spice_level", "allergens", "rating")
    return {"dish_id": d["id"], "eta_minutes": eta, **{k: d[k] for k in fields}}


def search(user, query=None, cuisine=None, diet=None, exclude_allergens=(), max_price=None, min_rating=None,
           max_eta_minutes=None, min_spice=None, max_spice=None, include_closed=False, sort_by="rating",
           limit=5) -> SearchResult:
    profile = user["profile"]
    price_cap = max_price or profile["budget"]
    allergens = [*profile["allergens"], *exclude_allergens]
    local = [d for r in RESTAURANTS.values() if r["city"] == profile["city"] for d in r["dishes"]]

    if wanted := catalog.query_words(query or ""):
        local = [d for d in local if catalog.matches_query(wanted, d, RESTAURANTS[d["restaurant_id"]])]

    found, blocked, too_expensive, closed = {}, {}, 0, set()
    for d in local:
        r = RESTAURANTS[d["restaurant_id"]]
        if ((cuisine and r["cuisine"] != cuisine)
                or (min_rating is not None and r["rating"] < min_rating)
                or (min_spice is not None and d["spice_level"] < min_spice)
                or (max_spice is not None and d["spice_level"] > max_spice)
                or (max_eta_minutes is not None
                    and catalog.eta_minutes(r, d["prep_minutes"], profile) > max_eta_minutes)):
            continue
        reason = (catalog.blocked_reason(d, profile["diet"], allergens)
                  or (diet and catalog.blocked_reason(d, diet, ())))
        if reason:
            blocked[reason] = blocked.get(reason, 0) + 1
        elif not r["is_open"] and not include_closed:
            closed.add(r["name"])
        elif d["price"] > price_cap:
            too_expensive += 1
        else:
            found.setdefault(r["id"], []).append(_dish(d, profile))

    dish_order = {"rating": lambda d: -d["rating"], "price": lambda d: d["price"], "eta": lambda d: d["eta_minutes"]}
    for dishes in found.values():
        dishes.sort(key=dish_order[sort_by])
    ranked = sorted(found, key=lambda rid: (-RESTAURANTS[rid]["rating"] if sort_by == "rating"
                                            else dish_order[sort_by](found[rid][0])))

    notes = []
    if not (found or blocked or too_expensive or closed):
        cuisines = sorted({r["cuisine"] for r in RESTAURANTS.values() if r["city"] == profile["city"]})
        notes.append(f"Nothing in {profile['city']} matches these filters. Cuisines there: {', '.join(cuisines)}.")
    notes += [f"{n} matching dishes left out: {reason}." for reason, n in sorted(blocked.items())]
    if too_expensive:
        source = "the requested limit" if max_price else "the user's default budget"
        notes.append(f"{too_expensive} matching dishes left out: over ₹{price_cap}, {source}.")
    if closed:
        notes.append(f"Closed now, not taking orders: {', '.join(sorted(closed))}.")
    return SearchResult(
        restaurants=[RestaurantMatch(
            **_restaurant(RESTAURANTS[rid]),
            distance_km=round(catalog.distance_km(RESTAURANTS[rid], profile), 1),
            matching_dish_count=len(found[rid]), dishes=found[rid][:DISHES_PER_RESTAURANT],
        ) for rid in ranked[:limit]],
        total_restaurants=len(ranked), max_price_applied=price_cap, notes=notes)


def _refusal(dish, profile) -> str | None:
    """Why this user cannot order this dish, or None."""
    r = RESTAURANTS[dish["restaurant_id"]]
    if reason := catalog.blocked_reason(dish, profile["diet"], profile["allergens"]):
        return reason
    if not r["is_open"]:
        return f"{r['name']} is closed"
    if r["city"] != profile["city"]:
        return f"{r['name']} is in {r['city']} and does not deliver to {profile['city']}"
    return None


def menu(user, restaurant_id) -> Menu:
    profile = user["profile"]
    r = RESTAURANTS.get(restaurant_id.strip().upper())
    if not r:
        raise TwiggyError(f"No restaurant has the id {restaurant_id!r}. Use a restaurant_id from search_restaurants.")
    dishes = []
    for d in r["dishes"]:
        reason = _refusal(d, profile)
        dishes.append(MenuDish(**_dish(d, profile), can_order=reason is None, blocked_reason=reason))
    return Menu(restaurant=Restaurant(**_restaurant(r)), dishes=dishes)


# ---------- cart

def _cart(user) -> Cart:
    profile, cart = user["profile"], user["cart"]
    if not cart:
        return Cart(budget=profile["budget"])
    dishes = [DISHES[i] for i in cart]
    r = RESTAURANTS[dishes[0]["restaurant_id"]]
    lines = [CartLine(dish_id=d["id"], name=d["name"], quantity=cart[d["id"]], unit_price=d["price"],
                      line_total=d["price"] * cart[d["id"]]) for d in dishes]
    total = sum(line.line_total for line in lines)
    return Cart(restaurant_id=r["id"], restaurant_name=r["name"], items=lines, total=total, budget=profile["budget"],
                over_budget=total > profile["budget"],
                eta_minutes=catalog.eta_minutes(r, max(d["prep_minutes"] for d in dishes), profile))


def view_cart(user) -> Cart:
    return _cart(user)


def add_to_cart(user, dish_id, quantity) -> Cart:
    dish = DISHES.get(dish_id.strip().upper())
    if not dish:
        raise TwiggyError(f"No dish has the id {dish_id!r}. Use a dish_id from search_restaurants or get_menu.")
    if reason := _refusal(dish, user["profile"]):
        raise TwiggyError(f"Not added. {dish['name']} ({dish['id']}): {reason}. Offer the user an alternative.")
    cart = user["cart"]
    if cart and (held := DISHES[next(iter(cart))]["restaurant_id"]) != dish["restaurant_id"]:
        raise TwiggyError(f"Not added. The cart holds dishes from {RESTAURANTS[held]['name']} and an order is from "
                          "one restaurant. If the user wants to switch, call clear_cart first.")
    if cart.get(dish["id"], 0) + quantity > MAX_QUANTITY:
        raise TwiggyError(f"Not added. The limit is {MAX_QUANTITY} of one dish.")
    cart[dish["id"]] = cart.get(dish["id"], 0) + quantity
    return _cart(user)


def set_quantity(user, dish_id, quantity) -> Cart:
    dish_id = dish_id.strip().upper()
    if dish_id not in user["cart"]:
        raise TwiggyError(f"{dish_id} is not in the cart. Use add_to_cart to add a dish.")
    if quantity:
        user["cart"][dish_id] = quantity
    else:
        del user["cart"][dish_id]
    return _cart(user)


def clear_cart(user) -> Cart:
    user["cart"] = {}
    return _cart(user)


# ---------- confirmation and orders

def _check_cart(user) -> Cart:
    """Every rule again, at the point of ordering."""
    if not user["cart"]:
        raise TwiggyError("The cart is empty. Add a dish first.")
    for dish_id in user["cart"]:
        if reason := _refusal(DISHES[dish_id], user["profile"]):
            raise TwiggyError(f"Cannot order {DISHES[dish_id]['name']} ({dish_id}): {reason}. Remove it from the cart.")
    return _cart(user)


def _new_confirmation(user, cart: Cart, second: bool) -> str:
    # Only the latest preview can be confirmed. `cart` is what the user was shown.
    user["confirmation"] = {"id": "cnf_" + secrets.token_urlsafe(12), "expires": now() + CONFIRMATION_SECONDS,
                            "cart": cart.model_dump(), "address": user["profile"]["address"], "second": second}
    return user["confirmation"]["id"]


def preview(user, max_total=None, exclude_allergens=()) -> Preview:
    cart, profile = _check_cart(user), user["profile"]
    if max_total and cart.total > max_total:
        raise TwiggyError(f"No confirmation created. The total is ₹{cart.total}, over the ₹{max_total} limit "
                          "for this order. Change the cart.")
    for dish_id in user["cart"]:
        if reason := catalog.blocked_reason(DISHES[dish_id], "nonveg", exclude_allergens):
            raise TwiggyError(f"No confirmation created. {DISHES[dish_id]['name']} ({dish_id}) {reason}, "
                              "which this order must avoid. Remove it from the cart.")
    warnings = []
    if cart.over_budget:
        warnings.append(f"₹{cart.total} is over the user's default budget of ₹{cart.budget}.")
    if untracked := set(profile["allergens"]) - catalog.KNOWN_ALLERGENS:
        warnings.append(f"Twiggy's dish data does not track {', '.join(sorted(untracked))}. "
                        "The user should check with the restaurant.")
    return Preview(**cart.model_dump(), confirmation_id=_new_confirmation(user, cart, second=False),
                   expires_in_seconds=CONFIRMATION_SECONDS, delivery_address=profile["address"],
                   second_confirmation_required=cart.total > SECOND_CONFIRMATION_ABOVE, warnings=warnings)


def place_order(user, confirmation_id) -> Order:
    for order in user["orders"]:
        if order["confirmation_id"] == confirmation_id:
            raise TwiggyError(f"No new order placed. This confirmation was already used for {order['order_id']}.")
    confirmation = user["confirmation"]
    if not confirmation or not secrets.compare_digest(confirmation["id"].encode(), confirmation_id.encode()):
        raise TwiggyError("Order not placed. The confirmation_id is not valid. Call preview_order, show the user "
                          "the result and wait for their yes.")
    if confirmation["expires"] <= now():
        raise TwiggyError("Order not placed. The confirmation has expired. Call preview_order again.")
    cart = _check_cart(user)
    if cart.model_dump() != confirmation["cart"] or user["profile"]["address"] != confirmation["address"]:
        raise TwiggyError("Order not placed. The cart or address changed after the preview. Call preview_order again.")
    if cart.total > SECOND_CONFIRMATION_ABOVE and not confirmation["second"]:
        new_id = _new_confirmation(user, cart, second=True)
        raise TwiggyError(f"Order not placed yet. ₹{cart.total} is above ₹{SECOND_CONFIRMATION_ABOVE}, so the "
                           "user must confirm this total a second time. Ask them now. If they say yes, call "
                           f"place_order with confirmation_id {new_id}")
    order = _new_order(user, cart, confirmation_id)
    user["orders"] = [*user["orders"], order][-MAX_ORDERS_KEPT:]
    user["cart"], user["confirmation"] = {}, None
    return _order(order)


def _new_order(user, cart: Cart, confirmation_id) -> dict:
    placed = now()
    prep = max(DISHES[line.dish_id]["prep_minutes"] for line in cart.items)
    # The simulator: every status change is scheduled when the order is placed and read off the
    # clock afterwards, so it needs no background process (Lambda has none).
    minutes = {"PLACED": 0, "ACCEPTED": 1, "PREPARING": 3, "OUT_FOR_DELIVERY": prep, "DELIVERED": cart.eta_minutes}
    return {"order_id": "TW-" + secrets.token_hex(4).upper(), "confirmation_id": confirmation_id,
            "restaurant_name": cart.restaurant_name, "items": [line.model_dump() for line in cart.items],
            "total": cart.total, "delivery_address": user["profile"]["address"],
            "schedule": [[status, placed + m * 60 / SIM_SPEED] for status, m in minutes.items()]}


def _order(order) -> Order:
    history = [(status, at) for status, at in order["schedule"] if at <= now()]
    status, final_at = history[-1][0], order["schedule"][-1][1]
    done = status in ("DELIVERED", "CANCELLED")
    return Order(**{k: order[k] for k in ("order_id", "restaurant_name", "items", "total", "delivery_address")},
                 status=status, can_cancel=status in ("PLACED", "ACCEPTED"),
                 minutes_to_delivery=None if done else math.ceil((final_at - now()) / 60),
                 history=[{"status": s, "at": iso(at)} for s, at in history])


def _find_order(user, order_id) -> dict:
    for order in reversed(user["orders"]):
        if order_id is None or order["order_id"] == order_id.strip().upper():
            return order
    raise TwiggyError(f"This user has no order {order_id}." if order_id else "This user has no orders yet.")


def list_orders(user) -> list[Order]:
    return [_order(order) for order in reversed(user["orders"])]


def track_order(user, order_id=None) -> Order:
    return _order(_find_order(user, order_id))


def cancel_order(user, order_id) -> Order:
    order = _find_order(user, order_id)
    current = _order(order)
    if current.status == "CANCELLED":
        return current
    if not current.can_cancel:
        raise TwiggyError(f"Not cancelled. {order['order_id']} is already {current.status}; orders can be "
                          "cancelled only before the kitchen starts.")
    order["schedule"] = [s for s in order["schedule"] if s[1] <= now()] + [["CANCELLED", now()]]
    return _order(order)
