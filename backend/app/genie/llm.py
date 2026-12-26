"""One way to call every AI model. They all speak OpenAI's chat format: only the address and key differ."""

import logging
import time
from collections.abc import Generator
from dataclasses import dataclass, field
from functools import lru_cache

import google.auth
from google.auth.transport.requests import Request
from openai import APIError, APIStatusError, OpenAI, RateLimitError

from app.config import get_settings

OPENAI_URL = "https://api.openai.com/v1"
GROQ_URL = "https://api.groq.com/openai/v1"
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"
VERTEX_URL = "https://aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/endpoints/openapi"

MAX_REPLY_TOKENS = 700  # Groq counts this against the tokens-per-minute limit, used or not
TIMEOUT_SECONDS = 30
REST_SECONDS = 60  # when a rate limit doesn't say how long to wait

log = logging.getLogger(__name__)


class ModelUnavailable(Exception):
    """This model can't answer now. Another one may."""


@dataclass
class Model:
    name: str
    client: OpenAI
    options: dict = field(default_factory=dict)
    resting_until: float = 0
    tokens_in: int = 0  # since the start, for working out what an eval run costs
    tokens_out: int = 0

    @property
    def is_resting(self) -> bool:
        return time.monotonic() < self.resting_until

    def stream(self, messages: list[dict], tools: list[dict], use_tools: bool = True) -> Generator[str, None, dict]:
        """Yield text as it arrives. Return the whole message, ready to be added to the conversation."""
        try:
            chunks = self.client.chat.completions.create(
                model=self.name,
                messages=messages,
                tools=tools,
                tool_choice="auto" if use_tools else "none",
                max_completion_tokens=MAX_REPLY_TOKENS,
                stream=True,
                stream_options={"include_usage": True},
                **self.options,
            )
            text, calls = "", {}
            for chunk in chunks:
                if chunk.usage:
                    self.tokens_in += chunk.usage.prompt_tokens
                    self.tokens_out += chunk.usage.completion_tokens
                if not chunk.choices:
                    continue
                delta = chunk.choices[0].delta
                if delta.content:
                    text += delta.content
                    yield delta.content
                for part in delta.tool_calls or []:
                    _merge(calls, part.model_dump(exclude_none=True))
        except APIError as error:
            self.rest_after(error)
            raise ModelUnavailable(self.name) from error
        if not text.strip() and not calls:
            raise ModelUnavailable(f"{self.name} sent an empty reply")
        message = {"role": "assistant", "content": text}
        return message | {"tool_calls": list(calls.values())} if calls else message

    def rest_after(self, error: APIError) -> None:
        """After a rate limit, leave the model alone until its limit resets instead of wasting requests on it."""
        log.warning("%s failed: %s %s", self.name, type(error).__name__, error.code or "")
        if isinstance(error, RateLimitError):
            self.resting_until = time.monotonic() + _retry_after(error)


def _retry_after(error: APIStatusError) -> float:
    try:
        return float(error.response.headers["retry-after"])
    except KeyError, ValueError:
        return REST_SECONDS


def _merge(calls: dict[int, dict], part: dict) -> None:
    """A tool call can arrive in pieces. Extra fields are kept because Gemini needs its signatures back."""
    index = part.pop("index", 0)
    if index not in calls:
        calls[index] = part | {"type": "function"}
        calls[index]["function"].setdefault("arguments", "")
    else:
        calls[index]["function"]["arguments"] += part.get("function", {}).get("arguments", "")


@lru_cache
def get_models() -> list[Model]:
    """The configured models, first choice first: free plans before OpenAI, which charges for every reply."""
    settings = get_settings()
    models = []
    if not settings.genie_enabled:
        return models
    if settings.groq_api_key:
        client = client_for(GROQ_URL, settings.groq_api_key.get_secret_value())
        models += [Model(name, client, {"reasoning_effort": "low"}) for name in settings.groq_models]
    if settings.vertex_project:
        url = VERTEX_URL.format(project=settings.vertex_project, location=settings.vertex_location)
        models.append(Model(f"google/{settings.gemini_model}", client_for(url, _google_token)))
    elif settings.gemini_api_key:
        client = client_for(GEMINI_URL, settings.gemini_api_key.get_secret_value())
        models.append(Model(settings.gemini_model, client))
    if settings.openai_api_key:
        client = client_for(OPENAI_URL, settings.openai_api_key.get_secret_value())
        models += [Model(name, client, _openai_options(name)) for name in settings.openai_models]
    return models


def _openai_options(name: str) -> dict:
    """GPT-4 models don't take a reasoning effort. Later ones only use tools in this chat format when it is off."""
    return {} if name.startswith("gpt-4") else {"reasoning_effort": "none"}


def client_for(url: str, key, timeout: float = TIMEOUT_SECONDS) -> OpenAI:
    return OpenAI(base_url=url, api_key=key, max_retries=0, timeout=timeout)


def _google_token() -> str:
    """Vertex AI takes a short-lived token from the machine's Google sign-in, not an API key."""
    credentials = _google_credentials()
    if not credentials.valid:
        credentials.refresh(Request())
    return credentials.token


@lru_cache
def _google_credentials():
    return google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])[0]
