"""Server-sent events for live order tracking."""

import asyncio
import uuid
from collections.abc import AsyncIterator

from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.db import get_engine
from app.orders import service
from app.orders.schemas import OrderOut
from app.orders.simulator import FINAL
from app.profile.models import Profile

POLL_SECONDS = 2
MAX_POLLS = 900  # half an hour


async def order_events(profile: Profile, order_id: uuid.UUID) -> AsyncIterator[str]:
    """Send the order whenever its status changes, until it is final. No connection is held between polls."""
    last_status = None
    for _ in range(MAX_POLLS):
        order = await run_in_threadpool(_read, profile, order_id)
        if order.status != last_status:
            last_status = order.status
            yield f"event: status\ndata: {order.model_dump_json()}\n\n"
        else:
            yield ": keep-alive\n\n"
        if order.status in FINAL:
            return
        await asyncio.sleep(POLL_SECONDS)


def _read(profile: Profile, order_id: uuid.UUID) -> OrderOut:
    with Session(get_engine(), expire_on_commit=False) as db:
        return OrderOut.model_validate(service.track(db, profile, order_id))
