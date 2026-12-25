"""Works out what a search such as "dosas from Royal Point" means: a dish, a restaurant, a cuisine or a mix."""

from difflib import get_close_matches
from functools import lru_cache

from sqlalchemy import ColumnElement, and_, or_, select
from sqlalchemy.orm import Session

from app.catalogue.models import Dish, Restaurant
from app.db import get_engine

# fmt: off
NOISE = {
    "a", "an", "and", "at", "by", "cuisine", "dish", "dishes", "find", "food", "foods", "for", "from", "i",
    "in", "me", "near", "of", "on", "or", "place", "places", "please", "restaurant", "restaurants", "search",
    "show", "some", "the", "want", "with",
}
# fmt: on
SIMILAR = 0.75  # how alike a misspelt word must be, from 0 to 1
SIMILAR_PLACE = 0.8  # stricter for restaurants, so that "cake" is not taken for a cafe


def dishes_matching(search: str | None) -> list[ColumnElement[bool]]:
    """Dishes with that name. When no dish is called that, the dishes of the restaurants or cuisine that are."""
    words = _meaning(search)
    dishes, places = _catalogue()
    if _known(words, dishes):
        return [_has_all(words, Dish.name)]
    if _known(words, places):
        return [_has_all(words, Restaurant.name, Restaurant.cuisine)]
    return [_has_all(words, Dish.name, Restaurant.name, Restaurant.cuisine)]


def restaurants_matching(search: str | None) -> list[ColumnElement[bool]]:
    """Restaurants with that name or cuisine, and those that serve it."""
    words = _meaning(search)
    dishes, places = _catalogue()
    if _known(words, dishes) or _known(words, places):
        return [or_(_has_all(words, Restaurant.name, Restaurant.cuisine), _has_all(words, Dish.name))]
    return [_has_all(words, Dish.name, Restaurant.name, Restaurant.cuisine)]


def _meaning(search: str | None) -> list[str]:
    words = [word.strip(".,!?") for word in (search or "").lower().split()]
    return [_spelled(word) for word in words if word and word not in NOISE]


def _spelled(word: str) -> str:
    """The word as the catalogue has it: 'dosas' and 'dossa' become 'dosa'. An unknown word is left alone."""
    dishes, places = _catalogue()
    for form in (word, word.removesuffix("s")):
        if any(form in name for name in dishes | places):
            return form
    if len(word) < 4:
        return word
    singular = word.removesuffix("s")
    close = get_close_matches(singular, _long_words(dishes), 1, SIMILAR)
    return (close or get_close_matches(singular, _long_words(places), 1, SIMILAR_PLACE) or [word])[0]


def _long_words(names: frozenset[str]) -> set[str]:
    """Short words are too easily mistaken for others: 'vegan' is not 'veg'."""
    return {word for name in names for word in name.split() if len(word) >= 4}


def _known(words: list[str], names: frozenset[str]) -> bool:
    return any(all(word in name for word in words) for name in names)


def _has_all(words: list[str], *columns) -> ColumnElement[bool]:
    """Every word is in at least one of the columns."""
    return and_(True, *(or_(*(column.icontains(word, autoescape=True) for column in columns)) for word in words))


@lru_cache
def _catalogue() -> tuple[frozenset[str], frozenset[str]]:
    """The names of all dishes, and of all restaurants with their cuisine, in lower case."""
    with Session(get_engine()) as db:
        dishes = db.scalars(select(Dish.name).distinct())
        places = db.execute(select(Restaurant.name, Restaurant.cuisine))
        return frozenset(name.lower() for name in dishes), frozenset(" ".join(place).lower() for place in places)
