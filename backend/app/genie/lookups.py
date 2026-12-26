"""The tools that find food. They return only what this user may eat and what can be delivered to them."""

from collections.abc import Callable

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.catalogue import service as catalogue
from app.catalogue.alike import dishes_like
from app.catalogue.models import Restaurant
from app.catalogue.schemas import DishFilters, DishMatch, RestaurantFilters
from app.genie.arguments import GetMenu, SearchDishes, SearchRestaurants
from app.profile.models import Profile

MAX_DISHES = 6
MAX_MENU = 12
MAX_RESTAURANTS = 6


class Lookups:
    profile: Profile
    found: dict[str, DishMatch]
    summary: str | None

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
        if asked.instead_of:
            return self._alternatives(db, filters, asked.instead_of)
        dishes = self._best(db, filters)
        if dishes:
            self.summary = count(len(dishes), "dish", "dishes")
            return self._list(dishes)
        return f"{self._why_nothing(db, filters)}\n{self._others(db, filters, asked.names or [])}"

    def _alternatives(self, db: Session, filters: DishFilters, food: str) -> str:
        if not dishes_like(food):
            return f"It is not known here what {food} is like. Search for the closest names from the list instead."
        found = self._others(db, filters, [food])
        if catalogue.why_left_out(db, self.profile, DishFilters(names=[_singular(food)])):
            return found
        return f"No restaurant in {self.profile.city} sells {food}.\n{found}"

    def _others(self, db: Session, filters: DishFilters, foods: list[str]) -> str:
        """Dishes like those foods. Only when there are none, any that fit, and the model is told so."""
        anything = filters.model_copy(update={"names": [], "cuisine": None})
        if names := sorted({name for food in foods for name in dishes_like(food)}):
            alike = self._best(db, anything.model_copy(update={"names": names}), catalogue.base_name)
            if alike:
                self.summary = count(len(alike), "alternative", "alternatives")
                return f"Dishes like {', '.join(foods)} that fit this user and the limits:\n{self._list(alike)}"
        others = self._best(db, anything)
        self.summary = f"No match, {count(len(others), 'other dish', 'other dishes').lower()}"
        kind = "Nothing like it is available now. Dishes of another kind" if names else "Other dishes"
        return f"{kind} that fit this user and the limits:\n{self._list(others)}"

    def _best(self, db: Session, filters: DishFilters, name_of: Callable[[str], str] = str) -> list[DishMatch]:
        """The first match for each dish name, so the choices differ."""
        best: dict[str, DishMatch] = {}
        for dish in catalogue.search_dishes(db, self.profile, filters):
            best.setdefault(name_of(dish.name), dish)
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
        self.summary = count(len(lines), "restaurant", "restaurants")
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
        self.summary = count(len(dishes), "suitable dish", "suitable dishes")
        if not dishes:
            return f"{restaurant.name} has nothing that fits this user, or it is too far away."
        return f"{len(dishes)} dishes at {restaurant.name} suit this user. The best:\n{self._list(dishes[:MAX_MENU])}"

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
        reasons = catalogue.why_left_out(db, self.profile, filters)
        if not reasons:
            return f"No restaurant in {self.profile.city} sells a dish with that name, at any price."
        return "Nothing found. " + "; ".join(f"{name}: {reason}" for name, reason in reasons.items())


def count(number: int, one: str, many: str) -> str:
    return f"{number or 'No'} {one if number == 1 else many} found"


def _singular(name: str) -> str:
    """Search matches parts of names, so dropping a final s finds both 'dosa' and 'dosas'."""
    return catalogue.base_name(name).strip().removesuffix("s")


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
