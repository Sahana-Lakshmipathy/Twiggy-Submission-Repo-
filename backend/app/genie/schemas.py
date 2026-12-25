from typing import Literal

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class ChatIn(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=12, description="Oldest first, ending with the user's")
    model: str | None = Field(
        None, max_length=100, description="Use only this model; by default the first that is not busy"
    )
