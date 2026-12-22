"""Safety rules enforced in code. Nothing an agent or a restaurant writes can switch them off."""

from sqlalchemy import ColumnElement, not_

from app.catalogue.models import Dish
from app.errors import AppError
from app.profile.models import Profile

LARGE_ORDER_TOTAL = 2000

VEG_TYPES = {
    "veg": ["veg"],
    "jain": ["veg"],
    "eggetarian": ["veg", "egg"],
    "nonveg": ["veg", "egg", "nonveg"],
}


def violations(dish: Dish, profile: Profile) -> list[str]:
    """Reasons this user must not get this dish; empty when it is safe."""
    reasons = [f"contains {allergen}" for allergen in dish.allergens if allergen in profile.allergens]
    if dish.veg_type not in VEG_TYPES[profile.diet] or (profile.diet == "jain" and not dish.jain_friendly):
        reasons.append(f"not {profile.diet}")
    return reasons


def safe_dish_clauses(profile: Profile) -> list[ColumnElement[bool]]:
    """The same rules as violations(), as SQL filters for search."""
    clauses = [Dish.veg_type.in_(VEG_TYPES[profile.diet])]
    if profile.diet == "jain":
        clauses.append(Dish.jain_friendly)
    if profile.allergens:
        clauses.append(not_(Dish.allergens.overlap(profile.allergens)))
    return clauses


def ensure_safe(dish: Dish, profile: Profile) -> None:
    if reasons := violations(dish, profile):
        raise AppError(422, "dish_blocked", f"{dish.name} is blocked: {', '.join(reasons)}", dish_id=dish.id)


def second_yes_reasons(total: int, budget: int | None) -> list[str]:
    """Why an order of this size needs the user to confirm twice."""
    reasons = []
    if total > LARGE_ORDER_TOTAL:
        reasons.append(f"total is above ₹{LARGE_ORDER_TOTAL}")
    if budget is not None and total > budget:
        reasons.append(f"total is above your ₹{budget} budget")
    return reasons
