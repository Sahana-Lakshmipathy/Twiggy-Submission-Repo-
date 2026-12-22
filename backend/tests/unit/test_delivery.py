import pytest

from app.delivery.service import can_deliver, distance_km, eta_minutes


def test_distance_between_known_points():
    assert distance_km(12.97, 77.59, 12.97, 77.59) == 0
    assert distance_km(19.0760, 72.8777, 18.5204, 73.8567) == pytest.approx(120, abs=2)  # Mumbai to Pune


@pytest.mark.parametrize("prep, km, eta", [(10, 0, 10), (10, 5, 25), (10, 5.01, 26), (30, 20, 90)])
def test_eta_is_prep_plus_travel_rounded_up(prep, km, eta):
    assert eta_minutes(prep, km) == eta


def test_delivery_radius():
    assert can_deliver(20) and not can_deliver(20.1)
