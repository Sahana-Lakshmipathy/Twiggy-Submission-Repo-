from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.auth.dependencies import CurrentProfile
from app.db import Db
from app.errors import AppError
from app.ratelimit import RateLimit
from app.speech import service

MAX_BYTES = 4_000_000  # Lambda takes 6 MB, and audio grows by a third on the way in
KINDS = ("webm", "mp4", "ogg", "wav")  # what browsers record

router = APIRouter(prefix="/api", tags=["speech"])
speech_limit = RateLimit("speech", 20)


class Transcript(BaseModel):
    text: str


async def recording(request: Request) -> tuple[bytes, str]:
    """The body and its kind, such as webm. Stops reading once it is too large."""
    kind = request.headers.get("content-type", "").split(";")[0].removeprefix("audio/")
    if kind not in KINDS:
        raise AppError(415, "not_audio", f"Send audio as one of: {', '.join(KINDS)}")
    audio = bytearray()
    async for chunk in request.stream():
        audio += chunk
        if len(audio) > MAX_BYTES:
            raise AppError(413, "too_long", "That recording is too long")
    return bytes(audio), kind


@router.post("/transcribe", dependencies=[Depends(speech_limit)])
def transcribe(_: CurrentProfile, audio: Annotated[tuple[bytes, str], Depends(recording)], db: Db) -> Transcript:
    db.close()  # don't hold a connection while the model listens
    return Transcript(text=service.transcribe(*audio))
