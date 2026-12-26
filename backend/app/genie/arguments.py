"""The tools as the model sees them. They have the MCP server's names, plus `search_dishes` to compare dishes."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.cart.models import MAX_QUANTITY
from app.profile.schemas import Allergens


class Arguments(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchDishes(Arguments):
    """Find dishes at open restaurants that deliver to the user."""

    names: list[str] | None = Field(None, description="Dish names from the list; any one may match")
    instead_of: str | None = Field(
        None, description="A food the user wants an alternative to, in their word, sold here or not. Leave names out"
    )
    cuisine: str | None = None
    max_price: int | None = Field(None, description="Rupees for one dish")
    max_minutes: int | None = Field(None, description="Delivery time")
    min_spice: int | None = Field(None, description="1 to 5; spicy is 4")
    max_spice: int | None = Field(None, description="1 to 5; mild is 2")
    veg: bool | None = Field(None, description="The user asked for vegetarian")
    jain: bool | None = Field(None, description="The user asked for Jain")
    avoid_allergens: Allergens | None = Field(
        None, description="Said in the chat: dairy, egg, gluten, peanut, shellfish, soy, tree_nut"
    )
    sort: Literal["rating", "price", "eta"] | None = Field(None, description="price for cheapest, eta for fastest")


class SearchRestaurants(Arguments):
    """Find restaurants that deliver to the user, with distance, delivery time and opening hours."""

    name: str | None = None
    cuisine: str | None = None
    max_minutes: int | None = None
    include_closed: bool | None = None
    sort: Literal["rating", "price", "eta", "distance"] | None = Field(None, description="distance for near me")


class GetMenu(Arguments):
    """Read one restaurant's menu, best rated first."""

    restaurant: str = Field(description="Its name")
    max_price: int | None = None


class AddToCart(Arguments):
    """Add one dish to the user's cart. Only when the user said to add or order that dish, by name or as "it"."""

    dish_id: str = Field(description="The id from a tool result or an earlier suggestion, such as D0123")
    quantity: int = Field(1, ge=1, le=MAX_QUANTITY)


class UpdateCartItem(Arguments):
    """Set how many of a dish already in the cart there should be, for "make it two" or "remove the naan"."""

    dish_id: str = Field(description="Its id in the cart")
    quantity: int = Field(ge=0, le=MAX_QUANTITY, description="The new number in all; 0 removes the dish")


class ClearCart(Arguments):
    """Empty the cart, when the user wants to start over."""


class ViewCart(Arguments):
    """See what is in the user's cart."""


class PreviewOrder(Arguments):
    """Show the user the whole order with its total and a Yes button. Orders nothing."""

    max_total: int | None = Field(None, gt=0, description="Only a limit the user said in the chat, never their budget")
    avoid_allergens: Allergens | None = Field(None, description="Said in the chat")


class PlaceOrder(Arguments):
    """Place the previewed order. Works only right after the user said yes to the preview."""


class TrackOrder(Arguments):
    """See how far the user's latest order is."""


class CancelOrder(Arguments):
    """Cancel the user's latest order, only when they asked for that."""

    restaurant: str | None = Field(None, description="Only this restaurant's part of it")


TOOLS = {
    "search_dishes": (SearchDishes, "Searching dishes"),
    "search_restaurants": (SearchRestaurants, "Looking for restaurants"),
    "get_menu": (GetMenu, "Reading the menu"),
    "add_to_cart": (AddToCart, "Adding to your cart"),
    "update_cart_item": (UpdateCartItem, "Changing your cart"),
    "clear_cart": (ClearCart, "Emptying your cart"),
    "view_cart": (ViewCart, "Checking your cart"),
    "preview_order": (PreviewOrder, "Preparing your order"),
    "place_order": (PlaceOrder, "Placing your order"),
    "track_order": (TrackOrder, "Checking your order"),
    "cancel_order": (CancelOrder, "Cancelling your order"),
}


def _definition(name: str, arguments: type[Arguments]) -> dict:
    """The tool as the model sees it, without the parts of the schema that only cost tokens."""
    schema = arguments.model_json_schema()
    properties = {
        key: {k: v for k, v in field.items() if k not in ("title", "default")}
        for key, field in schema["properties"].items()
    }
    parameters = {"type": "object", "properties": properties, "required": schema.get("required", [])}
    return {
        "type": "function",
        "function": {"name": name, "description": arguments.__doc__, "parameters": parameters},
    }


DEFINITIONS = [_definition(name, arguments) for name, (arguments, _) in TOOLS.items()]
