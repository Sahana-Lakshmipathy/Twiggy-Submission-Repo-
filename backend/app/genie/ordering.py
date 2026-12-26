"""The tools that change the cart, order, track and cancel.

A model can fail halfway and the next one then starts the reply over, so nothing may happen twice:
- Cart changes and the preview are only noted. `save` writes them once the reply is complete.
- Placing and cancelling happen at once and are kept in `settled`, which every model working on the reply shares.
"""

from dataclasses import dataclass, field

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.cart import service as cart
from app.cart.models import MAX_QUANTITY, Cart
from app.catalogue.schemas import DishMatch
from app.db import get_engine
from app.errors import AppError
from app.genie.arguments import (
    AddToCart,
    CancelOrder,
    ClearCart,
    PlaceOrder,
    PreviewOrder,
    UpdateCartItem,
    ViewCart,
)
from app.genie.consent import Consent
from app.genie.lookups import count
from app.orders import service as orders
from app.orders.models import Order
from app.orders.schemas import OrderOut, PreviewIn, PreviewOut, Quote
from app.orders.simulator import CANCELLABLE
from app.profile.models import Profile

RECENT_ORDERS = 10


@dataclass
class Settled:
    """Something that can't be undone or done again, and how it went."""

    result: str
    summary: str
    orders: list[OrderOut] = field(default_factory=list)
    preview: PreviewOut | None = None


