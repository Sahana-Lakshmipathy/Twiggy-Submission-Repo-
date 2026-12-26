from typing import Annotated, Literal, Self

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator

from app.delivery.service import CITY_CENTRES

Diet = Literal["veg", "jain", "eggetarian", "nonveg"]

ALLERGENS = {"dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"}
ALLERGEN_ALIASES = {
    "peanuts": {"peanut"},
    "nut": {"peanut", "tree_nut"},
    "nuts": {"peanut", "tree_nut"},
    "tree_nuts": {"tree_nut"},
    "eggs": {"egg"},
    "milk": {"dairy"},
    "lactose": {"dairy"},
    "wheat": {"gluten"},
    "soya": {"soy"},
    "prawn": {"shellfish"},
    "prawns": {"shellfish"},
    "shrimp": {"shellfish"},
}
CITY_ALIASES = {"bangalore": "Bengaluru", "new delhi": "Delhi", "bombay": "Mumbai", "madras": "Chennai"}


def normalise_allergens(values: object) -> object:
    """Map common names to dataset names. Unknown ones are refused: we could not guard against them."""
    if not isinstance(values, list) or not all(isinstance(v, str) for v in values):
        return values
    found: set[str] = set()
    for value in values:
        key = value.strip().lower().replace(" ", "_").replace("-", "_")
        matches = ALLERGEN_ALIASES.get(key) or ({key} & ALLERGENS)
        if not matches:
            raise ValueError(f"unknown allergen; use {', '.join(sorted(ALLERGENS))}")
        found |= matches
    return sorted(found)


Allergens = Annotated[list[str], BeforeValidator(normalise_allergens)]


def normalise_city(value: object) -> object:
    if not isinstance(value, str):
        return value
    name = value.strip().lower()
    city = CITY_ALIASES.get(name, name.title())
    if city not in CITY_CENTRES:
        raise ValueError(f"Twiggy delivers in {', '.join(CITY_CENTRES)}")
    return city


class Preferences(BaseModel):
    """The part of a profile the evaluation contract sends."""

    diet: Diet
    allergens: Allergens = Field([], max_length=20)
    city: Annotated[str, BeforeValidator(normalise_city)]
    budget: int | None = Field(None, gt=0, le=100_000, description="Default budget per order, in rupees")


class ProfileIn(Preferences):
    """A full profile. Without coordinates, delivery goes to the city centre."""

    model_config = ConfigDict(str_strip_whitespace=True)

    address: str | None = Field(None, min_length=1, max_length=200)
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)

    @model_validator(mode="after")
    def fill_location(self) -> Self:
        if (self.lat is None) != (self.lng is None):
            raise ValueError("send lat and lng together")
        if self.lat is None:
            self.lat, self.lng = CITY_CENTRES[self.city]
            self.address = self.address or f"{self.city} city centre"
        self.address = self.address or f"Pinned spot in {self.city}"
        return self


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    username: str
    diet: Diet
    allergens: list[str]
    city: str
    address: str
    lat: float
    lng: float
    budget: int | None
