"""Which dishes are like which, so that an alternative to chapathi is a dosa and not a biryani."""

import re
from difflib import get_close_matches

SIMILAR = 0.8  # how alike a misspelt word must be, from 0 to 1

# Words people use for that kind of food, whether it is sold here or not, and the dishes of that kind.
KINDS = [
    (
        "bread chapathi chapati roti naan phulka kulcha paratha parotta poori puri bhatura wrap uttapam",
        {"Aloo Paratha", "Chole Bhature", "Chicken Kathi Roll", "Pav Bhaji", "Masala Dosa", "Mysore Masala Dosa"},
    ),
    (
        "rice pulao pulav khichdi biryani biriyani",
        {"Jeera Rice", "Lemon Rice", "Egg Fried Rice", "Schezwan Fried Rice", "Millet Khichdi", "Veg Dum Biryani"},
    ),
    (
        "biryani biriyani dum",
        {"Egg Biryani", "Hyderabadi Chicken Biryani", "Mutton Biryani", "Paneer Biryani", "Veg Dum Biryani"},
    ),
    (
        "curry gravy masala korma dal sabzi",
        {"Butter Chicken", "Chettinad Chicken", "Crab Masala", "Dal Makhani", "Kadai Paneer"}
        | {"Paneer Butter Masala", "Prawn Curry", "Rogan Josh"},
    ),
    (
        "noodles chowmein ramen momo manchurian pasta",
        {"Chilli Paneer", "Egg Fried Rice", "Kung Pao Chicken", "Schezwan Fried Rice"}
        | {"Veg Hakka Noodles", "Veg Manchurian"},
    ),
    (
        "breakfast tiffin idli dosa vada upma pongal poha",
        {"Idli Sambar", "Masala Dosa", "Medu Vada", "Mysore Masala Dosa", "Rava Upma"},
    ),
    (
        "snack chaat samosa burger sandwich pizza",
        {"Bhel Puri", "Chicken Kathi Roll", "Dabeli", "Pani Puri", "Pav Bhaji", "Sprouts Chaat", "Vada Pav"},
    ),
    (
        "dessert sweet cake pastry kheer halwa jalebi laddu",
        {"Chocolate Brownie", "Fruit Custard", "Gulab Jamun", "Peanut Chikki", "Rasmalai"},
    ),
    (
        "salad soup bowl",
        {"Grilled Chicken Bowl", "Paneer Tikka Salad", "Quinoa Salad", "Sprouts Chaat"},
    ),
    ("fish seafood prawn shrimp crab", {"Crab Masala", "Fish Fry", "Prawn Curry"}),
    ("kebab tikka tandoori grill", {"Fish Fry", "Grilled Chicken Bowl", "Paneer Tikka Salad"}),
    ("thali meal meals combo", {"Veg Thali", "Chole Bhature", "Idli Sambar", "Millet Khichdi"}),
]


def dishes_like(food: str) -> list[str]:
    """Dishes of the same kind, without the food itself. Empty when nothing here is known to be like it."""
    asked = food.lower()
    known = {dish for _, dishes in KINDS for dish in dishes if dish.lower() in asked}
    alike = set()
    for words, dishes in KINDS:
        if known & dishes or (not known and _mentions(asked, words.split())):
            alike |= dishes
    return sorted(alike - known)


def _mentions(food: str, words: list[str]) -> bool:
    return any(get_close_matches(word, words, 1, SIMILAR) for word in re.findall(r"[a-z]{3,}", food))
