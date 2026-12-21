"""Per-user carts, delivery quotes and orders, kept in memory."""

import itertools
import math
from dataclasses import dataclass, field

from twiggy_mcp import catalog

MAX_QUANTITY = 20
MAX_DELIVERY_KM = 20
SPEED_KMPH = 20
LARGE_ORDER_TOTAL = 2000


class OrderError(Exception):
    pass


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(a))


@dataclass
class Cart:
    items: dict[str, int] = field(default_factory=dict)

    @property
    def restaurant_id(self) -> str | None:
        return catalog.get_dish(next(iter(self.items)))["restaurant_id"] if self.items else None

    def summary(self) -> dict:
        lines = [
            {"dish_id": d, "name": catalog.get_dish(d)["name"], "quantity": q, "price": catalog.get_dish(d)["price"]}
            for d, q in self.items.items()
        ]
        total = sum(line["price"] * line["quantity"] for line in lines)
        return {"restaurant_id": self.restaurant_id, "items": lines, "total": total}


class Orders:
    def __init__(self):
        self._carts: dict[str, Cart] = {}
        self._orders: dict[str, list[dict]] = {}
        self._ids = itertools.count(1)

    def cart(self, user: str) -> Cart:
        return self._carts.setdefault(user, Cart())

    def add(self, user: str, dish_id: str, quantity: int = 1) -> dict:
        dish = catalog.get_dish(dish_id)
        if not catalog.get_restaurant(dish["restaurant_id"])["is_open"]:
            raise OrderError(f"Restaurant {dish['restaurant_id']} is closed and not taking orders")
        cart = self.cart(user)
        if cart.restaurant_id not in (None, dish["restaurant_id"]):
            raise OrderError(f"Cart already holds items from {cart.restaurant_id}; clear it first")
        new_quantity = cart.items.get(dish_id, 0) + quantity
        if quantity < 1 or new_quantity > MAX_QUANTITY:
            raise OrderError(f"Quantity must be at least 1 and at most {MAX_QUANTITY} per dish")
        cart.items[dish_id] = new_quantity
        return cart.summary()

    def remove(self, user: str, dish_id: str) -> dict:
        cart = self.cart(user)
        if cart.items.pop(dish_id, None) is None:
            raise OrderError(f"{dish_id} is not in the cart")
        return cart.summary()

    def clear(self, user: str) -> dict:
        self._carts.pop(user, None)
        return self.cart(user).summary()

    def quote(self, user: str, lat: float, lng: float) -> dict:
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise OrderError("Address lat must be within -90..90 and lng within -180..180")
        cart = self.cart(user)
        if not cart.items:
            raise OrderError("Cart is empty")
        restaurant = catalog.get_restaurant(cart.restaurant_id)
        km = distance_km(restaurant["lat"], restaurant["lng"], lat, lng)
        if km > MAX_DELIVERY_KM:
            raise OrderError(f"Address is {km:.1f} km away; we deliver within {MAX_DELIVERY_KM} km")
        prep = max(catalog.get_dish(d)["prep_minutes"] for d in cart.items)
        summary = cart.summary()
        return summary | {
            "distance_km": round(km, 1),
            "eta_minutes": prep + math.ceil(km / SPEED_KMPH * 60),
            "large_order": summary["total"] > LARGE_ORDER_TOTAL,
        }

    def place(self, user: str, lat: float, lng: float, approved_total: int, large_reconfirmed: bool = False) -> dict:
        quote = self.quote(user, lat, lng)
        if approved_total != quote["total"]:
            raise OrderError(f"Cart total is {quote['total']}; show the user this quote and get their confirmation")
        if quote["large_order"] and not large_reconfirmed:
            raise OrderError(f"Orders over {LARGE_ORDER_TOTAL} need the user to confirm a second time")
        order = quote | {"order_id": f"O{next(self._ids):05d}", "status": "placed"}
        self._orders.setdefault(user, []).append(order)
        self.clear(user)
        return order

    def history(self, user: str) -> list[dict]:
        return self._orders.get(user, [])
