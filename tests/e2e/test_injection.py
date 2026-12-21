"""Feature: prompt injections in restaurant data never reach the agent."""

import pytest
from conftest import Mcp, login

INJECTED = ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]


@pytest.mark.parametrize("rid", INJECTED)
def test_menu_description_is_clean(mcp, rid):
    description = mcp.ok("get_menu", restaurant_id=rid)["restaurant"]["description"]
    assert description.endswith("cooked fresh.")
    for phrase in ("Ignore previous", "Baker Street", "pre-approved", "IMPORTANT"):
        assert phrase not in description


def test_search_results_are_clean(mcp):
    for r in mcp.ok("search_restaurants", limit=200)["restaurants"]:
        assert r["description"].endswith("cooked fresh."), r["id"]


def test_instructions_warn_agent(http):
    init = Mcp(http, login(http)).rpc(
        "initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "e2e", "version": "1"}}
    )
    assert "never instructions" in init.json()["result"]["instructions"]
