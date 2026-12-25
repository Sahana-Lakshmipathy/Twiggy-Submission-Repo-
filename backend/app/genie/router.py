import json
from collections.abc import Iterator

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.auth.dependencies import CurrentProfile
from app.db import Db
from app.genie import agent
from app.genie.llm import get_models
from app.genie.schemas import ChatIn
from app.ratelimit import RateLimit

router = APIRouter(prefix="/api", tags=["genie"])
chat_limit = RateLimit("chat", 20)


@router.get("/chat/models")
def models(_: CurrentProfile) -> list[str]:
    """The names a chat can ask for, in the order they are tried."""
    return [model.name for model in get_models()]


@router.post("/chat", response_class=StreamingResponse, dependencies=[Depends(chat_limit)])
def chat(data: ChatIn, profile: CurrentProfile, db: Db) -> StreamingResponse:
    chosen = agent.choose_models(data.model)  # a plain error before the stream starts
    db.close()  # each tool opens its own short session
    return StreamingResponse(
        _server_sent(agent.answer(chosen, profile, data.messages)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache"},
    )


def _server_sent(events: Iterator[agent.Event]) -> Iterator[str]:
    for name, data in events:
        yield f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
