"""A scripted stand-in for the AI model, and a chat with it through the API."""

import json

from tests.api.conftest import RESTAURANTS


class FakeModel:
    """Plays back a script: text, a list of (tool, arguments) calls, or a failure."""

    is_resting = False

    def __init__(self, *script, name="fake"):
        self.name = name
        self.script = list(script)
        self.seen: list[list[dict]] = []

    def stream(self, messages, tools, use_tools=True):
        self.seen.append(list(messages))
        turn = self.script.pop(0)
        if isinstance(turn, Exception):
            raise turn
        if isinstance(turn, str):
            yield from (turn[i : i + 4] for i in range(0, len(turn), 4))
            return {"role": "assistant", "content": turn}
        calls = [
            {"id": f"c{i}", "type": "function", "function": {"name": name, "arguments": json.dumps(arguments)}}
            for i, (name, arguments) in enumerate(turn)
        ]
        return {"role": "assistant", "content": "", "tool_calls": calls}


def say(user, *messages: str | dict, model: str | None = None) -> list[tuple[str, dict]]:
    """The events of one reply. The messages alternate; a dict is one of Genie's with more than its text."""
    roles = ("user", "assistant")
    said = [{"content": message} if isinstance(message, str) else message for message in messages]
    body = {"messages": [{"role": roles[i % 2], **message} for i, message in enumerate(said)]}
    if model:
        body["model"] = model
    response = user.http.post("/api/chat", headers=user.headers, json=body)
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/event-stream")
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return [(name.removeprefix("event: "), json.loads(data.removeprefix("data: "))) for name, data in blocks]


def menu_of(dish) -> tuple[str, dict]:
    return "get_menu", {"restaurant": RESTAURANTS[dish["restaurant_id"]]["name"]}


def cart_of(user) -> dict[str, int]:
    parts = user.call("GET", "/api/cart")["restaurants"]
    return {item["dish_id"]: item["quantity"] for part in parts for item in part["items"]}
