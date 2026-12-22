from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

from app.profile.schemas import ProfileIn

Username = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[A-Za-z0-9_]{3,32}$")]


class SignupIn(BaseModel):
    username: Username
    password: str = Field(min_length=8, max_length=128)
    profile: ProfileIn


class LoginIn(BaseModel):
    username: Username
    password: str = Field(max_length=128)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime


class EvalTokenOut(BaseModel):
    token: str
