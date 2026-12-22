"""Sliding-window rate limit per client address, kept in memory (one process)."""

import time
from collections import defaultdict, deque

from fastapi import Request

from app.errors import AppError

MAX_CLIENTS = 10_000


class RateLimit:
    """FastAPI dependency allowing `limit` calls per `window` seconds from one address."""

    def __init__(self, limit: int, window: float = 60):
        self.limit, self.window = limit, window
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        self.hit(request.client.host if request.client else "unknown")

    def hit(self, client: str) -> None:
        now = time.monotonic()
        if len(self._hits) > MAX_CLIENTS:
            self._drop_idle(now)
        hits = self._hits[client]
        while hits and hits[0] <= now - self.window:
            hits.popleft()
        if len(hits) >= self.limit:
            raise AppError(429, "rate_limited", "Too many attempts, try again in a minute")
        hits.append(now)

    def _drop_idle(self, now: float) -> None:
        for client in [c for c, hits in self._hits.items() if not hits or hits[-1] <= now - self.window]:
            del self._hits[client]
