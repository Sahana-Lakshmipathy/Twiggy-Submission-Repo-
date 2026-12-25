"""Runs the sample intents end to end through the API: python -m evals.run [--ids 1 3 5] [--prompt v2] [--model NAME]

Uses real model calls, about two per intent, so it waits when the free plan's limits are reached.
"""

import argparse
import json
import time
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.auth.router import eval_limit
from app.config import BACKEND_DIR, DATA_DIR, get_settings
from app.genie.llm import get_models
from app.genie.router import chat_limit
from app.main import app
from app.profile.schemas import Preferences
from evals.checks import Reply, failures

RESULTS = BACKEND_DIR / "evals" / "results"
WAIT_SECONDS = 20
MAX_WAITS = 6
ENOUGH_TO_SAVE = 25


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
    with TestClient(app) as http:
        results = [run(http, intent) for intent in chosen]

    passed = sum(not result["failures"] for result in results)
    print(f"\n{passed} of {len(results)} passed with prompt {options.prompt}")
    if len(results) >= ENOUGH_TO_SAVE:
        RESULTS.mkdir(exist_ok=True)
        report = {"prompt": options.prompt, "passed": passed, "total": len(results), "results": results}
        name = f"{options.prompt}-{options.model}" if options.model else options.prompt
        path = RESULTS / f"{name.replace('/', '-')}.json"
        path.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def run(http: TestClient, intent: dict) -> dict:
    token = http.post("/api/eval/token", json=intent["profile"]).raise_for_status().json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    started = time.monotonic()
    done, steps = ask(http, headers, intent["text"])
    reply = Reply(
        text=done.get("reply", ""),
        dishes=[SimpleNamespace(**dish) for dish in done.get("dishes", [])],
        orders=http.get("/api/orders", headers=headers).json(),
        cart_total=http.get("/api/cart", headers=headers).json()["total"],
    )
    problems = failures(reply, Preferences(**intent["profile"]), intent["expect"])
    result = {
        "id": intent["id"],
        "text": intent["text"],
        "failures": problems,
        "reply": reply.text,
        "dishes": [f"{dish.id} {dish.name}, ₹{dish.price}, {dish.eta_minutes} min" for dish in reply.dishes],
        "steps": steps,
        "model": done.get("model"),
        "seconds": round(time.monotonic() - started, 1),
    }
    print(f"{'FAIL' if problems else 'pass'} {intent['id']:>2} {intent['profile']['city']}: {intent['text']}")
    print(
        f"        {reply.text}\n        {result['dishes']} {result['model']} {result['seconds']}s {problems or ''}",
        flush=True,
    )
    return result


def ask(http: TestClient, headers: dict, text: str) -> tuple[dict, list[str]]:
    """The final event and the steps before it. Waits and asks again while every model is busy."""
    for _ in range(MAX_WAITS):
        body = {"messages": [{"role": "user", "content": text}]}
        response = http.post("/api/chat", headers=headers, json=body).raise_for_status()
        events = [read_event(block) for block in response.text.strip().split("\n\n")]
        name, data = events[-1]
        if name == "done":
            return data, [event["text"] for kind, event in events if kind == "status"]
        time.sleep(WAIT_SECONDS)
    return {}, []


def read_event(block: str) -> tuple[str, dict]:
    name, data = block.split("\n", 1)
    return name.removeprefix("event: "), json.loads(data.removeprefix("data: "))


if __name__ == "__main__":
    main()
