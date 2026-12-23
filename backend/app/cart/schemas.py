from pydantic import BaseModel, Field

from app.cart.models import MAX_QUANTITY


class AddItemIn(BaseModel):
    dish_id: str = Field(max_length=8)
    quantity: int = Field(1, ge=1, le=MAX_QUANTITY)


class SetQuantityIn(BaseModel):
    quantity: int = Field(ge=1, le=MAX_QUANTITY)


class CartLine(BaseModel):
    dish_id: str
    name: str
    unit_price: int
    quantity: int
    line_total: int


class RestaurantLines(BaseModel):
    """The part of a cart that one restaurant cooks."""

    restaurant_id: str
    restaurant_name: str
    items: list[CartLine]
    total: int


class CartOut(BaseModel):
    restaurants: list[RestaurantLines]
    total: int
    budget: int | None
    over_budget: bool
