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


def current_profile(token: BearerToken, db: Db) -> Profile:
    profile = service.find_profile(db, token)
    if profile is None:
        raise AppError(401, "unauthenticated", "Token is invalid or expired")
    return profile


# Every user-owned route depends on this; its user_id is the only identity services ever see.
CurrentProfile = Annotated[Profile, Depends(current_profile)]
