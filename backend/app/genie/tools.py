"""What Genie can look up and add to the cart, and only what this user may eat and order.

Every tool runs read-only. `add_to_cart` only notes what to add, and `Toolbox.fill_cart` writes it once the reply is
complete. A reply that fails and starts over with another model, or is asked for again, so can't add anything twice.

The profile comes from the login, never from the model, so nothing said in the chat can loosen a diet or allergy.
"""

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from app.cart import service as cart
from app.cart.models import MAX_QUANTITY
from app.cart.schemas import AddItemIn
from app.catalogue import service as catalogue
from app.catalogue.models import Dish, Restaurant
from app.catalogue.schemas import DishFilters, DishMatch, RestaurantFilters
from app.db import get_engine
from app.guardrails.service import violations
from app.profile.models import Profile
from app.profile.schemas import Allergens

MAX_DISHES = 6
MAX_MENU = 12
MAX_RESTAURANTS = 6


class Arguments(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchDishes(Arguments):
    """Find dishes at open restaurants that deliver to the user."""

    names: list[str] | None = Field(None, description="Dish names from the list; any one may match")
    cuisine: str | None = None
    max_price: int | None = Field(None, description="Rupees for one dish")
    max_minutes: int | None = Field(None, description="Delivery time")
    min_spice: int | None = Field(None, description="1 to 5; spicy is 4")
    max_spice: int | None = Field(None, description="1 to 5; mild is 2")
    veg: bool | None = Field(None, description="The user asked for vegetarian")
    jain: bool | None = Field(None, description="The user asked for Jain")
    avoid_allergens: Allergens | None = Field(
        None, description="Said in the chat: dairy, egg, gluten, peanut, shellfish, soy, tree_nut"
    )
    sort: Literal["rating", "price", "eta"] | None = Field(None, description="price for cheapest, eta for fastest")


class SearchRestaurants(Arguments):
    """Find restaurants that deliver to the user, with distance, delivery time and opening hours."""

    name: str | None = None
    cuisine: str | None = None
    max_minutes: int | None = None
    include_closed: bool | None = None
    sort: Literal["rating", "price", "eta", "distance"] | None = Field(None, description="distance for near me")


class GetMenu(Arguments):
    """Read one restaurant's menu, best rated first."""

    restaurant: str = Field(description="Its name")
    max_price: int | None = None


class GetCart(Arguments):
    """See what is in the user's cart."""


class AddToCart(Arguments):
    """Add one dish to the user's cart. Only when the user said to add or order that dish, by name or as "it"."""

    dish_id: str = Field(description="The id from a tool result or an earlier suggestion, such as D0123")
    quantity: int = Field(1, ge=1, le=MAX_QUANTITY)


TOOLS = {
    "search_dishes": (SearchDishes, "Searching dishes"),
    "search_restaurants": (SearchRestaurants, "Looking for restaurants"),
    "get_menu": (GetMenu, "Reading the menu"),
    "get_cart": (GetCart, "Checking your cart"),
    "add_to_cart": (AddToCart, "Adding to your cart"),
}


def _definition(name: str, arguments: type[Arguments]) -> dict:
    """The tool as the model sees it, without the parts of the schema that only cost tokens."""
    schema = arguments.model_json_schema()
    properties = {
        key: {k: v for k, v in field.items() if k not in ("title", "default")}
        for key, field in schema["properties"].items()
    }
    parameters = {"type": "object", "properties": properties, "required": schema.get("required", [])}
    return {
        "type": "function",
        "function": {"name": name, "description": arguments.__doc__, "parameters": parameters},
    }


DEFINITIONS = [_definition(name, arguments) for name, (arguments, _) in TOOLS.items()]


class Toolbox:
    """The tools for one reply. It remembers the dishes it found, so only those can become cards."""

    def __init__(self, profile: Profile):
        self.profile = profile
        self.found: dict[str, DishMatch] = {}
        self.to_add: dict[str, int] = {}  # quantities by dish id
        self.summary: str | None = None  # the last outcome in a few words, or None if the call made no sense

    def recall(self, dish_ids: list[str]) -> str:
        """The dishes suggested earlier in the chat, so that "add it" needs no new search."""
        with Session(get_engine()) as db:
            return self._list(catalogue.suitable_dishes(db, self.profile, dish_ids))

    def fill_cart(self) -> None:
        """Every rule of the cart is checked again here, as if the user had pressed Add."""
        if self.to_add:
            items = [AddItemIn(dish_id=id_, quantity=quantity) for id_, quantity in self.to_add.items()]
            with Session(get_engine()) as db:
                cart.add_items(db, self.profile, items)

    def run(self, name: str, arguments: str) -> str:
        """The result as text. Mistakes are explained to the model so it can correct itself."""
        self.summary = None
        if name not in TOOLS:
            return f"There is no tool called {name}."
        try:
            asked = TOOLS[name][0].model_validate_json(arguments or "{}")
            with Session(get_engine(), expire_on_commit=False) as db:
                db.execute(text("SET TRANSACTION READ ONLY"))
                return getattr(self, f"_{name}")(db, asked)
        except ValidationError as error:
            problems = [f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in error.errors()]
            return f"Wrong arguments. {'; '.join(problems)}"

    def _search_dishes(self, db: Session, asked: SearchDishes) -> str:
        filters = DishFilters(
            names=[_singular(name) for name in asked.names or []],
            cuisine=asked.cuisine,
            max_price=asked.max_price,
            max_eta=asked.max_minutes,
            min_spice=asked.min_spice,
            max_spice=asked.max_spice,
            veg=asked.veg or False,
            jain=asked.jain or False,
            avoid_allergens=asked.avoid_allergens or [],
            sort=asked.sort or "rating",
            limit=50,
        )
        dishes = self._best(db, filters)
        if dishes:
            self.summary = _count(len(dishes), "dish", "dishes")
            return self._list(dishes)
        others = self._best(db, filters.model_copy(update={"names": [], "cuisine": None}))
        self.summary = f"No match, {_count(len(others), 'alternative', 'alternatives').lower()}"
        return (
            f"{self._why_nothing(db, filters)}\nOther dishes that fit this user and the limits:\n{self._list(others)}"
        )

    def _best(self, db: Session, filters: DishFilters) -> list[DishMatch]:
        """The first match for each dish name, so the choices differ."""
        best: dict[str, DishMatch] = {}
        for dish in catalogue.search_dishes(db, self.profile, filters):
            best.setdefault(dish.name, dish)
        return list(best.values())[:MAX_DISHES]

    def _search_restaurants(self, db: Session, asked: SearchRestaurants) -> str:
        filters = RestaurantFilters(
            q=asked.name,
            cuisine=asked.cuisine,
            max_eta=asked.max_minutes,
            open_only=not asked.include_closed,
            sort=asked.sort or "rating",
            limit=MAX_RESTAURANTS,
        )
        lines = [
            f"{r.name} | {r.cuisine} | rated {r.rating} | {'open' if r.is_open else 'CLOSED'}, hours {r.open_hours}"
            f" | {r.distance_km} km | from {r.eta_minutes} min | from ₹{r.price_from}"
            for r in catalogue.search_restaurants(db, self.profile, filters)
        ]
        self.summary = _count(len(lines), "restaurant", "restaurants")
        if lines:
            return "\n".join(lines)
        return _unknown_cuisine(db, asked.cuisine) or f"No restaurant in {self.profile.city} matches."

    def _get_menu(self, db: Session, asked: GetMenu) -> str:
        restaurant = _find_restaurant(db, asked.restaurant, self.profile.city)
        if restaurant is None:
            self.summary = "Restaurant not found"
            return f"There is no restaurant called {asked.restaurant} in {self.profile.city}."
        if not restaurant.is_open:
            self.summary = "Restaurant is closed"
            return f"{restaurant.name} is closed and not taking orders. Its hours are {restaurant.open_hours}."
        filters = DishFilters(restaurant_id=restaurant.id, max_price=asked.max_price, limit=50)
        dishes = catalogue.search_dishes(db, self.profile, filters)
        self.summary = _count(len(dishes), "suitable dish", "suitable dishes")
        if not dishes:
            return f"{restaurant.name} has nothing that fits this user, or it is too far away."
        return f"{len(dishes)} dishes at {restaurant.name} suit this user. The best:\n{self._list(dishes[:MAX_MENU])}"

    def _get_cart(self, db: Session, _: GetCart) -> str:
        current = cart.view(cart.load_cart(db, self.profile), self.profile)
        lines = [
            f"{item.quantity} x {item.name} from {part.restaurant_name}, ₹{item.line_total}"
            for part in current.restaurants
            for item in part.items
        ]
        lines += [f"Just added: {self._line(id_)}" for id_ in self.to_add]
        self.summary = _count(len(lines), "dish", "dishes") if lines else "Cart is empty"
        return "\n".join([*lines, f"Total ₹{current.total + self._added_total()}"]) if lines else "The cart is empty."

    def _add_to_cart(self, db: Session, asked: AddToCart) -> str:
        dish = self.found.get(asked.dish_id)
        if dish is None:
            return f"{asked.dish_id} is not a dish you found for this user. Search for the dish first."
        if dish.id in self.to_add:
            return f"Already added: {self._line(dish.id)}. Don't add it again."
        current = cart.load_cart(db, self.profile)
        if asked.quantity + sum(item.quantity for item in current.items if item.dish_id == dish.id) > MAX_QUANTITY:
            self.summary = "Too many of one dish"
            return f"Not added. A cart holds at most {MAX_QUANTITY} of one dish, counting those already in it."
        self.to_add[dish.id] = asked.quantity
        self.summary = f"{asked.quantity} x {dish.name}"
        total = cart.view(current, self.profile).total + self._added_total()
        return f"Added {self._line(dish.id)}. The cart total is now ₹{total}."

    def _line(self, dish_id: str) -> str:
        dish, quantity = self.found[dish_id], self.to_add[dish_id]
        return f"{quantity} x {dish.name} from {dish.restaurant_name}, ₹{dish.price * quantity}"

    def _added_total(self) -> int:
        return sum(self.found[id_].price * quantity for id_, quantity in self.to_add.items())

    def _list(self, dishes: list[DishMatch]) -> str:
        self.found |= {dish.id: dish for dish in dishes}
        return (
            "\n".join(
                f"[{d.id}] {d.name} | {d.restaurant_name} | ₹{d.price} | {d.eta_minutes} min | spice {d.spice_level}/5"
                f" | rated {d.rating} | {d.veg_type} | contains {', '.join(d.allergens) or 'no listed allergens'}"
                for d in dishes
            )
            or "none"
        )

    def _why_nothing(self, db: Session, filters: DishFilters) -> str:
        """Tell the model what stands in the way, so it can explain instead of guessing."""
        if mistake := _unknown_cuisine(db, filters.cuisine):
            return mistake
        query = select(Dish).join(Dish.restaurant).where(Restaurant.city == self.profile.city)
        if filters.names:
            query = query.where(or_(*(Dish.name.icontains(name, autoescape=True) for name in filters.names)))
        if filters.cuisine:
            query = query.where(func.lower(Restaurant.cuisine) == filters.cuisine.lower())
        reasons: dict[str, str] = {}
        for dish in db.scalars(query):
            blocked = violations(dish, self.profile)
            blocked += [f"contains {a}" for a in dish.allergens if a in filters.avoid_allergens]
            if filters.veg and dish.veg_type != "veg":
                blocked.append("not vegetarian")
            reason = ", ".join(dict.fromkeys(blocked)) or "does not fit the price, time, spice or Jain limits"
            reasons.setdefault(base_name(dish.name), reason)
        if not reasons:
            return f"No restaurant in {self.profile.city} sells a dish with that name, at any price."
        return "Nothing found. " + "; ".join(f"{name}: {reason}" for name, reason in reasons.items())


def _count(number: int, one: str, many: str) -> str:
    return f"{number or 'No'} {one if number == 1 else many} found"


def base_name(name: str) -> str:
    """'Pav Bhaji (Large)' is a Pav Bhaji."""
    return re.sub(r"\s*\(.*\)$", "", name)


def _singular(name: str) -> str:
    """Search matches parts of names, so dropping a final s finds both 'dosa' and 'dosas'."""
    return base_name(name).strip().removesuffix("s")


def _unknown_cuisine(db: Session, cuisine: str | None) -> str | None:
    """'Jain' is not a cuisine here, and searching for it must not look like there is no Jain food."""
    if cuisine is None:
        return None
    known = db.scalars(select(Restaurant.cuisine).distinct().order_by(Restaurant.cuisine)).all()
    if cuisine.lower() in [name.lower() for name in known]:
        return None
    return f"{cuisine} is not a cuisine. Search again without it, or use one of: {', '.join(known)}."


def _find_restaurant(db: Session, name: str, city: str) -> Restaurant | None:
    """An exact name wins, so 'Chaat Hub 1' is not taken for 'Chaat Hub 11'."""
    matches = db.scalars(
        select(Restaurant)
        .where(Restaurant.city == city, Restaurant.name.icontains(name.strip(), autoescape=True))
        .order_by(func.length(Restaurant.name), Restaurant.id)
    )
    return matches.first()
