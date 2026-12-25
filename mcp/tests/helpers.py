from contextlib import asynccontextmanager

import httpx2
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from twiggy import backend, server

LOCAL = "http://localhost:8000"


@asynccontextmanager
async def web(token: str | None = None):
    """An HTTP client for a fresh app, as Lambda makes one for each request."""
    app = server.make_app()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    async with app.router.lifespan_context(app):
        transport = httpx2.ASGITransport(app=app)
        async with httpx2.AsyncClient(transport=transport, base_url=LOCAL, headers=headers, timeout=30) as client:
            yield client


class Refusal(Exception):
    pass


@asynccontextmanager
async def assistant(token: str):
    """What an AI assistant sees: call(tool, **arguments) returns the result or raises Refusal with the message."""
    async with (
        web(token) as client,
        streamable_http_client(f"{LOCAL}/mcp", http_client=client) as streams,
        ClientSession(streams[0], streams[1]) as session,
    ):
        await session.initialize()

        async def call(name: str, **arguments) -> dict:
            result = await session.call_tool(name, arguments)
            if result.is_error:
                raise Refusal(result.content[0].text)
            return result.structured_content

        call.session = session
        yield call


def web_app(token: str, method: str, path: str, **request):
    """The same user in the web app."""
    return backend.call(method, path, token, **request)
