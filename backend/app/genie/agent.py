"""Genie's loop: ask a model, run the tools it wants, and stream its answer."""

import json
import logging
import re
from collections.abc import Iterator

from app.config import get_settings
from app.errors import AppError
from app.genie.grounding import invented_amounts
from app.genie.llm import Model, ModelUnavailable, get_models
from app.genie.prompt import system_prompt
from app.genie.schemas import ChatMessage
from app.genie.tools import DEFINITIONS, TOOLS, Toolbox
from app.guardrails.service import LARGE_ORDER_TOTAL
from app.profile.models import Profile

MAX_TOOL_ROUNDS = 3
MAX_CARDS = 6

Event = tuple[str, dict]
log = logging.getLogger(__name__)


def choose_models(name: str | None) -> list[Model]:
    """The models that may answer: all of them in order, or only the one asked for."""
    models = get_models()
    if not models:
        raise AppError(503, "genie_offline", "Genie isn't connected to an AI model yet. Search and filters still work.")
    if name is None:
        return models
    if chosen := [model for model in models if model.name == name]:
        return chosen
    raise AppError(422, "unknown_model", "Genie doesn't have that model. Pick another one.")


def answer(models: list[Model], profile: Profile, conversation: list[ChatMessage]) -> Iterator[Event]:
    """Events for one reply: `status` for each step, `tool` for each lookup, `text`, then `done` or `error`.

    When a model is busy the next one starts the reply over. That is safe because the tools only read.
    """
    for model in models:
        if model.is_resting:
            continue
        try:
            yield from _reply(model, profile, conversation)
            return
        except ModelUnavailable:
            yield "status", {"text": "Thinking a little longer"}
    problem = "Genie has a lot of questions right now. Try again in a minute."
    if len(models) < len(get_models()):
        problem = "This model can't answer right now. Pick another one, or Auto."
    yield "error", {"code": "genie_busy", "message": problem}


def _reply(model: Model, profile: Profile, conversation: list[ChatMessage]) -> Iterator[Event]:
    version = get_settings().genie_prompt
    toolbox = Toolbox(profile)
    messages = [{"role": "system", "content": system_prompt(version, profile)}]
    messages += [message.model_dump() for message in conversation]
    evidence = [f"{profile.budget} {LARGE_ORDER_TOTAL}", *(message.content for message in conversation)]
    tool_calls = []

    for round_number in range(MAX_TOOL_ROUNDS + 1):
        may_look_up = round_number < MAX_TOOL_ROUNDS
        if not may_look_up:
            messages.append({"role": "system", "content": "No more lookups. Answer now from the results above."})
        marks = DishMarks()
        stream = model.stream(messages, DEFINITIONS, use_tools=may_look_up)
        message = yield from _visible(stream, marks)
        calls = message.get("tool_calls")
        messages.append(message)
        if not calls:
            prices = [dish.price for dish in toolbox.found.values()]
            invented = invented_amounts(message["content"], "\n".join(evidence), prices)
            if not invented:
                break
            log.warning("%s made up a price", model.name)
            yield "status", {"text": "Checking the prices"}
            made_up = ", ".join(f"₹{amount}" for amount in invented)
            messages.append({"role": "system", "content": f"No tool returned {made_up}. Reply again without it."})
            continue
        for call in calls:
            name, arguments = call["function"]["name"], call["function"]["arguments"]
            yield "status", {"text": TOOLS[name][1] if name in TOOLS else "Thinking"}
            result = toolbox.run(name, arguments)
            evidence.append(result)
            if toolbox.summary:
                shown = {"name": name, "label": TOOLS[name][1], "arguments": _readable(arguments)}
                tool_calls.append(shown | {"summary": toolbox.summary})
                yield "tool", tool_calls[-1]
            messages.append({"role": "tool", "tool_call_id": call["id"], "content": result})
    else:
        raise ModelUnavailable(f"{model.name} did not reach an answer it could back up")

    marked = [toolbox.found[id_] for id_ in marks.ids if id_ in toolbox.found]
    named = [dish for dish in toolbox.found.values() if dish.name in marks.text]
    dishes = (marked or named)[:MAX_CARDS]  # smaller models sometimes forget the ids
    log.info("answered by %s with prompt %s after %s tool rounds", model.name, version, round_number)
    yield (
        "done",
        {
            "reply": marks.text.strip(),
            "dishes": [dish.model_dump() for dish in dishes],
            "tool_calls": tool_calls,
            "model": model.name,
            "prompt": version,
        },
    )


def _readable(arguments: str) -> dict:
    """What the model asked a tool for, without the fields it left empty or off."""
    try:
        asked = json.loads(arguments or "{}")
    except ValueError:
        return {}
    if not isinstance(asked, dict):
        return {}
    return {key: value for key, value in asked.items() if value not in (None, False, [])}


def _visible(stream, marks: DishMarks):
    """Pass text on without the dish ids, and return what the stream returns."""
    while True:
        try:
            shown = marks.feed(next(stream))
        except StopIteration as end:
            if rest := marks.finish():
                yield "text", {"text": rest}
            return end.value
        if shown:
            yield "text", {"text": shown}


class DishMarks:
    """Takes ids such as [D0123] out of streamed text and collects them, even when one arrives in pieces."""

    WHOLE = re.compile(r"\s*[\[(【]\s*(D\d+(?:,\s*D\d+)*)\s*[\])】]")
    UNFINISHED = re.compile(r"\s*(?:[\[(【][D\d,\s]*)?$")

    def __init__(self):
        self.ids: list[str] = []
        self.text = ""
        self._held = ""

    def feed(self, piece: str) -> str:
        self._held = self.WHOLE.sub(self._collect, self._held + piece)
        safe = self.UNFINISHED.search(self._held).start()
        shown, self._held = self._held[:safe], self._held[safe:]
        self.text += shown
        return shown

    def finish(self) -> str:
        shown, self._held = self._held, ""
        self.text += shown
        return shown

    def _collect(self, match: re.Match) -> str:
        self.ids += [id_ for id_ in re.findall(r"D\d+", match[1]) if id_ not in self.ids]
        return ""
