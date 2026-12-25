import uuid
from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.auth.dependencies import CurrentProfile
from app.db import Db
from app.orders import service
from app.orders.schemas import OrderOut, PlaceOrderIn, PreviewIn, PreviewOut
from app.orders.stream import order_events

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/preview")
def preview_order(profile: CurrentProfile, db: Db, limits: PreviewIn | None = None) -> PreviewOut:
    return service.preview(db, profile, limits or PreviewIn())


@router.post("", status_code=201)
def place_order(data: PlaceOrderIn, profile: CurrentProfile, db: Db) -> list[OrderOut]:
    return service.place(db, profile, data.confirmation_id)


@router.get("")
def list_orders(profile: CurrentProfile, db: Db, limit: Annotated[int, Query(ge=1, le=50)] = 20) -> list[OrderOut]:
    return service.list_orders(db, profile, limit)


@router.get("/{order_id}")
def track_order(order_id: uuid.UUID, profile: CurrentProfile, db: Db) -> OrderOut:
    return service.track(db, profile, order_id)


@router.post("/{order_id}/cancel")
def cancel_order(order_id: uuid.UUID, profile: CurrentProfile, db: Db) -> OrderOut:
    return service.cancel(db, profile, order_id)


@router.get("/{order_id}/events", response_class=StreamingResponse)
def stream_order(order_id: uuid.UUID, profile: CurrentProfile, db: Db) -> StreamingResponse:
    service.track(db, profile, order_id)  # 404 before the stream starts
    db.close()  # the stream opens its own short sessions
    return StreamingResponse(
        order_events(profile, order_id), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
    )
