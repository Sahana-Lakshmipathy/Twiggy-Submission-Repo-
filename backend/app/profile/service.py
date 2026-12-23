import uuid

from sqlalchemy.orm import Session

from app.profile.models import Profile
from app.profile.schemas import ProfileIn


def save_profile(db: Session, user_id: uuid.UUID, data: ProfileIn) -> Profile:
    """Create the user's profile, or replace all of it."""
    profile = db.merge(Profile(user_id=user_id, **data.model_dump()))
    db.commit()
    return profile
