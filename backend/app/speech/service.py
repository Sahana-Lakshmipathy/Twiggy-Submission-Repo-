"""Speech to text: Whisper on Groq first, then OpenAI."""

from functools import lru_cache

from openai import APIError

from app.config import get_settings
from app.errors import AppError
from app.genie.llm import GROQ_URL, OPENAI_URL, Model, client_for
from app.genie.prompt import vocabulary

TIMEOUT_SECONDS = 15


@lru_cache
def get_models() -> list[Model]:
    settings = get_settings()
    models = []
    if not settings.genie_enabled:
        return models
    if settings.groq_api_key:
        client = client_for(GROQ_URL, settings.groq_api_key.get_secret_value(), TIMEOUT_SECONDS)
        models += [Model(name, client, {"language": "en"}) for name in settings.groq_speech_models]
    if settings.openai_api_key:
        client = client_for(OPENAI_URL, settings.openai_api_key.get_secret_value(), TIMEOUT_SECONDS)
        options = {"extra_body": {"languages": ["en"]}}
        models += [Model(name, client, options) for name in settings.openai_speech_models]
    return models


def transcribe(audio: bytes, kind: str) -> str:
    """The words in a recording. The next model steps in when one fails."""
    models = get_models()
    if not models:
        raise AppError(503, "speech_offline", "Voice input isn't connected yet. Type instead.")
    file = (f"speech.{kind}", audio, f"audio/{kind}")
    hint = f"Ordering food: {vocabulary()[0]}."  # so that dish names are spelled as on the menus
    for model in models:
        if model.is_resting:
            continue
        try:
            heard = model.client.audio.transcriptions.create(model=model.name, file=file, prompt=hint, **model.options)
            return heard.text.strip()
        except APIError as error:
            model.rest_after(error)
    raise AppError(503, "speech_busy", "Voice input isn't working right now. Type instead.")
