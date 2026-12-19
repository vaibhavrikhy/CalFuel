from functools import lru_cache

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    ai_service_token: str = Field(min_length=32)

    gemini_api_key: str = Field(min_length=1)
    gemini_model: str = "gemini-3.5-flash"
    gemini_fallback_model: str = "gemini-3.5-flash-lite"

    max_photos: int = 4
    max_photo_bytes: int = 5 * 1024 * 1024
    max_text_chars: int = 2000
    request_timeout_s: float = 60.0

    @model_validator(mode="after")
    def _token_is_set(self) -> "Settings":
        if self.ai_service_token.startswith("change-me"):
            raise ValueError("Set AI_SERVICE_TOKEN to a long random string")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
