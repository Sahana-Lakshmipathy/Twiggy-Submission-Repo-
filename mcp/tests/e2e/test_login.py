"""Feature: authentication in front of the MCP endpoint."""

import pytest
from conftest import PASSWORD, Mcp, login


def test_health_is_public(http):
    assert http.get("/health").json() == {"status": "ok"}


def test_mcp_without_token_is_401(http):
    response = Mcp(http, None).rpc("tools/list")
    assert response.status == 401
    assert "Bearer" in response.headers["www-authenticate"]


def test_mcp_with_bad_token_is_401(http):
    assert Mcp(http, "not-a-real-token").rpc("tools/list").status == 401


def test_register_validation(http):
    assert http.post("/auth/register", data={"username": "x y", "password": PASSWORD}).status == 400
    assert http.post("/auth/register", data={"username": "shorty", "password": "123"}).status == 400
    assert http.post("/auth/register", data="not json").status == 400


def test_duplicate_register_and_wrong_password(http):
    assert http.post("/auth/register", data={"username": "meera", "password": PASSWORD}).status == 201
    assert http.post("/auth/register", data={"username": "meera", "password": PASSWORD}).status == 400
    assert http.post("/auth/login", data={"username": "meera", "password": "wrongpass1"}).status == 401


def test_login_then_initialize_and_list_tools(http):
    client = Mcp(http, login(http))
    init = client.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "e2e", "version": "1"}})
    assert init.json()["result"]["serverInfo"]["name"] == "twiggy"
    tools = {t["name"] for t in client.rpc("tools/list").json()["result"]["tools"]}
    assert tools == {
        "search_restaurants", "get_menu", "search_dishes", "add_to_cart", "remove_from_cart",
        "view_cart", "clear_cart", "get_quote", "place_order", "list_orders",
    }


@pytest.mark.parametrize("scheme", ["Bearer", "bearer"])
def test_logout_revokes_token(http, scheme):
    token = login(http)
    client = Mcp(http, token)
    assert client.rpc("tools/list").status == 200
    http.post("/auth/logout", headers={"Authorization": f"{scheme} {token}"})
    assert client.rpc("tools/list").status == 401
