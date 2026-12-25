import base64
import hashlib
import json
import re
import secrets
from urllib.parse import parse_qs, urlparse

import httpx2
import pytest

from tests.helpers import assistant, web, web_app
from twiggy import backend, store

pytestmark = pytest.mark.anyio
CALLBACK = "https://claude.ai/api/mcp/auth_callback"
VERIFIER = secrets.token_urlsafe(48)
PASSWORD = "correct horse"


@pytest.fixture(scope="module")
def anyio_backend():
    return "asyncio"


@pytest.fixture
def account():
    """An account made in the web app, with a profile."""
    username = f"user_{secrets.token_hex(6)}"
    body = {"username": username, "email": f"{username}@example.com", "password": PASSWORD}
    token = backend.call("POST", "/api/auth/signup", json=body)["access_token"]
    web_app(token, "PUT", "/api/profile", json={"diet": "veg", "city": "Pune"})
    return username, token


async def start(client) -> tuple[dict, str]:
    """What Claude's website does first. Returns the registered client and the sign-in page's address."""
    details = {"redirect_uris": [CALLBACK], "client_name": "Claude <b>", "token_endpoint_auth_method": "none"}
    registered = (await client.post("/register", json=details)).json()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b"=").decode()
    query = {
        "client_id": registered["client_id"],
        "redirect_uri": CALLBACK,
        "response_type": "code",
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "state": "xyz",
    }
    page = await client.get("/authorize", params=query)
    assert page.status_code == 302, page.text
    return registered, "/" + page.headers["location"].lstrip("/")


async def finish(client, registered, response, verifier=VERIFIER):
    assert response.status_code == 303, response.text
    address = urlparse(response.headers["location"])
    answer = parse_qs(address.query)
    assert response.headers["location"].startswith(CALLBACK) and answer["state"] == ["xyz"]
    form = {
        "grant_type": "authorization_code",
        "code": answer["code"][0],
        "client_id": registered["client_id"],
        "redirect_uri": CALLBACK,
        "code_verifier": verifier,
    }
    return form, await client.post("/token", data=form)


async def test_signing_in_opens_the_web_apps_account(account):
    username, app_token = account
    async with web() as client:
        registered, page = await start(client)
        assert "Claude &lt;b&gt;" in (await client.get(page)).text
        signed_in = await client.post(page, data={"username": username, "password": PASSWORD})
        form, response = await finish(client, registered, signed_in)
        issued = response.json()
        assert 0 < issued["expires_in"] <= 24 * 3600
        assert (await client.post("/token", data=form)).status_code == 400  # a code works once
        assert (await client.post(page, data={"username": username, "password": PASSWORD})).status_code == 400
    stored = json.dumps([body for body, *_ in store.store._rows.values()])
    assert issued["access_token"] not in stored and form["code"] not in stored
    async with assistant(issued["access_token"]) as call:
        dish = (await call("search_restaurants"))["restaurants"][0]["dishes"][0]
        await call("add_to_cart", dish_id=dish["id"])
    assert web_app(app_token, "GET", "/api/cart")["total"] == dish["price"]


async def test_a_code_needs_the_app_that_asked_for_it(account):
    async with web() as client:
        registered, page = await start(client)
        signed_in = await client.post(page, data={"username": account[0], "password": PASSWORD})
        _, response = await finish(client, registered, signed_in, verifier="x" * 50)
        assert response.status_code == 400


async def test_signing_up_here_makes_an_account_for_the_web_app():
    username = f"user_{secrets.token_hex(6)}"
    form = {"username": username, "email": f"{username}@example.com", "password": PASSWORD}
    form |= {"diet": "jain", "city": "Delhi", "address": "", "budget": "", "allergens": ["soy", "egg"]}
    async with web() as client:
        registered, page = await start(client)
        assert 'name="email"' in (await client.get(f"{page}&new=1")).text
        _, response = await finish(client, registered, await client.post(f"{page}&new=1", data=form))
        assert response.status_code == 200
    login = backend.call("POST", "/api/auth/login", json={"username": username, "password": PASSWORD})
    profile = web_app(login["access_token"], "GET", "/api/profile")
    assert (profile["diet"], profile["city"], profile["budget"]) == ("jain", "Delhi", None)
    assert profile["allergens"] == ["egg", "soy"]


async def test_mistakes_are_explained_on_the_page(account):
    username = f"user_{secrets.token_hex(6)}"
    unfinished = {"username": username, "email": f"{username}@example.com", "password": PASSWORD}
    backend.call("POST", "/api/auth/signup", json=unfinished)
    async with web() as client:
        _, page = await start(client)
        for form, problem in [
            ({"username": account[0], "password": "wrong horse"}, "Invalid username or password"),
            ({"username": username, "password": PASSWORD}, "add your diet and allergies first"),
            ({"username": "<script>", "password": PASSWORD}, "&lt;script&gt;"),
        ]:
            response = await client.post(page, data=form)
            assert response.status_code == 400 and problem in response.text and "<script>" not in response.text
        assert (await client.get("/login?request=made-up")).status_code == 400


async def test_a_test_token_comes_from_the_backend():
    async with web() as client:
        issued = await client.post("/api/eval/token", json={"diet": "veg", "city": "Pune", "budget": 300})
        assert web_app(issued.json()["token"], "GET", "/api/profile")["budget"] == 300
        assert (await client.post("/api/eval/token", json={"diet": "fruit"})).status_code == 422
        assert (await client.post("/api/eval/token", content="{")).status_code == 422
        assert (await client.get("/health")).json() == {"status": "ok"}


async def test_a_backend_that_is_down_is_not_a_wrong_password(monkeypatch):
    monkeypatch.setattr(backend, "http", httpx2.Client(base_url="http://127.0.0.1:9", timeout=5))
    async with web() as client:
        _, page = await start(client)
        response = await client.post(page, data={"username": "someone", "password": PASSWORD})
        assert re.search("reached right now", response.text)
