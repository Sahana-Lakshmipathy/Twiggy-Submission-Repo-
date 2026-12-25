import json
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select, update
from starlette.requests import Request

from app.errors import AppError
from app.ratelimit import RateCount, RateLimit, client_address


def test_a_limit_blocks_then_recovers(db):
    limit, other = RateLimit("blocks", 2), RateLimit("other", 2)
    limit.hit(db, "a")
    limit.hit(db, "a")
    with pytest.raises(AppError) as error:
        limit.hit(db, "a")
    assert error.value.status == 429
    limit.hit(db, "b")
    other.hit(db, "a")
    past = datetime.now(UTC) - timedelta(seconds=1)
    db.execute(update(RateCount).where(RateCount.key == "blocks:a").values(resets_at=past))
    limit.hit(db, "a")
    limit.hit(db, "a")


def test_old_counts_are_deleted(db):
    RateLimit("old", 1, seconds=-1).hit(db, "a")
    RateLimit("new", 1).hit(db, "a")
    assert db.scalar(select(func.count()).where(RateCount.key == "old:a")) == 0


def test_on_lambda_the_address_is_the_one_aws_saw(monkeypatch):
    context = json.dumps({"http": {"sourceIp": "203.0.113.9"}}).encode()
    headers = [(b"x-amzn-request-context", context)]
    request = Request({"type": "http", "headers": headers, "client": ("127.0.0.1", 1)})
    assert client_address(request) == "127.0.0.1"  # anyone could send that header elsewhere
    monkeypatch.setenv("AWS_LAMBDA_FUNCTION_NAME", "twiggy")
    assert client_address(request) == "203.0.113.9"
