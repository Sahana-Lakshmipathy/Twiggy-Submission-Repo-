"""Genie's loop: ask a model, run the tools it wants, and stream its answer."""

import json
import logging
import re
from collections.abc import Iterator

from app.config import get_settings
from app.errors import AppError
from app.genie.arguments import DEFINITIONS, TOOLS
from app.genie.consent import Consent, consent_in
from app.genie.grounding import asks_to_place, invented_amounts, says_changed, says_ordered
from app.genie.llm import Model, ModelUnavailable, get_models
from app.genie.ordering import Settled
from app.genie.prompt import system_prompt
from app.genie.schemas import ChatMessage
from app.genie.tools import Toolbox
from app.guardrails.service import LARGE_ORDER_TOTAL
from app.profile.models import Profile

MAX_TOOL_ROUNDS = 5  # a swap searches, removes, adds and previews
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

    When a model is busy the next one starts the reply over. See `ordering.py` for why nothing then happens twice.
    """
    consent = consent_in(conversation)
    settled: dict[str, Settled] = {}
    for model in models:
        if model.is_resting:
            continue
        try:
            yield from _reply(model, Toolbox(profile, consent, settled), conversation)
            return
        except ModelUnavailable:
            yield "status", {"text": "Thinking a little longer"}
        except AppError as error:  # the cart refused what the reply promised
            if settled:
                break
            yield "error", {"code": error.code, "message": f"I couldn't finish that. {error.message}."}
            return
    if settled:  # an order was placed or cancelled, so "try again" would be wrong
        yield "done", _finished(Toolbox(profile, consent, settled), settled)
        return
    problem = "Genie has a lot of questions right now. Try again in a minute."
    if len(models) < len(get_models()):
        problem = "This model can't answer right now. Pick another one, or Auto."
    yield "error", {"code": "genie_busy", "message": problem}


def _reply(model: Model, toolbox: Toolbox, conversation: list[ChatMessage]) -> Iterator[Event]:
    version = get_settings().genie_prompt
    profile = toolbox.profile
    messages = [{"role": "system", "content": system_prompt(version, profile)}]
    evidence = [f"{profile.budget} {LARGE_ORDER_TOTAL}", *(message.content for message in conversation)]
    if shown := [id_ for message in conversation for id_ in message.dish_ids]:
        evidence.append(toolbox.recall(shown))
        messages.append({"role": "system", "content": f"Dishes you suggested earlier:\n{evidence[-1]}"})
    evidence.append(toolbox.describe_cart())
    messages.append({"role": "system", "content": f"The user's cart now:\n{evidence[-1]}"})
    messages += [message.model_dump(include={"role", "content"}) for message in conversation]
    if note := _about_the_preview(toolbox.consent, conversation):
        messages.append({"role": "system", "content": note})
    for outcome in toolbox.settled.values():  # by a model that failed after it
        evidence.append(toolbox.use(outcome))
        messages.append({"role": "system", "content": f"Already done for this message: {evidence[-1]}"})
    tool_calls = []
    reminded = False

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
            if says_ordered(message["content"]) and not toolbox.orders:
                yield "status", {"text": "Checking your order"}
                reminder = "No order was placed in this reply. Call the right tool, or reply without saying so."
                messages.append({"role": "system", "content": reminder})
                continue
            if asks_to_place(message["content"]) and not toolbox.has_preview and not reminded:
                reminded = True
                yield "status", {"text": "Preparing your order"}
                reminder = "The user has no preview to say yes to. Call preview_order before asking that."
                messages.append({"role": "system", "content": reminder})
                continue
            if not invented and says_changed(message["content"]) and not toolbox.changes and not reminded:
                reminded = True  # once, because it may be talking about an earlier message
                yield "status", {"text": "Checking your cart"}
                reminder = "You changed nothing here. Call the cart's tools if the user asked for it, or don't say so."
                messages.append({"role": "system", "content": reminder})
                continue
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

    toolbox.save()
    marked = [toolbox.found[id_] for id_ in marks.ids if id_ in toolbox.found]
    named = [dish for dish in toolbox.found.values() if dish.name in marks.text]
    dishes = (marked or named)[:MAX_CARDS]  # smaller models sometimes forget the ids
    if toolbox.preview or toolbox.orders:
        dishes = []  # they are listed there
    log.info("answered by %s with prompt %s after %s tool rounds", model.name, version, round_number)
    yield (
        "done",
        {
            "reply": "\n".join(dict.fromkeys(marks.text.strip().splitlines())),  # Luna sometimes says it twice
            "dishes": [dish.model_dump() for dish in dishes],
            "tool_calls": tool_calls,
            **_outcome(toolbox),
            "model": model.name,
            "prompt": version,
        },
    )


def _about_the_preview(consent: Consent, conversation: list[ChatMessage]) -> str | None:
    if consent.confirmation_id:
        return "The user has just said yes to the preview. Call place_order."
    if consent.drops_preview:
        return (
            "The user cancels the preview, so nothing from it is ordered. Call track_order. If an earlier order was "
            "only placed or accepted, say so and ask if you should cancel that one."
        )
    if len(conversation) > 1 and conversation[-2].confirmation_id:
        return "The user was shown a preview and has not clearly said yes to it, so it can't be placed now."
    return None


def _outcome(toolbox: Toolbox) -> dict:
    """The preview to say yes to, and the orders to follow."""
    return {
        "preview": toolbox.preview and toolbox.preview.model_dump(mode="json"),
        "orders": [order.model_dump(mode="json") for order in toolbox.orders],
    }


def _finished(toolbox: Toolbox, settled: dict[str, Settled]) -> dict:
    """The reply when every model failed after the order went through."""
    tool_calls = []
    for name, outcome in settled.items():
        toolbox.use(outcome)
        tool_calls.append({"name": name, "label": TOOLS[name][1], "arguments": {}, "summary": outcome.summary})
    reply = "Your order needs a second yes." if toolbox.preview else "That's done. Here is your order."
    return {"reply": reply, "dishes": [], "tool_calls": tool_calls, **_outcome(toolbox)}


def _readable(arguments: str) -> dict:
    """What the model asked a tool for, without the fields it left empty or off."""
    try:
        asked = json.loads(arguments or "{}")
    except ValueError:
        return {}
    if not isinstance(asked, dict):
        return {}
    return {key: value for key, value in asked.items() if key != "dish_id" and value not in (None, False, [])}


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
    PLAIN = str.maketrans("\u00a0\u2009\u202f\u2011", "   -")  # GPT-OSS writes "75\u202fmin", which looks like "75min"
    UNFINISHED = re.compile(r"\s*(?:[\[(【][D\d,\s]*)?$")

    def __init__(self):
        self.ids: list[str] = []
        self.text = ""
        self._held = ""

    def feed(self, piece: str) -> str:
        self._held = self.WHOLE.sub(self._collect, self._held + piece.translate(self.PLAIN))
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
