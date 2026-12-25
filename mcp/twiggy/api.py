"""The two plain HTTP endpoints. Everything else is the backend's."""

from anyio import to_thread
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from . import backend


async def health(request: Request):
    return JSONResponse({"status": "ok"})


async def eval_token(request: Request):
    """Passed on to the backend, so that a tester needs only this server's address."""
    try:
        profile = await request.json()
        return JSONResponse(await to_thread.run_sync(lambda: backend.call("POST", "/api/eval/token", json=profile)))
    except ValueError:
        return JSONResponse({"error": "Send JSON."}, 422)
    except backend.Refused as error:
        return JSONResponse({"error": str(error)}, error.status)


routes = [Route("/health", health), Route("/api/eval/token", eval_token, methods=["POST"])]