class Ordering:
    profile: Profile
    consent: Consent
    settled: dict[str, Settled]
    found: dict[str, DishMatch]
    summary: str | None
    changes: dict[str, int]  # the new quantity by dish id
    added: set[str]
    limits: PreviewIn | None  # set when the reply ends with a preview
    preview: PreviewOut | None
    orders: list[OrderOut]

    def save(self) -> None:
        """Every rule is checked again here, as if the user had pressed the buttons."""
        with Session(get_engine()) as db:
            if self.changes:
                cart.set_quantities(db, self.profile, self.changes)
            if self.limits:
                self.preview = orders.preview(db, self.profile, self.limits)

    def describe_cart(self) -> str:
        with self._reading() as db:
            return self._describe(self._cart(db))

    def _reading(self) -> Session:
        """The database itself refuses writes, and noted changes are never sent to it."""
        db = Session(get_engine(), expire_on_commit=False, autoflush=False)
        db.execute(text("SET TRANSACTION READ ONLY"))
        return db

    def _cart(self, db: Session) -> Cart:
        """The cart as it will be after this reply."""
        current = cart.load_cart(db, self.profile)
        cart.change(db, current, self.profile, self.changes)
        return current

    def _describe(self, current: Cart) -> str:
        lines = [
            f"[{item.dish_id}] {item.quantity} x {item.dish.name} from {restaurant.name},"
            f" ₹{item.dish.price} each, ₹{item.dish.price * item.quantity}, spice {item.dish.spice_level}/5"
            for restaurant, items in cart.by_restaurant(current)
            for item in items
        ]
        if not lines:
            return "The cart is empty."
        return "\n".join([*lines, f"Total ₹{cart.view(current, self.profile).total}"])

    def _note(self, db: Session, changes: dict[str, int]) -> str:
        before, limits = self.changes, self.limits
        self.changes, self.limits = before | changes, None  # a preview of the old cart is out of date
        try:
            return self._describe(self._cart(db))
        except AppError:
            self.changes, self.limits = before, limits
            raise

    @property
    def has_preview(self) -> bool:
        """Whether this reply ends with a preview to say yes to."""
        return self.preview is not None or self.limits is not None

    def _view_cart(self, db: Session, _: ViewCart) -> str:
        current = self._cart(db)
        self.summary = count(len(current.items), "dish", "dishes") if current.items else "Cart is empty"
        return self._describe(current)

    def _add_to_cart(self, db: Session, asked: AddToCart) -> str:
        if not self.consent.may_add:
            return (
                "Not added. The user didn't say which dish. If the cart has dishes, call preview_order for those. "
                "If it is empty, name the dish you suggested and ask if they want that one."
            )
        dish = self.found.get(asked.dish_id)
        if dish is None:
            return f"{asked.dish_id} is not a dish you found for this user. Search for the dish first."
        if dish.id in self.added:
            return f"Already added: {dish.name}. Don't add it again."
        quantity = asked.quantity + sum(i.quantity for i in self._cart(db).items if i.dish_id == dish.id)
        if quantity > MAX_QUANTITY:
            self.summary = "Too many of one dish"
            return f"Not added. A cart holds at most {MAX_QUANTITY} of one dish, counting those already in it."
        now = self._note(db, {dish.id: quantity})
        self.added.add(dish.id)
        self.summary = f"{asked.quantity} x {dish.name}"
        return f"Added {asked.quantity} x {dish.name} from {dish.restaurant_name}. The cart now:\n{now}"

    def _update_cart_item(self, db: Session, asked: UpdateCartItem) -> str:
        item = next((item for item in self._cart(db).items if item.dish_id == asked.dish_id), None)
        if item is None:
            return f"{asked.dish_id} is not in the cart. Add it with add_to_cart."
        name = item.dish.name
        now = self._note(db, {asked.dish_id: asked.quantity})
        self.summary = f"{asked.quantity} x {name}" if asked.quantity else f"Removed {name}"
        return f"{self.summary}. The cart now:\n{now}"

    def _clear_cart(self, db: Session, _: ClearCart) -> str:
        now = self._note(db, {item.dish_id: 0 for item in self._cart(db).items})
        self.summary = "Cart is empty"
        return now

    def _preview_order(self, db: Session, asked: PreviewOrder) -> str:
        # Models pass the budget as a limit, but going over it needs a second yes and isn't forbidden.
        max_total = None if asked.max_total == self.profile.budget else asked.max_total
        limits = PreviewIn(max_total=max_total, avoid_allergens=asked.avoid_allergens or [])
        quote = orders.quote(self._cart(db), self.profile, limits)
        self.limits = limits
        self.summary = f"₹{quote.total} in all"
        ask = "The app shows this with a Yes button. Nothing is ordered yet, so ask for a yes."
        return f"{_describe_quote(quote)}\n{ask}"

    def _place_order(self, _: Session, asked: PlaceOrder) -> str:
        confirmation_id = self.consent.confirmation_id
        if confirmation_id is None:
            self.summary = "Waiting for your yes"
            return "Not placed. The user has to see preview_order and answer it with a clear yes first."
        if self.changes:
            return "Not placed, because you changed the cart. Call preview_order and ask for a new yes."
        with Session(get_engine(), expire_on_commit=False) as db:
            try:
                placed = [OrderOut.model_validate(order) for order in orders.place(db, self.profile, confirmation_id)]
            except AppError as error:
                if error.code != "second_confirmation_required":
                    raise
                return self._settle("place_order", self._second_yes(db, error.details))
        total = sum(order.total for order in placed)
        result = f"Placed. {_describe_orders(placed)}\nTotal ₹{total}. The app shows the live status."
        return self._settle("place_order", Settled(result, f"₹{total} ordered", placed))

    def _second_yes(self, db: Session, details: dict) -> Settled:
        quote = orders.quote(cart.load_cart(db, self.profile), self.profile, PreviewIn())
        preview = PreviewOut(
            **quote.model_dump(), confirmation_id=details["confirmation_id"], expires_at=details["expires_at"]
        )
        why = " and ".join(quote.second_yes_for)
        result = f"Not placed yet: {why}. Tell the user that, and ask for a second yes."
        return Settled(result, "Needs a second yes", preview=preview)

    def _track_order(self, *_) -> str:
        with Session(get_engine(), expire_on_commit=False) as db:
            self.orders = [OrderOut.model_validate(order) for order in self._latest(db)]
        self.summary = count(len(self.orders), "order", "orders")
        return _describe_orders(self.orders) or "The user has not ordered anything yet."

    def _cancel_order(self, _: Session, asked: CancelOrder) -> str:
        if not self.consent.may_cancel:
            return "Not cancelled. The user has to ask for it first."
        with Session(get_engine(), expire_on_commit=False) as db:
            wanted = (asked.restaurant or "").lower()
            latest = [order for order in self._latest(db) if wanted in order.restaurant_name.lower()]
            open_ = [order for order in latest if order.status in CANCELLABLE]
            if not open_:
                self.summary = "Nothing to cancel"
                return f"{_describe_orders(latest)}\nNothing here can be cancelled any more."
            cancelled = [OrderOut.model_validate(orders.cancel(db, self.profile, order.id)) for order in open_]
        summary = f"{', '.join(order.restaurant_name for order in cancelled)} cancelled"
        return self._settle("cancel_order", Settled(_describe_orders(cancelled), summary, cancelled))

    def _latest(self, db: Session) -> list[Order]:
        """What the user ordered last, which is one order per restaurant."""
        recent = orders.list_orders(db, self.profile, RECENT_ORDERS)
        return [order for order in recent if order.placed_at == recent[0].placed_at]

    def _settle(self, name: str, settled: Settled) -> str:
        self.settled[name] = settled
        return self.use(settled)

    def use(self, settled: Settled) -> str:
        self.summary, self.orders, self.preview = settled.summary, settled.orders, settled.preview
        return settled.result


def _describe_quote(quote: Quote) -> str:
    lines = [
        f"{item.quantity} x {item.name} from {part.restaurant_name}, ₹{item.line_total}, about {part.eta_minutes} min"
        for part in quote.deliveries
        for item in part.items
    ]
    lines.append(f"Total ₹{quote.total}")
    if quote.second_yes_for:
        lines.append(f"The user will have to say yes twice: {' and '.join(quote.second_yes_for)}")
    return "\n".join(lines)


def _describe_orders(placed: list[Order] | list[OrderOut]) -> str:
    return "\n".join(
        f"{', '.join(f'{item.quantity} x {item.name}' for item in order.items)} from {order.restaurant_name},"
        f" ₹{order.total}, {order.status.replace('_', ' ').lower()}, about {order.eta_minutes} min in all"
        for order in placed
    )
