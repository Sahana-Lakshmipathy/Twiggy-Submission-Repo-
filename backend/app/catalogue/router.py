from typing import Annotated

from fastapi import APIRouter, Query

from app.auth.dependencies import CurrentProfile
from app.catalogue import service
from app.catalogue.schemas import DishFilters, DishMatch, MenuOut, RestaurantFilters, RestaurantMatch
from app.db import Db

router = APIRouter(prefix="/api", tags=["catalogue"])


@router.get("/restaurants")
def search_restaurants(
    filters: Annotated[RestaurantFilters, Query()], profile: CurrentProfile, db: Db
) -> list[RestaurantMatch]:
    return service.search_restaurants(db, profile, filters)


@router.get("/restaurants/{restaurant_id}/menu")
def get_menu(restaurant_id: str, profile: CurrentProfile, db: Db, include_blocked: bool = False) -> MenuOut:
    return service.get_menu(db, profile, restaurant_id, include_blocked)


@router.get("/dishes")
def search_dishes(filters: Annotated[DishFilters, Query()], profile: CurrentProfile, db: Db) -> list[DishMatch]:
    return service.search_dishes(db, profile, filters)


@router.get("/dishes/left-out")
def why_left_out(filters: Annotated[DishFilters, Query()], profile: CurrentProfile, db: Db) -> dict[str, str]:
    """For a dish search that found nothing: the dishes it asked for, each with the reason."""
    return service.why_left_out(db, profile, filters)
