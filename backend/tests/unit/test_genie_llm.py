import json
from types import SimpleNamespace

import httpx
import pytest
from openai import OpenAI
from pydantic import SecretStr

from app.config import Settings
from app.genie import llm
from app.genie.llm import Model, ModelUnavailable

HELLO = [{"role": "user", "content": "hi"}]


def model(handler) -> Model:
    transport = httpx.Client(transport=httpx.MockTransport(handler))
    return Model("m", OpenAI(base_url="http://model.test", api_key="k", max_retries=0, http_client=transport), {})


def streamed(*deltas: dict):
    chunks = [{"id": "1", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": d}]} for d in deltas]
    body = "".join(f"data: {json.dumps(chunk)}\n\n" for chunk in chunks) + "data: [DONE]\n\n"
    return lambda request: httpx.Response(200, text=body, headers={"content-type": "text/event-stream"})


def run(model: Model, **kwargs) -> tuple[list[str], dict]:
    pieces, stream = [], model.stream(HELLO, [], **kwargs)
    while True:
        try:
            pieces.append(next(stream))
        except StopIteration as end:
            return pieces, end.value


def test_text_arrives_in_pieces_and_is_returned_whole():
    pieces, message = run(model(streamed({"content": "Hel"}, {"content": "lo"})))
    assert pieces == ["Hel", "lo"]
    assert message == {"role": "assistant", "content": "Hello"}


def test_the_tokens_used_are_counted():
    usage = {"prompt_tokens": 90, "completion_tokens": 7, "total_tokens": 97}
    chunks = [
        {"id": "1", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": "Hi"}}]},
        {"id": "1", "object": "chat.completion.chunk", "choices": [], "usage": usage},
    ]
    body = "".join(f"data: {json.dumps(chunk)}\n\n" for chunk in chunks) + "data: [DONE]\n\n"
    counted = model(lambda request: httpx.Response(200, text=body, headers={"content-type": "text/event-stream"}))
    run(counted)
    run(counted)
    assert (counted.tokens_in, counted.tokens_out) == (180, 14)


def test_a_tool_call_in_pieces_is_put_together_and_keeps_extra_fields():
    signature = {"google": {"thought_signature": "abc"}}
    first = {"index": 0, "id": "c1", "function": {"name": "get_menu", "arguments": '{"a"'}, "extra_content": signature}
    rest = {"index": 0, "function": {"arguments": ": 1}"}}
    second = {"index": 1, "id": "c2", "function": {"name": "get_cart"}}
    _, message = run(model(streamed({"tool_calls": [first]}, {"tool_calls": [rest]}, {"tool_calls": [second]})))
    assert [(c["id"], c["type"], c["function"]) for c in message["tool_calls"]] == [
        ("c1", "function", {"name": "get_menu", "arguments": '{"a": 1}'}),
        ("c2", "function", {"name": "get_cart", "arguments": ""}),
    ]
    assert message["tool_calls"][0]["extra_content"] == signature


@pytest.mark.parametrize(("headers", "seconds"), [({"retry-after": "7"}, 7), ({}, llm.REST_SECONDS)])
def test_a_rate_limited_model_rests_until_its_limit_resets(headers, seconds, monkeypatch):
    clock = SimpleNamespace(now=100.0)
    monkeypatch.setattr(llm.time, "monotonic", lambda: clock.now)
    busy = model(lambda request: httpx.Response(429, json={"error": {"message": "slow down"}}, headers=headers))
    with pytest.raises(ModelUnavailable):
        run(busy)
    clock.now += seconds - 1
    assert busy.is_resting
    clock.now += 2
    assert not busy.is_resting


def test_other_failures_do_not_make_it_rest():
    def no_network(request):
        raise httpx.ConnectError("down")

    for handler in (lambda request: httpx.Response(500), streamed({"content": " "}), no_network):
        broken = model(handler)
        with pytest.raises(ModelUnavailable):
            run(broken)
        assert not broken.is_resting


def settings(**changes):
    values = {
        "genie_enabled": True,
        "groq_api_key": None,
        "groq_models": ["big", "small"],
        "gemini_api_key": None,
        "gemini_model": "gemini",
        "vertex_project": None,
        "vertex_location": "global",
        "openai_api_key": None,
        "openai_models": ["gpt-6-luna", "gpt-4.1-mini"],
    }
    return lambda: SimpleNamespace(**values | changes)


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({}, []),
        ({"genie_enabled": False, "groq_api_key": SecretStr("g")}, []),
        ({"groq_api_key": SecretStr("g")}, [("big", "api.groq.com"), ("small", "api.groq.com")]),
        ({"gemini_api_key": SecretStr("g")}, [("gemini", "generativelanguage.googleapis.com")]),
        (
            {"groq_api_key": SecretStr("g"), "groq_models": ["big"], "vertex_project": "shop"},
            [("big", "api.groq.com"), ("google/gemini", "aiplatform.googleapis.com")],
        ),
        (
            {"openai_api_key": SecretStr("o"), "gemini_api_key": SecretStr("g")},
            [
                ("gemini", "generativelanguage.googleapis.com"),
                ("gpt-6-luna", "api.openai.com"),
                ("gpt-4.1-mini", "api.openai.com"),
            ],
        ),
    ],
)
def test_models_follow_the_settings_with_free_plans_first(changes, expected, monkeypatch):
    monkeypatch.setattr(llm, "get_settings", settings(**changes))
    models = llm.get_models.__wrapped__()
    assert [(m.name, m.client.base_url.host) for m in models] == expected


def test_reasoning_is_off_for_openai_models_that_have_it(monkeypatch):
    monkeypatch.setattr(llm, "get_settings", settings(openai_api_key=SecretStr("o")))
    assert [m.options for m in llm.get_models.__wrapped__()] == [{"reasoning_effort": "none"}, {}]


@pytest.mark.parametrize("name", ["OPENAI_API_KEY", "OPEN_AI_API_KEY"])
def test_the_openai_key_is_read_under_either_name(name, monkeypatch):
    for other in ("OPENAI_API_KEY", "OPEN_AI_API_KEY"):
        monkeypatch.delenv(other, raising=False)
    monkeypatch.setenv(name, "secret")
    assert Settings(_env_file=None, DATABASE_URL="unused").openai_api_key.get_secret_value() == "secret"


def test_vertex_signs_in_with_a_google_token(monkeypatch):
    class Credentials:
        valid, token, refreshed = False, None, 0

        def refresh(self, request):
            self.valid, self.token, self.refreshed = True, "short-lived", self.refreshed + 1

    credentials = Credentials()
    monkeypatch.setattr(llm, "_google_credentials", lambda: credentials)
    assert [llm._google_token(), llm._google_token()] == ["short-lived", "short-lived"]
    assert credentials.refreshed == 1
