import pytest
from pydantic import ValidationError

from app.config import Settings


def test_token_must_be_long_and_not_the_placeholder():
    with pytest.raises(ValidationError):
        Settings(gemini_api_key="k", ai_service_token="short", _env_file=None)
    with pytest.raises(ValidationError):
        Settings(gemini_api_key="k", ai_service_token="change-me-to-a-long-random-string-xxxxxxxx", _env_file=None)


def test_a_gemini_key_is_required():
    with pytest.raises(ValidationError, match="gemini_api_key"):
        Settings(ai_service_token="t" * 40, _env_file=None)
