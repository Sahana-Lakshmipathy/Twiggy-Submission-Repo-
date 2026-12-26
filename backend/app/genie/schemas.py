from typing import Annotated, Literal

from pydantic import BaseModel, Field

DishId = Annotated[str, Field(pattern=r"^D\d{1,7}$")]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)
    dish_ids: list[DishId] = Field([], max_length=6, description="The cards shown with it, for 'add it'")
    confirmation_id: str | None = Field(None, max_length=64, description="Of the preview shown with it, for 'yes'")


class ChatIn(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=12, description="Oldest first, ending with the user's")
    model: str | None = Field(
        None, max_length=100, description="Use only this model; by default the first that is not busy"
    )
