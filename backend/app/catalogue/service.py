from itertools import groupby

from sqlalchemy import func, not_, or_, select
from sqlalchemy.orm import Session, contains_eager

from app.catalogue.models import Dish, Restaurant
from app.catalogue.schemas import (
    DishFilters,
    DishMatch,
    DishOut,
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


def search_dishes(db: Session, profile: Profile, filters: DishFilters) -> list[DishMatch]:
    clauses = dishes_matching(filters.q)
    if filters.names:
        clauses.append(or_(*(Dish.name.icontains(name, autoescape=True) for name in filters.names)))
    if filters.avoid_allergens:
        clauses.append(not_(Dish.allergens.overlap(filters.avoid_allergens)))
    if filters.jain:
        clauses.append(Dish.jain_friendly)
    if filters.min_rating is not None:
        clauses.append(Dish.rating >= filters.min_rating)
    if filters.min_spice is not None:
        clauses.append(Dish.spice_level >= filters.min_spice)
    if filters.max_spice is not None:
        clauses.append(Dish.spice_level <= filters.max_spice)
    if filters.restaurant_id is not None:
        clauses.append(Dish.restaurant_id == filters.restaurant_id)
    matches = _dish_matches(db, profile, filters, clauses)
    order = {
        "rating": lambda m: (-m.rating, m.price, m.id),
        "price": lambda m: (m.price, -m.rating, m.id),
        "eta": lambda m: (m.eta_minutes, -m.rating, m.id),
    }
    return sorted(matches, key=order[filters.sort])[filters.offset :][: filters.limit]


def suitable_dishes(db: Session, profile: Profile, ids: list[str]) -> list[DishMatch]:
    """Those of the given dishes that this user can order now, in the given order."""
    matches = {match.id: match for match in _dish_matches(db, profile, DishFilters(), [Dish.id.in_(ids)])}
    return [matches[id_] for id_ in dict.fromkeys(ids) if id_ in matches]


def _dish_matches(db: Session, profile: Profile, filters: DishFilters, clauses: list) -> list[DishMatch]:
    return [
        DishMatch(
            **DishOut.model_validate(dish).model_dump(),
            restaurant_name=dish.restaurant.name,
            is_open=dish.restaurant.is_open,
            eta_minutes=eta,
        )
        for dish, _, eta in _suitable_dishes(db, profile, filters, clauses)
    ]


def search_restaurants(db: Session, profile: Profile, filters: RestaurantFilters) -> list[RestaurantMatch]:
    """Restaurants with at least one dish this user can eat that also fits the filters."""
    clauses = restaurants_matching(filters.q)
    if filters.min_rating is not None:
        clauses.append(Restaurant.rating >= filters.min_rating)
    matches = []
    rows = _suitable_dishes(db, profile, filters, clauses)
    for _, group in groupby(rows, key=lambda row: row[0].restaurant_id):
        dishes, distances, etas = zip(*group, strict=True)
        matches.append(
            RestaurantMatch(
                **RestaurantOut.model_validate(dishes[0].restaurant).model_dump(),
                distance_km=round(distances[0], 1),
                eta_minutes=min(etas),
                price_from=min(d.price for d in dishes),
                suitable_dishes=len(dishes),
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
    menu = [
        MenuDish(**DishOut.model_validate(dish).model_dump(), blocked_by=violations(dish, profile)) for dish in dishes
    ]
    return MenuOut(
        restaurant=RestaurantOut.model_validate(restaurant),
        in_range=can_deliver(distance_km(profile.lat, profile.lng, restaurant.lat, restaurant.lng)),
        dishes=[dish for dish in menu if include_blocked or not dish.blocked_by],
    )


def _suitable_dishes(
    db: Session, profile: Profile, filters: RestaurantFilters, clauses: list
) -> list[tuple[Dish, float, int]]:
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
    if filters.max_price is not None:
        query = query.where(Dish.price <= filters.max_price)

    rows = []
    for dish in db.scalars(query):
        km = distance_km(profile.lat, profile.lng, dish.restaurant.lat, dish.restaurant.lng)
        eta = eta_minutes(dish.prep_minutes, km)
        if can_deliver(km) and (filters.max_eta is None or eta <= filters.max_eta):
            rows.append((dish, km, eta))
    return rows
