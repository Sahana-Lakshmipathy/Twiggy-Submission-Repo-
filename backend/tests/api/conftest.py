import json
import secrets
from dataclasses import dataclass, field

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.router import eval_limit, login_limit, signup_limit
from app.config import DATA_DIR, get_settings
from app.db import get_engine
from app.genie import agent, router
from app.genie.router import chat_limit
from app.main import app
from app.seed import seed

RESTAURANTS = {r["id"]: r for r in json.loads((DATA_DIR / "restaurants.json").read_text(encoding="utf-8"))}
DISHES = json.loads((DATA_DIR / "dishes.json").read_text(encoding="utf-8"))
SEED_LOCK = 7421


@pytest.fixture(scope="session")
def http():
    """The app on a freshly seeded test schema. The lock lets one worker seed while the others wait."""
    schema = get_settings().db_schema
    with get_engine().begin() as connection:
        connection.execute(select(func.pg_advisory_xact_lock(SEED_LOCK)))
        if not connection.scalar(select(func.to_regclass(f"{schema}.dishes"))):
            seed()
    for limit in (login_limit, signup_limit, eval_limit, chat_limit):
        app.dependency_overrides[limit] = lambda: None
    with TestClient(app) as client:
        yield client


@pytest.fixture
def db(http):
    with Session(get_engine()) as session:
        yield session


@dataclass
class Shopper:
    """A logged-in user calling the API."""

    http: TestClient
    token: str
    headers: dict = field(init=False)

    def __post_init__(self):
        self.headers = {"Authorization": f"Bearer {self.token}"}

    def call(self, method: str, path: str, status: int = 200, **kwargs):
        response = self.http.request(method, path, headers=self.headers, **kwargs)
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    def fails(self, method: str, path: str, status: int, code: str, **kwargs) -> dict:
        error = self.call(method, path, status, **kwargs)["error"]
        assert error["code"] == code, error
        return error

    def add(self, dish: dict, quantity: int = 1) -> dict:
        return self.call("POST", "/api/cart/items", json={"dish_id": dish["id"], "quantity": quantity})

    def order(self, dish: dict, quantity: int = 1) -> dict:
        self.add(dish, quantity)
        preview = self.call("POST", "/api/orders/preview")
        [order] = self.call("POST", "/api/orders", 201, json={"confirmation_id": preview["confirmation_id"]})
        return order


@pytest.fixture
def shopper(http):
    """Factory: shopper(diet=..., allergens=..., city=..., budget=...) is a fresh user."""

    def make(diet="nonveg", allergens=(), city="Bengaluru", budget=None) -> Shopper:
        body = {"diet": diet, "allergens": list(allergens), "city": city, "budget": budget}
        response = http.post("/api/eval/token", json=body)
        assert response.status_code == 200, response.text
        return Shopper(http, response.json()["token"])

    return make


def pick(city="Bengaluru", is_open=True, where=lambda dish: True) -> dict:
    """The first dataset dish matching a condition."""
    return next(
        d
        for d in DISHES
        if RESTAURANTS[d["restaurant_id"]]["city"] == city
        and RESTAURANTS[d["restaurant_id"]]["is_open"] == is_open
        and where(d)
    )


def pick_two_restaurants(**kwargs) -> tuple[dict, dict]:
    """A dish from each of two open restaurants, in restaurant order."""
    first = pick(**kwargs)
    return first, pick(where=lambda d: d["restaurant_id"] > first["restaurant_id"], **kwargs)


def signup_body() -> dict:
    username = f"user_{secrets.token_hex(6)}"
    return {
        "username": username,
        "email": f"{username}@example.com",
        "password": "correct horse",
    }


@pytest.fixture
def genie(monkeypatch):
    """Factory: genie(model, ...) makes the chat use these models."""

    def use(*models):
        for module in (agent, router):
            monkeypatch.setattr(module, "get_models", lambda: list(models))

    return use
