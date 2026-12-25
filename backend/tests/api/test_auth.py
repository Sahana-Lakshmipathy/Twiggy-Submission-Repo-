from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.auth.models import AuthToken, User
from app.auth.router import login_limit
from app.auth.security import hash_token
from app.main import app
from app.ratelimit import RateLimit
from tests.api.conftest import Shopper, signup_body


def test_signup_login_logout(http, db):
    body = signup_body()
    signed_up = http.post("/api/auth/signup", json=body)
    assert signed_up.status_code == 201
    assert http.post("/api/auth/signup", json=body).json()["error"]["code"] == "username_taken"

    credentials = {"username": body["username"].upper(), "password": body["password"]}
    token = http.post("/api/auth/login", json=credentials).json()["access_token"]
    user, other_session = Shopper(http, token), Shopper(http, signed_up.json()["access_token"])
    user.call("PUT", "/api/profile", json={"diet": "veg", "allergens": ["peanuts"], "city": "Pune"})
    user.call("POST", "/api/auth/logout", 204)
    user.fails("GET", "/api/profile", 401, "unauthenticated")
    assert other_session.call("GET", "/api/profile")["allergens"] == ["peanut"]

    stored = db.scalar(select(User).where(User.username == body["username"]))
    assert body["password"] not in stored.password_hash
    assert db.get(AuthToken, token) is None  # only digests are stored


def test_wrong_password_and_unknown_user_look_the_same(http):
    body = signup_body()
    http.post("/api/auth/signup", json=body)
    wrong = http.post("/api/auth/login", json={"username": body["username"], "password": "wrong password"})
    unknown = http.post("/api/auth/login", json={"username": "nobody_here", "password": "wrong password"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_an_email_has_one_account(http):
    body = signup_body()
    http.post("/api/auth/signup", json=body)
    again = signup_body() | {"email": body["email"].upper()}
    response = http.post("/api/auth/signup", json=again)
    assert response.status_code == 409 and response.json()["error"]["code"] == "email_taken"


@pytest.mark.parametrize("path", ["/api/profile", "/api/restaurants", "/api/dishes", "/api/cart", "/api/orders"])
def test_nothing_works_before_the_profile_is_filled_in(http, path):
    token = http.post("/api/auth/signup", json=signup_body()).json()["access_token"]
    user = Shopper(http, token)
    user.fails("GET", path, 409, "profile_needed")
    user.call("PUT", "/api/profile", json={"diet": "jain", "city": "Delhi"})
    user.call("GET", path)


@pytest.mark.parametrize("changes", [{"username": "a b"}, {"username": "ab"}, {"password": "short"}, {"email": "nope"}])
def test_signup_validation(http, changes):
    assert http.post("/api/auth/signup", json=signup_body() | changes).status_code == 422


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer nope"}, {"Authorization": "Basic abc"}])
@pytest.mark.parametrize("path", ["/api/profile", "/api/restaurants", "/api/dishes", "/api/cart", "/api/orders"])
def test_private_routes_need_a_valid_token(http, path, headers):
    response = http.get(path, headers=headers)
    assert response.status_code == 401 and response.headers["WWW-Authenticate"] == "Bearer"


def test_expired_token_is_refused(shopper, db):
    user = shopper()
    past = datetime.now(UTC) - timedelta(seconds=1)
    db.execute(update(AuthToken).where(AuthToken.token_hash == hash_token(user.token)).values(expires_at=past))
    db.commit()
    user.fails("GET", "/api/profile", 401, "unauthenticated")


def test_login_is_rate_limited(http, monkeypatch):
    monkeypatch.setitem(app.dependency_overrides, login_limit, RateLimit("login", 1).__call__)
    body = {"username": "nobody_here", "password": "wrong password"}
    assert http.post("/api/auth/login", json=body).status_code == 401
    assert http.post("/api/auth/login", json=body).status_code == 429


def test_eval_token_contract(http):
    body = {"diet": "jain", "allergens": ["gluten"], "city": "Delhi", "budget": 500}
    tokens = [http.post("/api/eval/token", json=body).json() for _ in range(2)]
    assert all(set(t) == {"token"} for t in tokens) and tokens[0] != tokens[1]
    profile = Shopper(http, tokens[0]["token"]).call("GET", "/api/profile")
    assert {k: profile[k] for k in body} == body


def test_eval_tokens_can_be_switched_off(http, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "eval_tokens_enabled", False)
    assert http.post("/api/eval/token", json={"diet": "veg", "city": "Delhi"}).status_code == 404
