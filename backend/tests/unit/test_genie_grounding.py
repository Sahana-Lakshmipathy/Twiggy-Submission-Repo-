import pytest

from app.genie.grounding import asks_to_place, invented_amounts, says_changed, says_ordered

EVIDENCE = "Dosa under 300 please\n[D0001] Masala Dosa | ₹120 | 20 min\n[D0002] Vada | ₹80 | 25 min\nBudget ₹1,500"


@pytest.mark.parametrize(
    ("reply", "invented"),
    [
        ("Masala Dosa is ₹120, under your ₹300.", []),
        ("Ten plates would cost ₹1,200, within ₹1500.", []),
        ("Masala Dosa is ₹120 and Vada ₹80, so ₹200 together.", []),
        ("Veg Dum Biryani costs ₹38 each.", [38]),
        ("It takes 45 minutes.", []),
    ],
)
def test_only_amounts_from_the_data_pass(reply, invented):
    assert invented_amounts(reply, EVIDENCE, [120, 80]) == invented


@pytest.mark.parametrize(
    ("reply", "claimed"),
    [
        ("I added 2 Masala Dosas. Your cart is now ₹240.", True),
        ("I’ve just added it.", True),
        ("Pav Bhaji has been added.", True),
        ("Added Pav Bhaji to your cart!", True),
        ("I swapped the Paneer Tikka for Idli Sambar in your cart.", True),
        ("I haven't added it to your cart.", False),
        ("Nothing was added to your cart.", False),
        ("Shall I add it to your cart?", False),
        ("It has no added sugar.", False),
    ],
)
def test_a_claim_to_have_changed_the_cart_is_noticed(reply, claimed):
    assert says_changed(reply) == claimed


@pytest.mark.parametrize(
    ("reply", "claimed"),
    [
        ("Your order has been placed! It arrives in 30 minutes.", True),
        ("Done. Order placed.", True),
        ("I've placed your order.", True),
        ("Your order is confirmed.", True),
        ("Shall I place the order?", False),
        ("Your order has not been placed yet.", False),
        ("Say yes and your order is placed once it is confirmed.", False),
        ("No order was placed.", False),
    ],
)
def test_a_claim_to_have_ordered_is_noticed(reply, claimed):
    assert says_ordered(reply) == claimed


@pytest.mark.parametrize(
    ("reply", "asks"),
    [
        ("Your cart is ₹272. Shall I place the order?", True),
        ("Do you want me to place your order now?", True),
        ("Your cart is now ₹240. Shall I order it?", False),
        ("I can't place the order. Want something else?", False),
    ],
)
def test_asking_to_place_the_order_is_noticed(reply, asks):
    assert asks_to_place(reply) == asks
