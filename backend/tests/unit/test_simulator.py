from datetime import UTC, datetime, timedelta

import pytest

from app.orders.models import Order, OrderEvent, Status
from app.orders.simulator import advance

START = datetime(2026, 1, 1, tzinfo=UTC)
HAPPY_PATH = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]


def new_order():
    placed = OrderEvent(status=Status.PLACED, at=START)
    return Order(status=Status.PLACED, placed_at=START, prep_minutes=20, eta_minutes=35, events=[placed])


@pytest.mark.parametrize("minutes, steps", [(0, 1), (2, 2), (5, 3), (19, 3), (20, 4), (34, 4), (35, 5), (999, 5)])
def test_status_follows_the_clock(minutes, steps):
    order = new_order()
    advance(order, START + timedelta(minutes=minutes), speed=1)
    assert [e.status for e in order.events] == HAPPY_PATH[:steps]
    assert order.status == HAPPY_PATH[steps - 1]


def test_many_reads_give_the_same_history_as_one():
    often, once = new_order(), new_order()
    for minute in range(60):
        advance(often, START + timedelta(minutes=minute), speed=1)
    advance(once, START + timedelta(minutes=60), speed=1)
    assert [(e.status, e.at) for e in often.events] == [(e.status, e.at) for e in once.events]


def test_speed_compresses_time():
    order = new_order()
    advance(order, START + timedelta(minutes=3.5), speed=10)
    assert order.status == Status.DELIVERED


def test_cancelled_orders_stay_cancelled():
    order = new_order()
    order.status = Status.CANCELLED
    assert not advance(order, START + timedelta(days=1), speed=1)
    assert order.status == Status.CANCELLED
