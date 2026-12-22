from fastapi import APIRouter

from app.auth.dependencies import CurrentProfile
from app.db import Db
from app.profile import service
from app.profile.schemas import ProfileIn, ProfileOut

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("")
def read_profile(profile: CurrentProfile) -> ProfileOut:
    return profile


@router.put("")
def replace_profile(data: ProfileIn, profile: CurrentProfile, db: Db) -> ProfileOut:
    return service.replace_profile(db, profile, data)
