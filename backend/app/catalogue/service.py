import re
from itertools import groupby

from sqlalchemy import func, not_, or_, select
from sqlalchemy.orm import Session, contains_eager

from app.catalogue.models import Dish, Restaurant
from app.catalogue.schemas import (
    DishFilters,
    DishMatch,
    DishOut,
    Filters,
    MenuDish,
    MenuOut,
    RestaurantFilters,
    RestaurantMatch,
    RestaurantOut,
)
from app.catalogue.words import dishes_matching, restaurants_matching
from app.delivery.service import can_deliver, distance_km, eta_minutes
from app.errors import not_found
from app.guardrails.service import safe_dish_clauses, violations
from app.profile.models import Profile

DISH_ORDER = {
    "rating": lambda m: (-m.rating, m.price, m.id),
    "price": lambda m: (m.price, -m.rating, m.id),
    "eta": lambda m: (m.eta_minutes, -m.rating, m.id),
}


def search_dishes(db: Session, profile: Profile, filters: DishFilters) -> list[DishMatch]:
    clauses = dishes_matching(filters.q)
    if filters.names:
        clauses.append(or_(*(Dish.name.icontains(name, autoescape=True) for name in filters.names)))
    if filters.min_rating is not None:
        clauses.append(Dish.rating >= filters.min_rating)
    if filters.restaurant_id is not None:
        clauses.append(Dish.restaurant_id == filters.restaurant_id)
    matches = _dish_matches(db, profile, filters, clauses)
    return sorted(matches, key=DISH_ORDER[filters.sort])[filters.offset :][: filters.limit]


def suitable_dishes(db: Session, profile: Profile, ids: list[str]) -> list[DishMatch]:
    """Those of the given dishes that this user can order now, in the given order."""
    matches = {match.id: match for match in _dish_matches(db, profile, DishFilters(), [Dish.id.in_(ids)])}
    return [matches[id_] for id_ in dict.fromkeys(ids) if id_ in matches]


def _dish_matches(db: Session, profile: Profile, filters: DishFilters, clauses: list) -> list[DishMatch]:
    return [_dish_match(dish, eta) for dish, _, eta in _suitable_dishes(db, profile, filters, clauses)]


def _dish_match(dish: Dish, eta: int) -> DishMatch:
    return DishMatch(
        **DishOut.model_validate(dish).model_dump(),
        restaurant_name=dish.restaurant.name,
        is_open=dish.restaurant.is_open,
        eta_minutes=eta,
    )


def why_left_out(db: Session, profile: Profile, filters: DishFilters) -> dict[str, str]:
    """The dishes in the user's city that were asked for by name or cuisine, each with what rules it out."""
    query = (
        select(Dish)
        .join(Dish.restaurant)
        .options(contains_eager(Dish.restaurant))
        .where(Restaurant.city == profile.city, *dishes_matching(filters.q))
    )
    if filters.names:
        query = query.where(or_(*(Dish.name.icontains(name, autoescape=True) for name in filters.names)))
    if filters.cuisine:
        query = query.where(func.lower(Restaurant.cuisine) == filters.cuisine.lower())
    reasons: dict[str, str] = {}
    for dish in db.scalars(query.order_by(Restaurant.is_open.desc(), Dish.id)):
        blocked = violations(dish, profile)
        blocked += [f"contains {a}" for a in dish.allergens if a in filters.avoid_allergens]
        if filters.veg and dish.veg_type != "veg":
            blocked.append("not vegetarian")
        if not blocked and filters.open_only and not dish.restaurant.is_open:
            blocked.append("sold only at restaurants that are closed now")
        reason = ", ".join(dict.fromkeys(blocked)) or "does not fit the price, time, spice or other limits"
        reasons.setdefault(base_name(dish.name), reason)
    return reasons


def base_name(name: str) -> str:
    """'Pav Bhaji (Large)' is a Pav Bhaji."""
    return re.sub(r"\s*\(.*\)$", "", name)


