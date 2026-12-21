"""Feature: finding restaurants and dishes."""


def test_search_restaurants_by_city_and_cuisine(mcp):
    found = mcp.ok("search_restaurants", city="Mumbai", cuisine="Biryani")["restaurants"]
    assert found and all(r["city"] == "Mumbai" and r["cuisine"] == "Biryani" and r["is_open"] for r in found)


def test_closed_restaurants_are_hidden(mcp):
    ids = {r["id"] for r in mcp.ok("search_restaurants", limit=200)["restaurants"]}
    assert len(ids) == 111 and "R013" not in ids


def test_get_menu_r001(mcp):
    menu = mcp.ok("get_menu", restaurant_id="R001")
    assert menu["restaurant"]["name"] == "Chaat Hub 1"
    assert len(menu["dishes"]) == 25 and menu["dishes"][0]["id"] == "D0001"


def test_get_menu_jain_filter(mcp):
    dishes = mcp.ok("get_menu", restaurant_id="R001", diet="jain")["dishes"]
    assert all(d["veg_type"] == "veg" and d["jain_friendly"] for d in dishes)


def test_search_dishes_matches_intent_one(mcp):
    # "spicy under 300, no peanuts, vegetarian" in Bengaluru
    dishes = mcp.ok("search_dishes", city="Bengaluru", diet="veg", avoid_allergens=["peanut"], max_price=300, min_spice=4)["dishes"]
    assert dishes
    for d in dishes:
        assert d["veg_type"] == "veg" and "peanut" not in d["allergens"] and d["price"] <= 300 and d["spice_level"] >= 4


def test_bad_inputs_are_tool_errors(mcp):
    assert "Unknown restaurant" in mcp.error("get_menu", restaurant_id="R999")
    assert "Unknown diet" in mcp.error("search_dishes", diet="keto")
