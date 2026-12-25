"""Users, passwords and bearer tokens. Passwords and tokens are stored only as hashes."""

import base64
import hashlib
import secrets
import time

from . import store as storage
from .models import Profile
from .service import TwiggyError, iso

DAY = 24 * 3600
TOKEN_SECONDS = 7 * DAY
ACCOUNT_SECONDS = 3650 * DAY
MAX_FAILED_LOGINS = 5
LOCK_SECONDS = 15 * 60


def _token_key(token: str) -> str:
    return "token#" + hashlib.sha256(token.encode()).hexdigest()


def _hash_password(password: str, salt: bytes) -> str:
    return base64.b64encode(hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)).decode()


def _create_user(user_id: str, profile: Profile, lifetime: int):
    expires = time.time() + lifetime
    storage.store.put(f"user#{user_id}", {"profile": profile.model_dump(), "cart": {}, "confirmation": None,
                                          "orders": [], "expires": expires}, 0, expires)


def issue_token(user_id: str) -> dict:
    token, expires = "twg_" + secrets.token_urlsafe(32), time.time() + TOKEN_SECONDS
    storage.store.put(_token_key(token), {"user_id": user_id}, 0, expires)
    return {"token": token, "expires_at": iso(expires)}


def create_test_user(profile: Profile) -> dict:
    user_id = secrets.token_hex(8)
    _create_user(user_id, profile, TOKEN_SECONDS)
    return issue_token(user_id)


def sign_up(email: str, password: str, profile: Profile) -> str:
    """Create the account and return its user id."""
    user_id, salt = secrets.token_hex(8), secrets.token_bytes(16)
    account = {"user_id": user_id, "salt": base64.b64encode(salt).decode(),
               "password": _hash_password(password, salt), "failed": 0, "locked_until": 0}
    # Written only if the email is new, so two sign-ups cannot share one.
    if not storage.store.put(f"email#{email}", account, 0, time.time() + ACCOUNT_SECONDS):
        raise TwiggyError("This email already has an account. Log in instead.")
    _create_user(user_id, profile, ACCOUNT_SECONDS)
    return user_id


def log_in(email: str, password: str) -> str:
    """Check the password and return the user id."""
    key = f"email#{email}"
    account, version = storage.store.get(key)
    if account and account["locked_until"] > time.time():
        raise TwiggyError("Too many failed attempts. Try again in 15 minutes.")
    # Hash even for an unknown email, so response time does not reveal which emails exist.
    given = _hash_password(password, base64.b64decode(account["salt"]) if account else b"0" * 16)
    if account and secrets.compare_digest(given, account["password"]):
        if account["failed"]:
            storage.store.put(key, {**account, "failed": 0}, version, time.time() + ACCOUNT_SECONDS)
        return account["user_id"]
    if account:
        failed = account["failed"] + 1
        locked = failed >= MAX_FAILED_LOGINS
        storage.store.put(key, {**account, "failed": 0 if locked else failed,
                                "locked_until": time.time() + LOCK_SECONDS if locked else 0},
                          version, time.time() + ACCOUNT_SECONDS)
    raise TwiggyError("Wrong email or password.")


def user_for_token(token: str) -> str | None:
    doc, _ = storage.store.get(_token_key(token))
    return doc["user_id"] if doc else None
