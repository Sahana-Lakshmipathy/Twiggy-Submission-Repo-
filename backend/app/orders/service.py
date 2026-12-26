import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.cart.models import Cart
from app.cart.service import by_restaurant, ensure_all_orderable, load_cart, view
from app.config import get_settings
from app.delivery.service import distance_km, eta_minutes
from app.errors import AppError, not_found
from app.guardrails.service import second_yes_reasons
from app.orders.models import Order, OrderEvent, OrderItem, OrderPreview, Status
from app.orders.schemas import Delivery, PreviewIn, PreviewOut, Quote
from app.orders.simulator import CANCELLABLE, advance
from app.profile.models import Profile


def preview(db: Session, profile: Profile, limits: PreviewIn) -> PreviewOut:
    cart = load_cart(db, profile, lock=True)
    offer = quote(cart, profile, limits)
    saved = _save_preview(db, profile, offer)
    db.commit()
    return PreviewOut(**offer.model_dump(), confirmation_id=saved.id, expires_at=saved.expires_at)


def place(db: Session, profile: Profile, confirmation_id: str) -> list[Order]:
    """Place exactly what was previewed, once, as one order per restaurant.

    The cart lock makes concurrent calls queue up.
    """
    cart = load_cart(db, profile, lock=True)
    saved = _usable_preview(db, profile, confirmation_id)
    offer = quote(cart, profile, PreviewIn())
    if offer.model_dump() != saved.quote:
        raise AppError(409, "cart_changed", "The order changed since the preview; preview it again")

    now = datetime.now(UTC)
    saved.used_at = now
    if offer.second_yes_for and not saved.first_yes:
        again = _save_preview(db, profile, offer, first_yes=True)
        db.commit()
        raise AppError(
            409,
            "second_confirmation_required",
            f"Ask the user to confirm again: {' and '.join(offer.second_yes_for)}. Then use the new confirmation id",
            confirmation_id=again.id,
            expires_at=again.expires_at.isoformat(),
            total=offer.total,
        )

    orders = [
        Order(
            user_id=profile.user_id,
            address=offer.address,
            placed_at=now,
            items=[OrderItem(**line.model_dump()) for line in delivery.items],
            events=[OrderEvent(status=Status.PLACED, at=now)],
            **delivery.model_dump(exclude={"items", "distance_km"}),
        )
        for delivery in offer.deliveries
    ]
    db.add_all(orders)
    cart.items.clear()
    db.commit()
    return orders


def list_orders(db: Session, profile: Profile, limit: int) -> list[Order]:
    query = _orders(profile).order_by(Order.placed_at.desc(), Order.restaurant_id).limit(limit)
    return _advance_all(db, list(db.scalars(query.with_for_update(of=Order))))


def track(db: Session, profile: Profile, order_id: uuid.UUID) -> Order:
    return _advance_all(db, [_locked_order(db, profile, order_id)])[0]


def cancel(db: Session, profile: Profile, order_id: uuid.UUID) -> Order:
    order = _locked_order(db, profile, order_id)
    now = datetime.now(UTC)
    advance(order, now, get_settings().simulator_speed)
    if order.status not in CANCELLABLE:
        status = order.status
        db.commit()
        raise AppError(409, "too_late_to_cancel", f"The order is already {status}", order_status=status)
    order.status = Status.CANCELLED
    order.events.append(OrderEvent(status=Status.CANCELLED, at=now))
    db.commit()
    return order


def quote(cart: Cart, profile: Profile, limits: PreviewIn) -> Quote:
    """Price the cart after running every rule again: the profile or restaurant may have changed."""
    if not cart.items:
        raise AppError(409, "cart_empty", "Your cart is empty")
    ensure_all_orderable(cart, profile)
    summary = view(cart, profile)
    deliveries = []
    for lines, (restaurant, items) in zip(summary.restaurants, by_restaurant(cart), strict=True):
        km = distance_km(profile.lat, profile.lng, restaurant.lat, restaurant.lng)
        prep = max(item.dish.prep_minutes for item in items)
        deliveries.append(
            Delivery(
                **lines.model_dump(), distance_km=round(km, 1), prep_minutes=prep, eta_minutes=eta_minutes(prep, km)
            )
        )
    _ensure_within(limits, cart, summary.total)
    return Quote(
        deliveries=deliveries,
        total=summary.total,
        address=profile.address,
        second_yes_for=second_yes_reasons(summary.total, profile.budget),
    )


def _ensure_within(limits: PreviewIn, cart: Cart, total: int) -> None:
    if limits.max_total is not None and total > limits.max_total:
        raise AppError(409, "over_limit", f"The total is ₹{total}, over the ₹{limits.max_total} for this order")
    for item in cart.items:
        if avoided := set(item.dish.allergens) & set(limits.avoid_allergens):
            message = f"{item.dish.name} contains {', '.join(sorted(avoided))}, which this order must avoid"
            raise AppError(422, "dish_blocked", message, dish_id=item.dish_id)


def _save_preview(db: Session, profile: Profile, quote: Quote, first_yes: bool = False) -> OrderPreview:
    saved = OrderPreview(
        id=secrets.token_urlsafe(16),
        user_id=profile.user_id,
        quote=quote.model_dump(),
        first_yes=first_yes,
        expires_at=datetime.now(UTC) + timedelta(minutes=get_settings().confirmation_ttl_minutes),
    )
    db.add(saved)
    return saved


def _usable_preview(db: Session, profile: Profile, confirmation_id: str) -> OrderPreview:
    saved = db.scalar(
        select(OrderPreview).where(OrderPreview.id == confirmation_id, OrderPreview.user_id == profile.user_id)
    )
    if saved is None:
        raise AppError(409, "confirmation_invalid", "Unknown confirmation id; preview the order first")
    if saved.used_at is not None:
        raise AppError(409, "confirmation_used", "This confirmation id was already used")
    if saved.expires_at <= datetime.now(UTC):
        raise AppError(409, "confirmation_expired", "This confirmation id expired; preview the order again")
    return saved


def _orders(profile: Profile):
    return (
        select(Order)
        .where(Order.user_id == profile.user_id)
        .options(selectinload(Order.items), selectinload(Order.events))
    )


def _locked_order(db: Session, profile: Profile, order_id: uuid.UUID) -> Order:
    order = db.scalar(_orders(profile).where(Order.id == order_id).with_for_update(of=Order))
    if order is None:
        raise not_found("Order")
    return order


def _advance_all(db: Session, orders: list[Order]) -> list[Order]:
    now = datetime.now(UTC)
    for order in orders:
        advance(order, now, get_settings().simulator_speed)
    db.commit()
    return orders