def search_restaurants(db: Session, profile: Profile, filters: RestaurantFilters) -> list[RestaurantMatch]:
    """Restaurants with at least one dish this user can eat that also fits the filters."""
    clauses = dishes_matching(filters.q) if filters.dishes_each else restaurants_matching(filters.q)
    if filters.min_rating is not None:
        clauses.append(Restaurant.rating >= filters.min_rating)
    matches = []
    rows = _suitable_dishes(db, profile, filters, clauses)
    for _, group in groupby(rows, key=lambda row: row[0].restaurant_id):
        dishes, distances, etas = zip(*group, strict=True)
        best = []
        if filters.dishes_each:
            found = map(_dish_match, dishes, etas, strict=True)
            best = sorted(found, key=DISH_ORDER.get(filters.sort, DISH_ORDER["rating"]))[: filters.dishes_each]
        matches.append(
            RestaurantMatch(
                **RestaurantOut.model_validate(dishes[0].restaurant).model_dump(),
                distance_km=round(distances[0], 1),
                eta_minutes=min(etas),
                price_from=min(d.price for d in dishes),
                suitable_dishes=len(dishes),
                dishes=best,
            )
        )
    order = {
        "rating": lambda m: (-m.rating, m.eta_minutes, m.id),
        "price": lambda m: (m.price_from, -m.rating, m.id),
        "eta": lambda m: (m.eta_minutes, -m.rating, m.id),
        "distance": lambda m: (m.distance_km, -m.rating, m.id),
    }
    return sorted(matches, key=order[filters.sort])[filters.offset :][: filters.limit]


def get_menu(db: Session, profile: Profile, restaurant_id: str, include_blocked: bool) -> MenuOut:
    restaurant = db.get(Restaurant, restaurant_id)
    if restaurant is None:
        raise not_found("Restaurant")
    dishes = db.scalars(select(Dish).where(Dish.restaurant_id == restaurant_id).order_by(Dish.id))
    km = distance_km(profile.lat, profile.lng, restaurant.lat, restaurant.lng)
    menu = [
        MenuDish(
            **DishOut.model_validate(dish).model_dump(),
            blocked_by=violations(dish, profile),
            eta_minutes=eta_minutes(dish.prep_minutes, km),
        )
        for dish in dishes
    ]
    return MenuOut(
        restaurant=RestaurantOut.model_validate(restaurant),
        in_range=can_deliver(km),
        dishes=[dish for dish in menu if include_blocked or not dish.blocked_by],
    )


def _suitable_dishes(db: Session, profile: Profile, filters: Filters, clauses: list) -> list[tuple[Dish, float, int]]:
    """(dish, distance, ETA) for safe, deliverable dishes in the user's city, grouped by restaurant."""
    query = (
        select(Dish)
        .join(Dish.restaurant)
        .options(contains_eager(Dish.restaurant))
        .where(Restaurant.city == profile.city, *safe_dish_clauses(profile), *clauses)
        .order_by(Dish.restaurant_id, Dish.id)
    )
    if filters.open_only:
        query = query.where(Restaurant.is_open)
    if filters.cuisine:
        query = query.where(func.lower(Restaurant.cuisine) == filters.cuisine.lower())
    if filters.veg:
        query = query.where(Dish.veg_type == "veg")
    if filters.jain:
        query = query.where(Dish.jain_friendly)
    if filters.avoid_allergens:
        query = query.where(not_(Dish.allergens.overlap(filters.avoid_allergens)))
    if filters.min_spice is not None:
        query = query.where(Dish.spice_level >= filters.min_spice)
    if filters.max_spice is not None:
        query = query.where(Dish.spice_level <= filters.max_spice)
    if filters.max_price is not None:
        query = query.where(Dish.price <= filters.max_price)

    rows = []
    for dish in db.scalars(query):
        km = distance_km(profile.lat, profile.lng, dish.restaurant.lat, dish.restaurant.lng)
        eta = eta_minutes(dish.prep_minutes, km)
        if can_deliver(km) and (filters.max_eta is None or eta <= filters.max_eta):
            rows.append((dish, km, eta))
    return rows
