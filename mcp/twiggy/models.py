"""Typed inputs and outputs. These become the JSON schemas MCP clients see."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from .catalog import CITIES, normalise_allergens

Allergen = Literal["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"]
Diet = Literal["veg", "jain", "eggetarian", "nonveg"]
Cuisine = Literal["Biryani", "Chinese", "Desserts", "Healthy", "North Indian", "Seafood", "South Indian", "Street Food"]
Status = Literal["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]


class Profile(BaseModel):
    """Read by every guardrail. No MCP tool can change it."""

    diet: Diet
    allergens: list[str] = Field([], max_length=30)
    city: str = "Bengaluru"
    budget: int = Field(500, gt=0)
    address: str | None = Field(None, max_length=200)
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)

    @model_validator(mode="before")
    @classmethod
    def _null_means_default(cls, data):
        return {k: v for k, v in data.items() if v is not None} if isinstance(data, dict) else data

    @field_validator("diet", mode="before")
    @classmethod
    def _diet(cls, value):
        key = str(value).lower().replace("-", "").replace("_", "").replace(" ", "")
        return {"vegetarian": "veg", "nonvegetarian": "nonveg", "egg": "eggetarian"}.get(key, key)

    @field_validator("allergens")
    @classmethod
    def _allergens(cls, value):
        return normalise_allergens(value)

    @field_validator("city")
    @classmethod
    def _city(cls, value):
        key = value.strip().lower()
        key = {"bangalore": "bengaluru", "bombay": "mumbai", "new delhi": "delhi", "madras": "chennai"}.get(key, key)
        for city in CITIES:
            if city.lower() == key:
                return city
        raise ValueError(f"Twiggy serves {', '.join(CITIES)}")

    @model_validator(mode="after")
    def _location(self):
        # No coordinates given: measure from the city centre.
        if self.lat is None or self.lng is None:
            self.lat, self.lng = CITIES[self.city]
        self.address = self.address or f"City centre, {self.city}"
        return self


class Credentials(BaseModel):
    email: str = Field(max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=200)

    @field_validator("email")
    @classmethod
    def _email(cls, value):
        return value.lower()


class SignUp(Credentials):
    profile: Profile


class SearchQuery(BaseModel):
    """GET /api/restaurants. The MCP tool search_restaurants takes the same filters."""

    query: str | None = Field(None, max_length=200)
    cuisine: Cuisine | None = None
    diet: Diet | None = None
    exclude_allergens: list[Allergen] = []
    max_price: int | None = Field(None, gt=0)
    min_rating: float | None = Field(None, ge=0, le=5)
    max_eta_minutes: int | None = Field(None, gt=0)
    min_spice: int | None = Field(None, ge=0, le=5)
    max_spice: int | None = Field(None, ge=0, le=5)
    include_closed: bool = False
    sort_by: Literal["rating", "price", "eta"] = "rating"
    limit: int = Field(5, ge=1, le=20)


class Dish(BaseModel):
    dish_id: str
    name: str
    price: int = Field(description="Rupees")
    veg_type: Literal["veg", "egg", "nonveg"]
    jain_friendly: bool
    spice_level: int = Field(description="0 (none) to 5 (hottest)")
    allergens: list[str]
    rating: float
    eta_minutes: int | None = Field(description="Prep plus travel time. Null if the restaurant is in another city.")


class MenuDish(Dish):
    can_order: bool
    blocked_reason: str | None = Field(None, description="Why this user cannot order the dish")


class Restaurant(BaseModel):
    restaurant_id: str
    name: str
    city: str
    cuisine: str
    rating: float
    price_band: int = Field(description="1 (cheapest) to 4")
    is_open: bool
    open_hours: str


class RestaurantMatch(Restaurant):
    distance_km: float
    matching_dish_count: int
    dishes: list[Dish] = Field(description="The best matching dishes, up to 5")


class SearchResult(BaseModel):
    restaurants: list[RestaurantMatch]
    total_restaurants: int = Field(description="Matches before the limit was applied")
    max_price_applied: int
    notes: list[str] = Field(description="What was left out and why")


class Menu(BaseModel):
    restaurant: Restaurant
    dishes: list[MenuDish]


class CartLine(BaseModel):
    dish_id: str
    name: str
    quantity: int
    unit_price: int
    line_total: int


class Cart(BaseModel):
    restaurant_id: str | None = None
    restaurant_name: str | None = None
    items: list[CartLine] = []
    total: int = Field(0, description="Rupees")
    budget: int
    over_budget: bool = False
    eta_minutes: int | None = None


class Preview(Cart):
    confirmation_id: str
    expires_in_seconds: int
    delivery_address: str
    second_confirmation_required: bool = Field(description="True above 2000 rupees: place_order will ask once more")
    warnings: list[str]


class StatusChange(BaseModel):
    status: Status
    at: str = Field(description="ISO 8601, UTC")


class Order(BaseModel):
    order_id: str
    status: Status
    restaurant_name: str
    items: list[CartLine]
    total: int
    delivery_address: str
    minutes_to_delivery: int | None = Field(description="Null once delivered or cancelled")
    can_cancel: bool
    history: list[StatusChange]
