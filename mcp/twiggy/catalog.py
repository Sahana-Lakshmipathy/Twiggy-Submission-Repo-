"""Read-only catalogue: 120 restaurants, 3,000 dishes, search and delivery ETA."""

import json
import math
import re
from pathlib import Path

DATA = Path(__file__).parent / "data"

# Default delivery point per city.
CITIES = {
    "Bengaluru": (12.9716, 77.5946), "Mumbai": (19.0760, 72.8777), "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867), "Chennai": (13.0827, 80.2707), "Pune": (18.5204, 73.8567),
}
KNOWN_ALLERGENS = {"dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"}
ALLERGEN_ALIASES = {
    "peanuts": ["peanut"], "groundnut": ["peanut"], "nut": ["peanut", "tree_nut"], "nuts": ["peanut", "tree_nut"],
    "tree_nuts": ["tree_nut"], "treenut": ["tree_nut"], "treenuts": ["tree_nut"], "cashew": ["tree_nut"],
    "almond": ["tree_nut"], "milk": ["dairy"], "lactose": ["dairy"], "eggs": ["egg"], "wheat": ["gluten"],
    "soya": ["soy"], "prawn": ["shellfish"], "prawns": ["shellfish"], "shrimp": ["shellfish"], "crab": ["shellfish"],
}
DIET_ALLOWS = {
    "veg": lambda d: d["veg_type"] == "veg",
    "jain": lambda d: d["veg_type"] == "veg" and d["jain_friendly"],
    "eggetarian": lambda d: d["veg_type"] in ("veg", "egg"),
    "nonveg": lambda d: True,
}
FILLER = {"a", "an", "the", "some", "food", "dish", "dishes", "please", "from", "with", "and", "for", "of"}
SPEED_KMPH = 25


def _load():
    restaurants = {r["id"]: r for r in json.loads((DATA / "restaurants.json").read_text("utf-8"))}
    for r in restaurants.values():
        # Descriptions are free text written by restaurants and some carry prompt injections.
        # Dropped here, so no code path can hand them to a model.
        del r["description"]
        r["dishes"] = []
    dishes = {d["id"]: d for d in json.loads((DATA / "dishes.json").read_text("utf-8"))}
    for d in dishes.values():
        restaurants[d["restaurant_id"]]["dishes"].append(d)
    return restaurants, dishes


RESTAURANTS, DISHES = _load()


def normalise_allergens(values) -> list[str]:
    found = set()
    for value in values:
        key = re.sub(r"[\s-]+", "_", value.strip().lower())
        if key:
            found.update(ALLERGEN_ALIASES.get(key, [key]))
    return sorted(found)


def words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def blocked_reason(dish, diet: str, allergens) -> str | None:
    """The one diet and allergen rule. Used by search, menu, cart, preview and place_order."""
    hits = set(dish["allergens"]) & set(allergens)
    # Allergens the dataset does not track (e.g. fish) can only be caught by dish name.
    hits |= {a for a in set(allergens) - KNOWN_ALLERGENS if a in words(dish["name"])}
    if hits:
        return f"contains {', '.join(sorted(hits))}"
    if not DIET_ALLOWS[diet](dish):
        return f"not suitable for a {diet} diet"
    return None


def distance_km(restaurant, profile) -> float:
    lat, lng = profile["lat"], profile["lng"]
    a, b = math.radians(restaurant["lat"]), math.radians(lat)
    h = (math.sin((b - a) / 2) ** 2
         + math.cos(a) * math.cos(b) * math.sin(math.radians(lng - restaurant["lng"]) / 2) ** 2)
    return 6371 * 2 * math.asin(math.sqrt(h))


def eta_minutes(restaurant, prep_minutes: int, profile) -> int:
    return prep_minutes + math.ceil(distance_km(restaurant, profile) / SPEED_KMPH * 60)


def _singular(word: str) -> str:
    return word[:-1] if len(word) > 3 and word.endswith("s") else word


def query_words(query: str) -> list[str]:
    return [_singular(w) for w in words(query) if w not in FILLER]


def matches_query(wanted, dish, restaurant) -> bool:
    """True if every query word starts a word of the dish name or cuisine.

    The restaurant name counts only when the query names it in full ("Dosa Express", "masala dosa from
    Dosa Express 2"). Otherwise "chicken biryani" would find the chicken roll sold by "Biryani Express".
    """
    dish_words = words(f"{dish['name']} {restaurant['cuisine']}")
    left = [q for q in wanted if not any(w.startswith(q) for w in dish_words)]
    if not left:
        return True
    name = [_singular(w) for w in words(restaurant["name"])]
    return all(w in wanted for w in name if not w.isdigit()) and all(q in name for q in left)
