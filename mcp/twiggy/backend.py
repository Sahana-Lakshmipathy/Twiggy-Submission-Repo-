"""Calls the Twiggy backend, which owns the accounts, carts, orders and every rule."""

import os

import httpx2

URL = os.environ.get("BACKEND_URL", "http://localhost:8001").rstrip("/")
http = httpx2.Client(base_url=URL, timeout=25)  # API Gateway gives up after 29 seconds


class Refused(Exception):
    """The backend said no. The message is written for the assistant or the person to act on."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def call(method: str, path: str, token: str | None = None, **request):
    """The JSON answer. `token` is the user's own, so the backend decides what it may reach."""
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    try:
        response = http.request(method, path, headers=headers, **request)
    except httpx2.TransportError:
        raise Refused(503, "Twiggy can't be reached right now. Try again in a minute.") from None
    if response.is_success:
        return response.json()
    raise Refused(response.status_code, _reason(response))


def _reason(response: httpx2.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        return "Twiggy had a problem. Try again in a minute."
    if "detail" in body:  # malformed input
        problems = body["detail"] if isinstance(body["detail"], list) else []
        return "; ".join(f"{p['loc'][-1]}: {p['msg']}" for p in problems) or "Twiggy didn't understand that."
    error = body["error"]
    reasons = [problem["message"] for problem in error.get("problems", [])] or [error["message"]]
    if "confirmation_id" in error:
        reasons.append(f"The new confirmation_id is {error['confirmation_id']}")
    return ". ".join(reasons) + "."
