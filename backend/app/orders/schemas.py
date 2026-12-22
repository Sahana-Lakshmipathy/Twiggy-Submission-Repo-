import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.cart.schemas import CartLine
from app.orders.models import Status


class Quote(BaseModel):
    restaurant_id: str
    restaurant_name: str
    items: list[CartLine]
    total: int
    address: str
    distance_km: float
    prep_minutes: int
    eta_minutes: int
    second_yes_for: list[str] = Field(description="Why the user must confirm twice; usually empty")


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
