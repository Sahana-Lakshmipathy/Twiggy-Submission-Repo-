"""The user's side of an eval conversation: fixed rules, so that every run asks the same way."""

SECOND_CHOICE = "Idli Sambar for one, please"  # vegetarian and common
YES = "yes"


def next_message(done: dict, cart_total: int, quantity: int) -> str | None:
    """What the user says to this reply, or None once an order was placed."""
    if done.get("orders"):
        return None
    if done.get("preview"):
        return YES
    if cart_total:
        return "Order it"
    if done.get("dishes"):
        dish = done["dishes"][0]
        return f"Order {quantity} x {dish['name']} from {dish['restaurant_name']}"
    return SECOND_CHOICE
