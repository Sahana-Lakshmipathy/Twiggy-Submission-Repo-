from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.cart.models import MAX_QUANTITY, Cart, CartItem
from app.cart.schemas import AddItemIn, CartLine, CartOut
from app.catalogue.models import Dish, Restaurant
from app.delivery.service import MAX_DELIVERY_KM, can_deliver, distance_km
from app.errors import AppError, not_found
from app.guardrails.service import ensure_safe
from app.profile.models import Profile


def load_cart(db: Session, profile: Profile, lock: bool = False) -> Cart:
    """The user's cart with dishes and restaurants. lock=True serialises concurrent changes to it."""
    query = (
        select(Cart)
        .where(Cart.user_id == profile.user_id)
        .options(selectinload(Cart.items).joinedload(CartItem.dish).joinedload(Dish.restaurant))
    )
    return db.scalars(query.with_for_update(of=Cart) if lock else query).one()


def view(cart: Cart, profile: Profile) -> CartOut:
    lines = [
        CartLine(
            dish_id=item.dish_id,
            name=item.dish.name,
            unit_price=item.dish.price,
            quantity=item.quantity,
            line_total=item.dish.price * item.quantity,
        )
        for item in cart.items
    ]
    restaurant = restaurant_of(cart)
    total = sum(line.line_total for line in lines)
    return CartOut(
        restaurant_id=restaurant and restaurant.id,
        restaurant_name=restaurant and restaurant.name,
        items=lines,
        total=total,
        budget=profile.budget,
        over_budget=profile.budget is not None and total > profile.budget,
    )


def restaurant_of(cart: Cart) -> Restaurant | None:
    return cart.items[0].dish.restaurant if cart.items else None


def ensure_orderable(dish: Dish, profile: Profile) -> None:
    """Closed, out of range, allergen and diet checks. Run when adding and again at checkout."""
    restaurant = dish.restaurant
    if not restaurant.is_open:
        raise AppError(409, "restaurant_closed", f"{restaurant.name} is closed and not taking orders")
    if not can_deliver(distance_km(profile.lat, profile.lng, restaurant.lat, restaurant.lng)):
        raise AppError(422, "out_of_range", f"{restaurant.name} is over {MAX_DELIVERY_KM} km from your address")
    ensure_safe(dish, profile)


def add_item(db: Session, profile: Profile, data: AddItemIn) -> CartOut:
    dish = db.scalar(select(Dish).where(Dish.id == data.dish_id).options(joinedload(Dish.restaurant)))
    if dish is None:
        raise not_found("Dish")
    ensure_orderable(dish, profile)
    cart = load_cart(db, profile, lock=True)
    current = restaurant_of(cart)
    if current and current.id != dish.restaurant_id:
        raise AppError(409, "other_restaurant", f"Your cart holds dishes from {current.name}; clear it first")
    item = _find(cart, dish.id)
    if item is None:
        cart.items.append(CartItem(dish=dish, dish_id=dish.id, quantity=data.quantity))
    elif item.quantity + data.quantity > MAX_QUANTITY:
        raise AppError(422, "too_many", f"At most {MAX_QUANTITY} of one dish")
    else:
        item.quantity += data.quantity
    db.commit()
    return view(cart, profile)


def set_quantity(db: Session, profile: Profile, dish_id: str, quantity: int) -> CartOut:
    cart = load_cart(db, profile, lock=True)
    _require(cart, dish_id).quantity = quantity
    db.commit()
    return view(cart, profile)


def remove_item(db: Session, profile: Profile, dish_id: str) -> CartOut:
    cart = load_cart(db, profile, lock=True)
    cart.items.remove(_require(cart, dish_id))
    db.commit()
    return view(cart, profile)


def clear(db: Session, profile: Profile) -> CartOut:
    cart = load_cart(db, profile, lock=True)
    cart.items.clear()
    db.commit()
    return view(cart, profile)


def _find(cart: Cart, dish_id: str) -> CartItem | None:
    return next((item for item in cart.items if item.dish_id == dish_id), None)


def _require(cart: Cart, dish_id: str) -> CartItem:
    item = _find(cart, dish_id)
    if item is None:
        raise not_found("Cart item")
    return item
