import secrets
from datetime import UTC, datetime, timedelta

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


def signup(db: Session, data: SignupIn) -> TokenOut:
    return _create_user(db, data.username, hash_password(data.password), data.profile)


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
    profile = ProfileIn(**preferences.model_dump())
    return _create_user(db, f"eval_{secrets.token_hex(12)}", None, profile)


def find_profile(db: Session, token: str) -> Profile | None:
    """The profile behind an unexpired token."""
    return db.scalar(
        select(Profile)
        .join(AuthToken, AuthToken.user_id == Profile.user_id)
        .where(AuthToken.token_hash == hash_token(token), AuthToken.expires_at > datetime.now(UTC))
    )


def _create_user(db: Session, username: str, password_hash: str | None, profile: ProfileIn) -> TokenOut:
    user = User(username=username, password_hash=password_hash)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "username_taken", "Username already taken") from None
    db.add_all([Profile(user_id=user.id, **profile.model_dump()), Cart(user_id=user.id)])
    token = _issue_token(db, user)
    db.commit()
    return token


def _issue_token(db: Session, user: User) -> TokenOut:
    token = new_token()
    expires_at = datetime.now(UTC) + timedelta(minutes=get_settings().token_ttl_minutes)
    db.add(AuthToken(token_hash=hash_token(token), user_id=user.id, expires_at=expires_at))
    return TokenOut(access_token=token, expires_at=expires_at)
