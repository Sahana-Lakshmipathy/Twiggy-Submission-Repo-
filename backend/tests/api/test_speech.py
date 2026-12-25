import httpx
import pytest
from openai import OpenAI
from pydantic import SecretStr

from app.config import get_settings
from app.genie.llm import Model
from app.speech import router, service

WEBM = {"content-type": "audio/webm;codecs=opus"}


@pytest.fixture
def models(monkeypatch):
    """Uses fake models that answer with the given text or HTTP status. Returns the requests they got."""

    def use(*answers: str | int) -> list[tuple[str, bytes]]:
        requests = []

        def model(name: str, answer: str | int) -> Model:
            def respond(request):
                requests.append((name, request.read()))
                if isinstance(answer, int):
                    return httpx.Response(answer, json={"error": {"message": "no"}})
                return httpx.Response(200, json={"text": answer})

            http = httpx.Client(transport=httpx.MockTransport(respond))
            return Model(name, OpenAI(base_url="http://model.test", api_key="k", max_retries=0, http_client=http))

        made = [model(f"m{i}", answer) for i, answer in enumerate(answers)]
        monkeypatch.setattr(service, "get_models", lambda: made)
        return requests

    return use


def speak(user, audio=b"sound", headers=WEBM):
    return user.http.post("/api/transcribe", content=audio, headers=user.headers | headers)


def test_a_recording_becomes_text(shopper, models):
    requests = models(" Chicken biryani. ", "unused")
    response = speak(shopper())
    assert (response.status_code, response.json()) == (200, {"text": "Chicken biryani."})
    [(name, body)] = requests
    assert name == "m0" and b'filename="speech.webm"' in body and b"sound" in body
    assert b"Ordering food: " in body


def test_the_next_model_steps_in_and_a_limited_one_rests(shopper, models):
    requests = models(429, 500, "Dosa")
    user = shopper()
    assert speak(user).json() == {"text": "Dosa"}
    assert speak(user).json() == {"text": "Dosa"}
    assert [name for name, _ in requests] == ["m0", "m1", "m2", "m1", "m2"]


def test_refusals(shopper, models, monkeypatch):
    user = shopper()
    models(500)
    error = lambda response: (response.status_code, response.json()["error"]["code"])  # noqa: E731
    assert error(speak(user)) == (503, "speech_busy")
    models()
    assert error(speak(user)) == (503, "speech_offline")
    requests = models("unused")
    assert error(speak(user, headers={"content-type": "text/html"})) == (415, "not_audio")
    monkeypatch.setattr(router, "MAX_BYTES", 4)
    assert error(speak(user)) == (413, "too_long")
    assert error(user.http.post("/api/transcribe", content=b"a", headers=WEBM)) == (401, "unauthenticated")
    assert requests == []


def test_whisper_on_groq_comes_before_openai(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "genie_enabled", True)
    monkeypatch.setattr(settings, "groq_api_key", SecretStr("g"))
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("o"))
    order = [(m.name, m.client.base_url.host) for m in service.get_models.__wrapped__()]
    assert order == [
        ("whisper-large-v3", "api.groq.com"),
        ("whisper-large-v3-turbo", "api.groq.com"),
        ("gpt-transcribe", "api.openai.com"),
    ]
    monkeypatch.setattr(settings, "genie_enabled", False)
    assert service.get_models.__wrapped__() == []
