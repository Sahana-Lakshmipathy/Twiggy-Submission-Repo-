def test_replace_profile(shopper):
    user, other = shopper(), shopper()
    new = {"diet": "jain", "allergens": ["soy"], "city": "Pune", "address": "FC Road", "lat": 18.52, "lng": 73.84}
    assert user.call("PUT", "/api/profile", json=new) == new | {"budget": None}
    assert user.call("GET", "/api/profile") == new | {"budget": None}
    assert other.call("GET", "/api/profile")["city"] == "Bengaluru"


def test_bad_profile_changes_nothing(shopper):
    user = shopper(allergens=["soy"])
    user.call("PUT", "/api/profile", 422, json={"diet": "veg", "allergens": ["sesame"], "city": "Pune"})
    assert user.call("GET", "/api/profile")["allergens"] == ["soy"]
