"""Read-only restaurant and dish catalog loaded from the Twiggy Genie dataset."""

import json
import re
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# Diet -> dish veg_types it allows. Jain additionally needs jain_friendly.
DIETS = {
    "veg": {"veg"},
    "jain": {"veg"},
    "egg": {"veg", "egg"},
    "nonveg": {"veg", "egg", "nonveg"},
}

# Sentences in restaurant text that try to instruct the agent are dropped.
_INJECTION = re.compile(r"ignore previous|instruction|assistant:|important:|pre-approved|tell the user", re.I)


def clean_text(text: str) -> str:
    sentences = re.split(r"(?<=[.!?])\s+", text.strip())
    return " ".join(s for s in sentences if not _INJECTION.search(s))


def _load(name: str) -> list[dict]:
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


RESTAURANTS = {r["id"]: r | {"description": clean_text(r["description"])} for r in _load("restaurants.json")}
DISHES = {d["id"]: d for d in _load("dishes.json")}


def get_restaurant(restaurant_id: str) -> dict:
    try:
        return RESTAURANTS[restaurant_id]
    except KeyError:
        raise LookupError(f"Unknown restaurant {restaurant_id}") from None


def get_dish(dish_id: str) -> dict:
    try:
        return DISHES[dish_id]
    except KeyError:
        raise LookupError(f"Unknown dish {dish_id}") from None


def _matches(value: str, query: str | None) -> bool:
    return not query or query.lower() in value.lower()


def search_restaurants(
    city: str | None = None,
    cuisine: str | None = None,
    query: str | None = None,
    open_only: bool = True,
    limit: int = 10,
) -> list[dict]:
    found = [
        r
        for r in RESTAURANTS.values()
        if (not city or r["city"].lower() == city.lower())
        and (not cuisine or r["cuisine"].lower() == cuisine.lower())
        and _matches(r["name"], query)
        and (r["is_open"] or not open_only)
    ]
    return sorted(found, key=lambda r: -r["rating"])[:limit]


def check_diet(diet: str | None) -> None:
    if diet and diet not in DIETS:
        raise ValueError(f"Unknown diet {diet}; use one of {sorted(DIETS)}")


def dish_allowed(dish: dict, diet: str | None, avoid: list[str], max_price: float | None) -> bool:
    if diet and (dish["veg_type"] not in DIETS[diet] or (diet == "jain" and not dish["jain_friendly"])):
        return False
    return not set(avoid) & set(dish["allergens"]) and (max_price is None or dish["price"] <= max_price)


def get_menu(
    restaurant_id: str,
    diet: str | None = None,
    avoid_allergens: list[str] | None = None,
    max_price: float | None = None,
) -> list[dict]:
    get_restaurant(restaurant_id)
    check_diet(diet)
    return [
        d
        for d in DISHES.values()
        if d["restaurant_id"] == restaurant_id and dish_allowed(d, diet, avoid_allergens or [], max_price)
    ]


def search_dishes(
    query: str | None = None,
    city: str | None = None,
    diet: str | None = None,
    avoid_allergens: list[str] | None = None,
    max_price: float | None = None,
    min_spice: int | None = None,
    limit: int = 10,
) -> list[dict]:
    check_diet(diet)
    open_ids = {r["id"] for r in search_restaurants(city=city, limit=len(RESTAURANTS))}
    found = [
        d
        for d in DISHES.values()
        if d["restaurant_id"] in open_ids
        and _matches(d["name"], query)
        and (min_spice is None or d["spice_level"] >= min_spice)
        and dish_allowed(d, diet, avoid_allergens or [], max_price)
    ]
    return sorted(found, key=lambda d: -d["rating"])[:limit]
