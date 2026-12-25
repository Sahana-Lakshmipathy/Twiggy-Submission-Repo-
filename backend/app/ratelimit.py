"""Rate limit per client address, counted in the database because each Lambda instance has its own memory."""

import json
import os
from datetime import datetime, timedelta

from fastapi import Request
from sqlalchemy import DateTime, String, case, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db import Base, Db
from app.errors import AppError


class RateCount(Base):
    __tablename__ = "rate_limits"

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    hits: Mapped[int]
    resets_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class RateLimit:
    """FastAPI dependency allowing `limit` calls per `seconds` from one address. `name` keeps limits apart."""

    def __init__(self, name: str, limit: int, seconds: float = 60):
        self.name, self.limit, self.window = name, limit, timedelta(seconds=seconds)

    def __call__(self, request: Request, db: Db) -> None:
        self.hit(db, client_address(request))

    def hit(self, db: Session, client: str) -> None:
        over = RateCount.resets_at <= func.now()
        resets_at = func.now() + self.window
        count = insert(RateCount).values(key=f"{self.name}:{client}", hits=1, resets_at=resets_at)
        count = count.on_conflict_do_update(
            index_elements=["key"],
            set_={
                "hits": case((over, 1), else_=RateCount.hits + 1),
                "resets_at": case((over, resets_at), else_=RateCount.resets_at),
            },
        )
        hits = db.scalar(count.returning(RateCount.hits))
        if hits == 1:
            _forget_old_counts(db)
        db.commit()
        if hits > self.limit:
            raise AppError(429, "rate_limited", "Too many attempts, try again in a minute")


def _forget_old_counts(db: Session) -> None:
    """Skips rows another request is counting on, so two requests never wait for each other."""
    old = select(RateCount.key).where(RateCount.resets_at <= func.now()).with_for_update(skip_locked=True)
    db.execute(delete(RateCount).where(RateCount.key.in_(old)), execution_options={"synchronize_session": False})


def client_address(request: Request) -> str:
    """On Lambda the connection comes from the web adapter, which passes on the address AWS saw."""
    if "AWS_LAMBDA_FUNCTION_NAME" in os.environ:
        return json.loads(request.headers["x-amzn-request-context"])["http"]["sourceIp"]
    return request.client.host if request.client else "unknown"
