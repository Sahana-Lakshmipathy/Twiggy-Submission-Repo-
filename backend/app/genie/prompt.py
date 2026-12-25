"""Fills in the system prompt. Each version is a file, so a change can be compared with what came before.

What is the same for everyone comes first in the file: Groq then reuses it, and reused tokens don't count as usage.
"""

from datetime import UTC, datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from string import Template

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.catalogue.models import Dish, Restaurant
from app.catalogue.service import base_name
from app.db import get_engine
from app.guardrails.service import LARGE_ORDER_TOTAL
from app.profile.models import Profile

PROMPTS = Path(__file__).parent / "prompts"
INDIA = timezone(timedelta(hours=5, minutes=30))


def system_prompt(version: str, profile: Profile) -> str:
    dishes, cuisines = vocabulary()
    return Template((PROMPTS / f"{version}.md").read_text(encoding="utf-8")).substitute(
        dishes=dishes,
        cuisines=cuisines,
        large_order=LARGE_ORDER_TOTAL,
        city=profile.city,
        now=datetime.now(UTC).astimezone(INDIA).strftime("%A %d %B %Y, %H:%M"),
        diet=profile.diet,
        allergens=", ".join(profile.allergens) or "none",
        budget="not set" if profile.budget is None else f"₹{profile.budget}",
    )


@lru_cache
def vocabulary() -> tuple[str, str]:
    """Every kind of dish and cuisine there is. The 3,000 dishes share a few dozen names, so all of them fit."""
    with Session(get_engine()) as db:
        names = {base_name(name) for name in db.scalars(select(Dish.name).distinct())}
        return ", ".join(sorted(names)), ", ".join(sorted(db.scalars(select(Restaurant.cuisine).distinct())))
