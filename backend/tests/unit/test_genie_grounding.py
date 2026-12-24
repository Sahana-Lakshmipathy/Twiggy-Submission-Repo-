import pytest

from app.genie.grounding import invented_amounts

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
