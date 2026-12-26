from itertools import groupby

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.cart.models import MAX_QUANTITY, Cart, CartItem
from app.cart.schemas import AddItemIn, CartLine, CartOut, RestaurantLines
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
    restaurants = [_restaurant_lines(restaurant, items) for restaurant, items in by_restaurant(cart)]
    total = sum(part.total for part in restaurants)
    return CartOut(
        restaurants=restaurants,
        total=total,
        budget=profile.budget,
        over_budget=profile.budget is not None and total > profile.budget,
    )


def by_restaurant(cart: Cart) -> list[tuple[Restaurant, list[CartItem]]]:
    """The items grouped by restaurant, always in the same order."""
    items = sorted(cart.items, key=lambda item: (item.dish.restaurant_id, item.dish_id))
    groups = [list(group) for _, group in groupby(items, key=lambda item: item.dish.restaurant_id)]
    return [(group[0].dish.restaurant, group) for group in groups]


def _restaurant_lines(restaurant: Restaurant, items: list[CartItem]) -> RestaurantLines:
    lines = [
        CartLine(
            dish_id=item.dish_id,
            name=item.dish.name,
            unit_price=item.dish.price,
            quantity=item.quantity,
            line_total=item.dish.price * item.quantity,
        )
        for item in items
    ]
    return RestaurantLines(
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        items=lines,
        total=sum(line.line_total for line in lines),
    )


def ensure_orderable(dish: Dish, profile: Profile) -> None:
    """Closed, out of range, allergen and diet checks. Run when adding and again at checkout."""
    restaurant = dish.restaurant
    if not restaurant.is_open:
        raise AppError(409, "restaurant_closed", f"{restaurant.name} is closed and not taking orders")
    if not can_deliver(distance_km(profile.lat, profile.lng, restaurant.lat, restaurant.lng)):
        raise AppError(422, "out_of_range", f"{restaurant.name} is over {MAX_DELIVERY_KM} km from your address")
    ensure_safe(dish, profile)


def ensure_all_orderable(cart: Cart, profile: Profile) -> None:
    """Refuse with the first problem, and list them all so the client can offer to remove those dishes."""
    refusals = []
    for item in cart.items:
        try:
            ensure_orderable(item.dish, profile)
        except AppError as error:
            refusals.append((item.dish_id, error))
    if refusals:
        first = refusals[0][1]
        problems = [{"dish_id": dish_id, "code": e.code, "message": e.message} for dish_id, e in refusals]
        raise AppError(first.status, first.code, first.message, **first.details, problems=problems)


def add_item(db: Session, profile: Profile, data: AddItemIn) -> CartOut:
    cart = load_cart(db, profile, lock=True)
    dish = _orderable_dish(db, profile, data.dish_id)
    item = _find(cart, dish.id)
    if item is None:
        cart.items.append(CartItem(dish=dish, dish_id=dish.id, quantity=data.quantity))
    elif item.quantity + data.quantity > MAX_QUANTITY:
        raise AppError(422, "too_many", f"At most {MAX_QUANTITY} of one dish")
    else:
        item.quantity += data.quantity
    db.commit()
    return view(cart, profile)


def set_quantities(db: Session, profile: Profile, quantities: dict[str, int]) -> CartOut:
    """Sets all of them, or none when one is refused."""
    cart = load_cart(db, profile, lock=True)
    change(db, cart, profile, quantities)
    db.commit()
    return view(cart, profile)


def change(db: Session, cart: Cart, profile: Profile, quantities: dict[str, int]) -> None:
    """Changes the cart in memory. The quantities are by dish id: a new dish is added, and 0 removes one."""
    for dish_id, quantity in quantities.items():
        item = _find(cart, dish_id)
        if item is None and quantity:
            dish = _orderable_dish(db, profile, dish_id)
            cart.items.append(CartItem(dish=dish, dish_id=dish.id, quantity=quantity))
        elif item and quantity:
            item.quantity = quantity
        elif item:
            cart.items.remove(item)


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


def _orderable_dish(db: Session, profile: Profile, dish_id: str) -> Dish:
    dish = db.scalar(select(Dish).where(Dish.id == dish_id).options(joinedload(Dish.restaurant)))
    if dish is None:
        raise not_found("Dish")
    ensure_orderable(dish, profile)
    return dish


def _find(cart: Cart, dish_id: str) -> CartItem | None:
    return next((item for item in cart.items if item.dish_id == dish_id), None)


def _require(cart: Cart, dish_id: str) -> CartItem:
    item = _find(cart, dish_id)
    if item is None:
        raise not_found("Cart item")
    return item
