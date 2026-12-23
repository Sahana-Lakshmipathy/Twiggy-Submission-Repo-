from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth import service
from app.db import Db
from app.errors import AppError
from app.profile.models import Profile

_bearer = HTTPBearer(auto_error=False)


def bearer_token(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> str:
    if credentials is None:
        raise AppError(401, "unauthenticated", "Send a bearer token")
    return credentials.credentials


BearerToken = Annotated[str, Depends(bearer_token)]


def current_account(token: BearerToken, db: Db) -> service.Account:
    account = service.find_account(db, token)
    if account is None:
        raise AppError(401, "unauthenticated", "Token is invalid or expired")
    return account


CurrentAccount = Annotated[service.Account, Depends(current_account)]


def current_profile(account: CurrentAccount) -> Profile:
    """Diet and allergies must be known before anything can be searched, added or ordered."""
    if account.profile is None:
        raise AppError(409, "profile_needed", "Tell us your diet, allergies and city first")
    return account.profile


# Every user-owned route except saving the profile depends on this; its user_id is the only identity services ever see.
CurrentProfile = Annotated[Profile, Depends(current_profile)]
