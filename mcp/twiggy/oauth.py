"""OAuth sign-in for clients such as Claude's website. The MCP SDK handles the protocol; this file stores the
clients and codes, and shows the sign-in page. The token it issues is the same kind /api/eval/token returns."""

import hashlib
import secrets
import time
from html import escape
from urllib.parse import urlparse

from anyio import to_thread
from mcp.server.auth.provider import (AccessToken, AuthorizationCode, OAuthAuthorizationServerProvider, TokenError,
                                      construct_redirect_uri)
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken
from pydantic import ValidationError
from starlette.responses import HTMLResponse, RedirectResponse
from starlette.routing import Route

from . import accounts
from . import store as storage
from .catalog import CITIES, KNOWN_ALLERGENS
from .models import Credentials, SignUp
from .service import TwiggyError

SIGN_IN_SECONDS = 15 * 60
CODE_SECONDS = 5 * 60


async def _get(key):
    return await to_thread.run_sync(storage.store.get, key)


async def _put(key, doc, seconds, version=0) -> bool:
    return await to_thread.run_sync(storage.store.put, key, doc, version, time.time() + seconds)


def _code_key(code: str) -> str:
    return "code#" + hashlib.sha256(code.encode()).hexdigest()


class Provider(OAuthAuthorizationServerProvider):
    async def get_client(self, client_id):
        doc, _ = await _get(f"client#{client_id}")
        return OAuthClientInformationFull(**doc) if doc else None

    async def register_client(self, client_info):
        await _put(f"client#{client_info.client_id}", client_info.model_dump(mode="json"), accounts.ACCOUNT_SECONDS)

    async def authorize(self, client, params):
        request_id = secrets.token_urlsafe(32)
        await _put(f"signin#{request_id}", {"client_id": client.client_id, "client_name": client.client_name,
                                            "params": params.model_dump(mode="json")}, SIGN_IN_SECONDS)
        return f"login?request={request_id}"

    async def load_authorization_code(self, client, authorization_code):
        doc, _ = await _get(_code_key(authorization_code))
        return AuthorizationCode(code=authorization_code, **doc) if doc and "used" not in doc else None

    async def exchange_authorization_code(self, client, authorization_code):
        key = _code_key(authorization_code.code)
        doc, version = await _get(key)
        # Marking it used is a conditional write, so a code works once even if two requests race.
        if not doc or "used" in doc or not await _put(key, {"used": True}, CODE_SECONDS, version):
            raise TokenError("invalid_grant", "This code was already used")
        issued = await to_thread.run_sync(accounts.issue_token, authorization_code.subject)
        return OAuthToken(access_token=issued["token"], expires_in=accounts.TOKEN_SECONDS)

    # No refresh tokens: after 7 days the user signs in again.
    async def load_refresh_token(self, client, refresh_token):
        return None

    async def load_access_token(self, token):
        user_id = await to_thread.run_sync(accounts.user_for_token, token)
        return AccessToken(token=token, client_id="twiggy", scopes=[], subject=user_id) if user_id else None


# ---------- sign-in page

STYLE = """:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:24rem;margin:8vh auto;
padding:0 1rem}label{display:block;margin:.8rem 0}input,select{font:inherit;width:100%;box-sizing:border-box;
padding:.5rem}fieldset{border:1px solid #8886;margin:.8rem 0}fieldset label{display:inline-block;margin:.2rem .8rem .2rem 0}
fieldset input{width:auto}button{font:inherit;width:100%;padding:.7rem;margin-top:.5rem;background:#1f6b45;color:#fff;
border:0;border-radius:6px}.error{color:#d0402f}"""


