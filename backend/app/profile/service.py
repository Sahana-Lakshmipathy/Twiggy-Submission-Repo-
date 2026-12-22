from sqlalchemy.orm import Session

from app.profile.models import Profile
from app.profile.schemas import ProfileIn


def replace_profile(db: Session, profile: Profile, data: ProfileIn) -> Profile:
    for field, value in data.model_dump().items():
        setattr(profile, field, value)
    db.commit()
    return profile
