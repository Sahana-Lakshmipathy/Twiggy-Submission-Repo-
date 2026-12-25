from fastapi import APIRouter

from app.auth.dependencies import CurrentProfile
from app.cart import service
from app.cart.schemas import AddItemIn, CartOut, SetQuantityIn
from app.db import Db

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("")
def view_cart(profile: CurrentProfile, db: Db) -> CartOut:
    return service.view(service.load_cart(db, profile), profile)


@router.post("/items")
def add_item(data: AddItemIn, profile: CurrentProfile, db: Db) -> CartOut:
    return service.add_items(db, profile, [data])


@router.patch("/items/{dish_id}")
def set_quantity(dish_id: str, data: SetQuantityIn, profile: CurrentProfile, db: Db) -> CartOut:
    return service.set_quantity(db, profile, dish_id, data.quantity)


@router.delete("/items/{dish_id}")
def remove_item(dish_id: str, profile: CurrentProfile, db: Db) -> CartOut:
    return service.remove_item(db, profile, dish_id)


@router.delete("")
def clear_cart(profile: CurrentProfile, db: Db) -> CartOut:
    return service.clear(db, profile)