def _page(body: str, status=200) -> HTMLResponse:
    return HTMLResponse(
        f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        f"<title>Twiggy sign-in</title><style>{STYLE}</style><h1>Twiggy</h1>{body}</html>", status,
        {"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
         "Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})


def _options(values) -> str:
    return "".join(f'<option value="{value}">{label}</option>' for value, label in values)


def _form(request_id, pending, signing_up, error="", email="", status=200) -> HTMLResponse:
    # Anyone can register a client under any name, so the address the sign-in goes to is shown as well.
    host = urlparse(pending["params"]["redirect_uri"]).netloc or pending["params"]["redirect_uri"]
    allergens = "".join(f'<label><input type="checkbox" name="allergens" value="{a}"> {a.replace("_", " ")}</label>'
                        for a in sorted(KNOWN_ALLERGENS))
    profile = f"""
<label>Diet <select name="diet">{_options([("veg", "Vegetarian"), ("jain", "Jain"),
                                           ("eggetarian", "Vegetarian + egg"), ("nonveg", "Non-vegetarian")])}</select></label>
<fieldset><legend>Allergies</legend>{allergens}</fieldset>
<label>City <select name="city">{_options((c, c) for c in CITIES)}</select></label>
<label>Address <input name="address" maxlength="200"></label>
<label>Usual budget (₹) <input name="budget" type="number" min="1" value="500" required></label>"""
    url = f"login?request={escape(request_id)}"
    return _page(f"""
<p><b>{escape(pending["client_name"] or "An app")}</b> ({escape(host)}) wants to order food with your Twiggy account.</p>
<p class="error" role="alert">{escape(error)}</p>
<form method="post" action="{url}{"&amp;new=1" if signing_up else ""}">
<label>Email <input name="email" type="email" value="{escape(email)}" autocomplete="email" required></label>
<label>Password <input name="password" type="password" minlength="8" required
 autocomplete="{"new-password" if signing_up else "current-password"}"></label>
{profile if signing_up else ""}
<button>{"Create account and allow" if signing_up else "Sign in and allow"}</button></form>
<p>{f'<a href="{url}">I already have an account</a>' if signing_up
    else f'<a href="{url}&amp;new=1">Create an account</a>'}</p>""", status)


def _authenticate(form, signing_up) -> str:
    login = {"email": form.get("email", ""), "password": form.get("password", "")}
    if not signing_up:
        return accounts.log_in(**Credentials(**login).model_dump())
    fields = {name: form.get(name) or None for name in ("diet", "city", "address", "budget")}
    new = SignUp(**login, profile={**fields, "allergens": form.getlist("allergens")})
    return accounts.sign_up(new.email, new.password, new.profile)


async def login(request):
    request_id, signing_up = request.query_params.get("request", ""), "new" in request.query_params
    key = f"signin#{request_id}"
    pending, version = await _get(key)
    if not pending or "used" in pending:
        return _page("<p>This sign-in link has expired. Go back to your app and connect again.</p>", 400)
    if request.method == "GET":
        return _form(request_id, pending, signing_up)

    form = await request.form()
    try:
        user_id = await to_thread.run_sync(_authenticate, form, signing_up)
    except (TwiggyError, ValidationError) as error:
        message = (str(error) if isinstance(error, TwiggyError)
                   else "; ".join(f"{e['loc'][-1]}: {e['msg']}" for e in error.errors()))
        return _form(request_id, pending, signing_up, message, str(form.get("email", "")), 400)
    if not await _put(key, {"used": True}, SIGN_IN_SECONDS, version):
        return _page("<p>This sign-in was already completed.</p>", 400)

    params, code = pending["params"], secrets.token_urlsafe(32)
    await _put(_code_key(code), {
        "client_id": pending["client_id"], "subject": user_id, "scopes": params["scopes"] or [],
        "expires_at": time.time() + CODE_SECONDS, "code_challenge": params["code_challenge"],
        "redirect_uri": params["redirect_uri"], "resource": params["resource"],
        "redirect_uri_provided_explicitly": params["redirect_uri_provided_explicitly"]}, CODE_SECONDS)
    return RedirectResponse(construct_redirect_uri(params["redirect_uri"], code=code, state=params["state"]), 303)


routes = [Route("/login", login, methods=["GET", "POST"])]
