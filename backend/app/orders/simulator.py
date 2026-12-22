"""Moves an order through its lifecycle by the clock.

There is no background job: whoever reads an order first records the steps that are due.
The result is the same after a restart and an idle database can sleep.
"""

from datetime import datetime, timedelta

from app.orders.models import Order, OrderEvent, Status

ACCEPT_MINUTES = 2
START_COOKING_MINUTES = 5
FINAL = {Status.DELIVERED, Status.CANCELLED}
CANCELLABLE = {Status.PLACED, Status.ACCEPTED}


def timeline(order: Order, speed: float) -> list[tuple[Status, datetime]]:
    """When each step after PLACED happens. `speed` is simulated minutes per real minute."""
    steps = [
        (Status.ACCEPTED, ACCEPT_MINUTES),
        (Status.PREPARING, START_COOKING_MINUTES),
        (Status.OUT_FOR_DELIVERY, max(order.prep_minutes, START_COOKING_MINUTES)),
        (Status.DELIVERED, max(order.eta_minutes, START_COOKING_MINUTES)),
    ]
    return [(status, order.placed_at + timedelta(minutes=minutes / speed)) for status, minutes in steps]


def advance(order: Order, now: datetime, speed: float) -> bool:
    """Record every step due by `now`. Returns whether anything changed."""
    if order.status in FINAL:
        return False
    recorded = {event.status for event in order.events}
    due = [(status, at) for status, at in timeline(order, speed) if at <= now and status not in recorded]
    for status, at in due:
        order.events.append(OrderEvent(status=status, at=at))
        order.status = status
    return bool(due)
