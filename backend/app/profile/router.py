from fastapi import APIRouter

from app.auth.dependencies import CurrentAccount, CurrentProfile
from app.db import Db
from app.profile import service
from app.profile.schemas import ProfileIn, ProfileOut

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("")
def read_profile(profile: CurrentProfile) -> ProfileOut:
    return profile


@router.put("")
def save_profile(data: ProfileIn, account: CurrentAccount, db: Db) -> ProfileOut:
    return service.save_profile(db, account.user_id, data)
