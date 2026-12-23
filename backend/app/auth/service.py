import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import NamedTuple

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import AuthToken, User
from app.auth.schemas import LoginIn, SignupIn, TokenOut
from app.auth.security import hash_password, hash_token, new_token, verify_password
from app.cart.models import Cart
from app.config import get_settings
from app.errors import AppError
from app.profile.models import Profile
from app.profile.schemas import Preferences, ProfileIn


class Account(NamedTuple):
    user_id: uuid.UUID
    profile: Profile | None


def signup(db: Session, data: SignupIn) -> TokenOut:
    """The account only. The user fills in a profile next, and can't shop without one."""
    user = User(username=data.username, email=data.email, password_hash=hash_password(data.password))
    return _create_user(db, user)


def login(db: Session, data: LoginIn) -> TokenOut:
    user = db.scalar(select(User).where(User.username == data.username))
    if not verify_password(data.password, user and user.password_hash):
        raise AppError(401, "invalid_credentials", "Invalid username or password")
    db.execute(delete(AuthToken).where(AuthToken.user_id == user.id, AuthToken.expires_at <= datetime.now(UTC)))
    token = _issue_token(db, user)
    db.commit()
    return token


def logout(db: Session, token: str) -> None:
    db.execute(delete(AuthToken).where(AuthToken.token_hash == hash_token(token)))
    db.commit()


def create_eval_user(db: Session, preferences: Preferences) -> TokenOut:
    """A fresh password-less user for the automated tests."""
    user = User(username=f"eval_{secrets.token_hex(12)}")
    return _create_user(db, user, ProfileIn(**preferences.model_dump()))


def find_account(db: Session, token: str) -> Account | None:
    """The user behind an unexpired token, with their profile if they have filled it in."""
    row = db.execute(
        select(AuthToken.user_id, Profile)
        .outerjoin(Profile, Profile.user_id == AuthToken.user_id)
        .where(AuthToken.token_hash == hash_token(token), AuthToken.expires_at > datetime.now(UTC))
    ).one_or_none()
    return row and Account(*row)


def _create_user(db: Session, user: User, profile: ProfileIn | None = None) -> TokenOut:
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:
        db.rollback()
        if error.orig.diag.constraint_name == "users_email_key":
            raise AppError(409, "email_taken", "An account with this email already exists") from None
        raise AppError(409, "username_taken", "Username already taken") from None
    db.add(Cart(user_id=user.id))
    if profile:
        db.add(Profile(user_id=user.id, **profile.model_dump()))
    token = _issue_token(db, user)
    db.commit()
    return token


def _issue_token(db: Session, user: User) -> TokenOut:
    token = new_token()
    expires_at = datetime.now(UTC) + timedelta(minutes=get_settings().token_ttl_minutes)
    db.add(AuthToken(token_hash=hash_token(token), user_id=user.id, expires_at=expires_at))
    return TokenOut(access_token=token, expires_at=expires_at)
