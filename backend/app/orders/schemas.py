import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.cart.schemas import CartLine, RestaurantLines
from app.orders.models import Status
from app.profile.schemas import Allergens


class Delivery(RestaurantLines):
    """One restaurant's part of the cart. It becomes an order of its own."""

    distance_km: float
    prep_minutes: int
    eta_minutes: int


class Quote(BaseModel):
    deliveries: list[Delivery]
    total: int
    address: str
    second_yes_for: list[str] = Field(description="Why the user must confirm twice; usually empty")


class PreviewIn(BaseModel):
    """Limits the user gave for this order only."""

    max_total: int | None = Field(None, gt=0, description="The most they will pay, in rupees")
    avoid_allergens: Allergens = Field([], description="On top of the ones in the profile")


class PreviewOut(Quote):
    confirmation_id: str
    expires_at: datetime


class PlaceOrderIn(BaseModel):
    confirmation_id: str = Field(max_length=64)


class OrderLine(CartLine):
    model_config = ConfigDict(from_attributes=True)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: Status
    at: datetime


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    restaurant_id: str
    restaurant_name: str
    address: str
    items: list[OrderLine]
    total: int
    eta_minutes: int
    status: Status
    placed_at: datetime
    events: list[EventOut]
