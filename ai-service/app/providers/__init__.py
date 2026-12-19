import httpx

from ..config import Settings
from .base import Image, Message, Provider, ProviderError, RateLimited
from .gemini import GeminiProvider

__all__ = ["Image", "Message", "Provider", "ProviderError", "RateLimited", "make_provider"]


def make_provider(s: Settings, client: httpx.AsyncClient) -> Provider:
    return GeminiProvider(s.gemini_api_key, s.gemini_model, client, s.gemini_fallback_model)
