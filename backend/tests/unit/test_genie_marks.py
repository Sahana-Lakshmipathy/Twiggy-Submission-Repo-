import pytest

from app.genie.agent import DishMarks


@pytest.mark.parametrize("size", [1, 3, 100])
@pytest.mark.parametrize(
    ("written", "shown", "ids"),
    [
        ("Pav Bhaji [D0123] is hot.", "Pav Bhaji is hot.", ["D0123"]),
        ("Try these [D0001, D0002] or [D0001]", "Try these or", ["D0001", "D0002"]),
        ("Fried rice [ D2989 ], or", "Fried rice, or", ["D2989"]),
        ("Thali [D001] too", "Thali too", ["D001"]),
        ("Idli 【D0009】, or vada", "Idli, or vada", ["D0009"]),
        ("A note [see menu] stays", "A note [see menu] stays", []),
        ("Cut off [D01", "Cut off [D01", []),
        ("Kung\u202fPao [D0001], 42\u00a0min, gluten\u2011based", "Kung Pao, 42 min, gluten-based", ["D0001"]),
    ],
)
def test_ids_are_hidden_and_collected_however_the_text_is_split(size, written, shown, ids):
    marks = DishMarks()
    pieces = [marks.feed(written[i : i + size]) for i in range(0, len(written), size)]
    assert "".join([*pieces, marks.finish()]) == shown == marks.text
    assert marks.ids == ids
