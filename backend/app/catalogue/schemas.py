from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.profile.schemas import Allergens

Limit = Annotated[int, Field(ge=1, le=50)]


class RestaurantFilters(BaseModel):
    model_config = ConfigDict(extra="forbid")

    q: str | None = Field(None, max_length=100, description="Words in the restaurant name")
    cuisine: str | None = Field(None, max_length=32)
    veg: bool = Field(False, description="Only count vegetarian dishes")
    max_price: int | None = Field(None, ge=0, description="Has a suitable dish at or under this price")
    min_rating: float | None = Field(None, ge=0, le=5)
    max_eta: int | None = Field(None, ge=0, description="Minutes, prep plus travel")
    open_only: bool = True
    sort: Literal["rating", "price", "eta", "distance"] = "rating"
    limit: Limit = 10
    offset: int = Field(0, ge=0, le=10_000, description="How many results to skip")


class DishFilters(RestaurantFilters):
    q: str | None = Field(None, max_length=100, description="Words in the dish name")
    names: list[str] = Field([], max_length=12, description="Dish names or parts of them; any one may match")
    avoid_allergens: Allergens = Field([], description="On top of the ones in the profile")
    jain: bool = Field(False, description="Only Jain-friendly dishes")
    max_price: int | None = Field(None, ge=0)
    min_spice: int | None = Field(None, ge=0, le=5)
    max_spice: int | None = Field(None, ge=0, le=5)
    restaurant_id: str | None = Field(None, max_length=8)
    sort: Literal["rating", "price", "eta"] = "rating"


class RestaurantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    city: str
    cuisine: str
    description: str
    rating: float
    open_hours: str
    is_open: bool
    price_band: int


class RestaurantMatch(RestaurantOut):
    distance_km: float
    eta_minutes: int = Field(description="For its fastest suitable dish")
    price_from: int
    suitable_dishes: int


class DishOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    restaurant_id: str
    name: str
    veg_type: Literal["veg", "egg", "nonveg"]
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float


class DishMatch(DishOut):
    restaurant_name: str
    is_open: bool
    eta_minutes: int


class MenuDish(DishOut):
    blocked_by: list[str] = Field(description="Why this user cannot order it; empty when they can")


class MenuOut(BaseModel):
    restaurant: RestaurantOut
    in_range: bool = Field(description="Whether it delivers to this user's address")
    dishes: list[MenuDish]
