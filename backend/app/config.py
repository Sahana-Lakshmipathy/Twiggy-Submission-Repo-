"""Settings read from the environment or backend/.env."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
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
    cors_origins: list[str] = ["http://localhost:3000"]
    eval_tokens_enabled: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
