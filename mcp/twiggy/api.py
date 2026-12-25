"""The Commerce API and accounts. Same service functions as the MCP tools."""

import os

from anyio import to_thread
from pydantic import BaseModel, Field, ValidationError
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from . import accounts, service
from .models import Allergen, Credentials, Profile, SearchQuery, SignUp

routes = []


class CartItem(BaseModel):
    dish_id: str
    quantity: int = Field(1, ge=1, le=service.MAX_QUANTITY)


class Quantity(BaseModel):
    quantity: int = Field(ge=0, le=service.MAX_QUANTITY)


class PreviewRequest(BaseModel):
    max_total: int | None = Field(None, gt=0)
    exclude_allergens: list[Allergen] = []


class PlaceRequest(BaseModel):
    confirmation_id: str


def dump(result):
    if isinstance(result, list):
        return [dump(item) for item in result]
    return result.model_dump() if isinstance(result, BaseModel) else result


def route(method, path, *, auth=True, body=None):
    """Register handler(request, body) or, with auth, handler(request, body, run), where run(operation, ...)
    acts as the user the bearer token belongs to."""
    def register(handler):
        async def endpoint(request: Request):
            args = []
            if auth:
                scheme, _, token = request.headers.get("authorization", "").partition(" ")
                user_id = (await to_thread.run_sync(accounts.user_for_token, token)
                           if scheme.lower() == "bearer" and token else None)
                if not user_id:
                    return JSONResponse({"error": "Log in first"}, 401, {"WWW-Authenticate": "Bearer"})
                args.append(lambda operation, *a, **k: service.run(user_id, operation, *a, **k))
            try:
                data = body.model_validate_json(await request.body() or b"{}") if body else None
                return JSONResponse(dump(await to_thread.run_sync(lambda: handler(request, data, *args))))
            except ValidationError as error:
                return JSONResponse({"error": "; ".join(f"{'.'.join(map(str, e['loc'])) or 'body'}: {e['msg']}"
                                                        for e in error.errors())}, 422)
            except service.TwiggyError as error:
                return JSONResponse({"error": str(error)}, 400)
        routes.append(Route(path, endpoint, methods=[method]))
        return handler
    return register


# ---------- accounts

@route("POST", "/api/signup", auth=False, body=SignUp)
def sign_up(request, body):
    return accounts.issue_token(accounts.sign_up(body.email, body.password, body.profile))


@route("POST", "/api/login", auth=False, body=Credentials)
def log_in(request, body):
    return accounts.issue_token(accounts.log_in(body.email, body.password))


@route("POST", "/api/eval/token", auth=False, body=Profile)
def eval_token(request, body):
    if os.environ.get("EVAL_TOKENS", "on") != "on":
        raise service.TwiggyError("Test tokens are turned off.")
    return accounts.create_test_user(body)


@route("GET", "/api/profile")
def get_profile(request, body, run):
    return run(service.get_profile)


class ProfileChanges(BaseModel, extra="allow"):
    """Any fields of Profile; checked together with the saved ones."""


@route("PUT", "/api/profile", body=ProfileChanges)
def update_profile(request, body, run):
    return run(service.update_profile, body.model_dump())


# ---------- restaurants

@route("GET", "/api/restaurants")
def search(request, body, run):
    params = dict(request.query_params)
    if excluded := request.query_params.getlist("exclude_allergens"):
        params["exclude_allergens"] = excluded
    return run(service.search, **SearchQuery(**params).model_dump())


@route("GET", "/api/restaurants/{restaurant_id}/menu")
def menu(request, body, run):
    return run(service.menu, request.path_params["restaurant_id"])


# ---------- cart

@route("GET", "/api/cart")
def view_cart(request, body, run):
    return run(service.view_cart)


@route("DELETE", "/api/cart")
def clear_cart(request, body, run):
    return run(service.clear_cart)


@route("POST", "/api/cart/items", body=CartItem)
def add_to_cart(request, body, run):
    return run(service.add_to_cart, body.dish_id, body.quantity)


@route("PUT", "/api/cart/items/{dish_id}", body=Quantity)
def set_quantity(request, body, run):
    return run(service.set_quantity, request.path_params["dish_id"], body.quantity)


# ---------- orders

@route("POST", "/api/orders/preview", body=PreviewRequest)
def preview(request, body, run):
    return run(service.preview, body.max_total, body.exclude_allergens)


@route("POST", "/api/orders", body=PlaceRequest)
def place_order(request, body, run):
    return run(service.place_order, body.confirmation_id)


@route("GET", "/api/orders")
def list_orders(request, body, run):
    return run(service.list_orders)


@route("GET", "/api/orders/{order_id}")
def track_order(request, body, run):
    return run(service.track_order, request.path_params["order_id"])


@route("POST", "/api/orders/{order_id}/cancel")
def cancel_order(request, body, run):
    return run(service.cancel_order, request.path_params["order_id"])


async def health(request):
    return JSONResponse({"status": "ok"})


routes.append(Route("/health", health))
