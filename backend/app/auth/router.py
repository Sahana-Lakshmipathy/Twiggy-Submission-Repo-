from fastapi import APIRouter, Depends

from app.auth import service
from app.auth.dependencies import BearerToken
from app.auth.schemas import EvalTokenOut, LoginIn, SignupIn, TokenOut
from app.config import get_settings
from app.db import Db
from app.errors import not_found
from app.profile.schemas import Preferences
from app.ratelimit import RateLimit

router = APIRouter(tags=["auth"])

login_limit = RateLimit("login", 10)
signup_limit = RateLimit("signup", 10)
eval_limit = RateLimit("eval", 120)


@router.post("/api/auth/signup", status_code=201, dependencies=[Depends(signup_limit)])
def signup(data: SignupIn, db: Db) -> TokenOut:
    return service.signup(db, data)


@router.post("/api/auth/login", dependencies=[Depends(login_limit)])
def login(data: LoginIn, db: Db) -> TokenOut:
    return service.login(db, data)


@router.post("/api/auth/logout", status_code=204)
def logout(token: BearerToken, db: Db) -> None:
    service.logout(db, token)


@router.post("/api/eval/token", dependencies=[Depends(eval_limit)])
def eval_token(preferences: Preferences, db: Db) -> EvalTokenOut:
    if not get_settings().eval_tokens_enabled:
        raise not_found("Page")
    return EvalTokenOut(token=service.create_eval_user(db, preferences).access_token)
