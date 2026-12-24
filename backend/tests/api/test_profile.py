def test_replace_profile(shopper):
    user, other = shopper(), shopper()
    new = {"diet": "jain", "allergens": ["soy"], "city": "Pune", "address": "FC Road", "lat": 18.52, "lng": 73.84}
    saved = new | {"budget": None, "username": user.call("GET", "/api/profile")["username"]}
    assert user.call("PUT", "/api/profile", json=new) == saved
    assert user.call("GET", "/api/profile") == saved
    assert other.call("GET", "/api/profile")["city"] == "Bengaluru"


def test_bad_profile_changes_nothing(shopper):
    user = shopper(allergens=["soy"])
    user.call("PUT", "/api/profile", 422, json={"diet": "veg", "allergens": ["sesame"], "city": "Pune"})
    assert user.call("GET", "/api/profile")["allergens"] == ["soy"]


def test_username_cannot_be_changed(shopper):
    user = shopper()
    before = user.call("GET", "/api/profile")
    assert user.call("PUT", "/api/profile", json=before | {"username": "someone_else"}) == before
    assert user.call("GET", "/api/profile") == before
