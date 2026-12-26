"""Settings read from the environment or backend/.env."""

from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR.parent / "data"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_prefix="TWIGGY_", extra="ignore")

    database_url: SecretStr = Field(validation_alias="DATABASE_URL")
    db_schema: str = Field("twiggy", pattern=r"^[a-z][a-z0-9_]{0,62}$")
    token_ttl_minutes: int = Field(24 * 60, gt=0)
    confirmation_ttl_minutes: int = Field(10, gt=0)
    simulator_speed: float = Field(5, gt=0, description="Simulated minutes per real minute")
    tracking_seconds: int = Field(1800, gt=0, description="Longest one live tracking stream; the page reconnects")
    cors_origins: list[str] = ["http://localhost:3000"]
    eval_tokens_enabled: bool = True

    genie_enabled: bool = True
    groq_api_key: SecretStr | None = Field(None, validation_alias="GROQ_API_KEY")
    groq_models: list[str] = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
    gemini_api_key: SecretStr | None = Field(None, validation_alias="GEMINI_API_KEY")
    gemini_model: str = "gemini-3.8-flash"
    vertex_project: str | None = Field(None, description="Google Cloud project; uses Vertex AI, not the Gemini API key")
    vertex_location: str = "global"
    openai_api_key: SecretStr | None = Field(None, validation_alias=AliasChoices("OPENAI_API_KEY", "OPEN_AI_API_KEY"))
    openai_models: list[str] = ["gpt-6-luna", "gpt-4.1-mini"]
    groq_speech_models: list[str] = ["whisper-large-v3", "whisper-large-v3-turbo"]
    openai_speech_models: list[str] = ["gpt-transcribe"]
    genie_prompt: str = Field("v5", pattern=r"^v\d+$", description="File name in app/genie/prompts")


@lru_cache
def get_settings() -> Settings:
    return Settings()
