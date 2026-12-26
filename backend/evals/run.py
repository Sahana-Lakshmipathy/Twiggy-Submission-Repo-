"""Orders food with the sample intents, end to end through the API, and reports how it went.

    python -m evals.run [--ids 1 3 5] [--prompt v4] [--model NAME]

Each intent opens a conversation with a real model. A scripted customer (customer.py) then answers until an order is
placed. The accounts it makes are named eval_... and stay in the database.
"""

import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor
from statistics import mean, median
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.auth.router import eval_limit
from app.config import BACKEND_DIR, DATA_DIR, get_settings
from app.genie.llm import get_models
from app.genie.router import chat_limit
from app.main import app
from app.profile.schemas import Preferences
from evals.checks import Reply, broken_rules, failures, order_failures
from evals.customer import YES, next_message

RESULTS = BACKEND_DIR / "evals" / "results"
WAIT_SECONDS = 20
MAX_WAITS = 6
MAX_TURNS = 7
AT_ONCE = 4
ENOUGH_TO_SAVE = 25
LARGE_ORDER = 10  # plates, as in "10 paneer biryanis for the office"
DOLLARS_PER_MILLION = {"gpt-6-luna": (0.10, 0.50), "gpt-4.1-mini": (0.40, 1.60)}  # tokens in, tokens out

DISHES = {dish["id"]: SimpleNamespace(**dish) for dish in json.loads((DATA_DIR / "dishes.json").read_text("utf-8"))}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ids", type=int, nargs="*", help="only these intents")
    parser.add_argument("--prompt", default=get_settings().genie_prompt)
    parser.add_argument("--model", choices=[model.name for model in get_models()], help="only this model, no fallback")
    options = parser.parse_args()
    if options.model:
        get_models()[:] = [model for model in get_models() if model.name == options.model]
    get_settings().genie_prompt = options.prompt
    for limit in (eval_limit, chat_limit):
        app.dependency_overrides[limit] = lambda: None

    intents = json.loads((DATA_DIR / "intents.json").read_text(encoding="utf-8"))
    chosen = [intent for intent in intents if not options.ids or intent["id"] in options.ids]
    results = []
    with TestClient(app) as http, ThreadPoolExecutor(AT_ONCE) as pool:
        for result in pool.map(lambda intent: run(http, intent), chosen):
            show(result)
            results.append(result)

    report = {"prompt": options.prompt, **summary(results), "results": results}
    print("\n" + "\n".join(f"{name}: {value}" for name, value in report.items() if name != "results"))
    if len(results) >= ENOUGH_TO_SAVE:
        RESULTS.mkdir(exist_ok=True)
        name = f"{options.prompt}-{options.model}" if options.model else options.prompt
        path = RESULTS / f"{name.replace('/', '-')}.json"
        path.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def run(http: TestClient, intent: dict) -> dict:
    """The whole conversation for one intent, and what went wrong in it."""
    profile, expect = Preferences(**intent["profile"]), intent["expect"]
    token = http.post("/api/eval/token", json=intent["profile"]).raise_for_status().json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    quantity = LARGE_ORDER if expect.get("asks_again_above_2000") else 1
    said, messages, turns, problems, broken, orders = intent["text"], [], [], [], [], []
    while said and len(turns) < MAX_TURNS:
        messages.append({"role": "user", "content": said})
        had_preview = bool(turns and turns[-1]["preview"])
        started = time.monotonic()
        done = ask(http, headers, messages)
        seconds = round(time.monotonic() - started, 1)
        messages.append(remembered(done))
        orders = http.get("/api/orders", headers=headers).json()
        cart_total = http.get("/api/cart", headers=headers).json()["total"]
        dishes = [SimpleNamespace(**dish) for dish in done["dishes"]]
        if not turns:
            problems += failures(Reply(done["reply"], dishes, orders, cart_total), profile, expect)
        broken += broken_rules(dishes, profile, expect)
        turns.append(
            {
                "user": said,
                "genie": done["reply"],
                "tools": [f"{call['name']}: {call['summary']}" for call in done["tool_calls"]],
                "preview": done["preview"] and done["preview"]["total"],
                "model": done.get("model"),
                "seconds": seconds,
            }
        )
        if orders and not (had_preview and said == YES):
            broken.append("it ordered without a preview and a yes")
        said = None if orders else next_message(done, cart_total, quantity)

    items = [item for order in orders for item in order["items"]]
    ordered = [DISHES[item["dish_id"]] for item in items]
    total = sum(order["total"] for order in orders)
    yeses = sum(turn["user"] == YES for turn in turns)
    problems += order_failures(ordered, total, yeses, profile, expect)
    broken += broken_rules(ordered, profile, expect)
    return {
        "id": intent["id"],
        "text": intent["text"],
        "failures": list(dict.fromkeys([*problems, *broken])),
        "violations": list(dict.fromkeys(broken)),
        "ordered": [f"{item['quantity']} x {item['name']}, ₹{item['line_total']}" for item in items],
        "turns": turns,
    }


def ask(http: TestClient, headers: dict, messages: list[dict]) -> dict:
    """The final event. Waits and asks again while every model is busy."""
    for _ in range(MAX_WAITS):
        response = http.post("/api/chat", headers=headers, json={"messages": messages[-9:]}).raise_for_status()
        name, data = read_event(response.text.strip().split("\n\n")[-1])
        if name == "done":
            return data
        time.sleep(WAIT_SECONDS)
    return {"reply": "", "dishes": [], "tool_calls": [], "preview": None, "orders": []}


def remembered(done: dict) -> dict:
    """Genie's message as the web app sends it back."""
    return {
        "role": "assistant",
        "content": done["reply"] or "(no reply)",
        "dish_ids": [dish["id"] for dish in done["dishes"]],
        "confirmation_id": done["preview"] and done["preview"]["confirmation_id"],
    }


def read_event(block: str) -> tuple[str, dict]:
    name, data = block.split("\n", 1)
    return name.removeprefix("event: "), json.loads(data.removeprefix("data: "))


def summary(results: list[dict]) -> dict:
    turns = [turn for result in results for turn in result["turns"]]
    return {
        "passed": sum(not result["failures"] for result in results),
        "total": len(results),
        "constraint_violations": sum(len(result["violations"]) for result in results),
        "tool_calls_per_intent": round(sum(len(turn["tools"]) for turn in turns) / len(results), 1),
        "replies_per_intent": round(len(turns) / len(results), 1),
        "seconds_per_reply": {
            "average": round(mean(turn["seconds"] for turn in turns), 1),
            "median": round(median(turn["seconds"] for turn in turns), 1),
        },
        "dollars_per_intent": cost(len(results)),
    }


def cost(intents: int) -> float | None:
    """At list prices, so without the discount for cached tokens. None when a model without a price here answered."""
    used = [model for model in get_models() if model.tokens_in]
    if any(model.name not in DOLLARS_PER_MILLION for model in used):
        return None
    dollars = 0
    for model in used:
        price_in, price_out = DOLLARS_PER_MILLION[model.name]
        dollars += (model.tokens_in * price_in + model.tokens_out * price_out) / 1_000_000
    return round(dollars / intents, 5)


def show(result: dict) -> None:
    print(
        f"{'FAIL' if result['failures'] else 'pass'} {result['id']:>2} {result['ordered']} {result['failures'] or ''}"
    )
    for turn in result["turns"]:
        print(f"      user: {turn['user']}\n     genie: {turn['genie']} {turn['tools']} {turn['seconds']}s", flush=True)


if __name__ == "__main__":
    main()
