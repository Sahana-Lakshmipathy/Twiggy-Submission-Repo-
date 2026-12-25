"""Typed outputs. They become the JSON schemas MCP clients see.

They keep only the backend's fields that an assistant needs. Restaurant descriptions are not among them, because some
carry prompt injections.
"""

from typing import Literal

from pydantic import BaseModel, Field

Allergen = Literal["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"]
City = Literal["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]
Cuisine = Literal["Biryani", "Chinese", "Desserts", "Healthy", "North Indian", "Seafood", "South Indian", "Street Food"]
Status = Literal["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]


class Dish(BaseModel):
    id: str
    name: str
    price: int = Field(description="Rupees")
    veg_type: Literal["veg", "egg", "nonveg"]
    jain_friendly: bool
    spice_level: int = Field(description="0 (none) to 5 (hottest)")
    allergens: list[str]
    rating: float
    eta_minutes: int = Field(description="Prep plus travel time")


class MenuDish(Dish):
    blocked_by: list[str] = Field(description="Why this user cannot order the dish. Empty when they can.")


class Restaurant(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    rating: float
    price_band: int = Field(description="1 (cheapest) to 4")
    is_open: bool
    open_hours: str


class RestaurantMatch(Restaurant):
    distance_km: float
    suitable_dishes: int = Field(description="How many of its dishes match")
    dishes: list[Dish] = Field(description="The best matching dishes, up to 5")


class SearchResult(BaseModel):
    restaurants: list[RestaurantMatch]
    left_out: dict[str, str] = Field(description="When nothing was found: dishes that were asked for, and why not")


class Menu(BaseModel):
    restaurant: Restaurant
    in_range: bool = Field(description="Whether it delivers to this user's address")
    dishes: list[MenuDish]


class CartLine(BaseModel):
    dish_id: str
    name: str
    quantity: int
    unit_price: int
    line_total: int


class RestaurantLines(BaseModel):
    """One restaurant's part of the cart."""

    restaurant_id: str
    restaurant_name: str
    items: list[CartLine]
    total: int


class Cart(BaseModel):
    restaurants: list[RestaurantLines]
    total: int = Field(description="Rupees")
    budget: int | None
    over_budget: bool


class Delivery(RestaurantLines):
    eta_minutes: int


class Preview(BaseModel):
    deliveries: list[Delivery] = Field(description="One per restaurant. Each becomes its own order.")
    total: int = Field(description="Rupees, for all deliveries together")
    address: str
    second_yes_for: list[str] = Field(description="Why place_order will ask for a second yes. Usually empty.")
    confirmation_id: str
    expires_at: str


class StatusChange(BaseModel):
    status: Status
    at: str = Field(description="ISO 8601, UTC")


class Order(BaseModel):
    id: str
    status: Status
    restaurant_name: str
    items: list[CartLine]
    total: int
    address: str
    eta_minutes: int = Field(description="Delivery time from when it was placed")
    placed_at: str
    events: list[StatusChange]


class Orders(BaseModel):
    orders: list[Order] = Field(description="One per restaurant")
