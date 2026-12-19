from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Image:
    mime: str
    data: bytes


@dataclass(frozen=True)
class Message:
    role: str
    text: str


class ProviderError(Exception):
    pass


class RateLimited(ProviderError):
    pass


class Provider(Protocol):
    name: str

    async def generate_json(self, prompt: str, images: list[Image]) -> str:
        ...

    def stream_text(self, messages: list[Message]) -> AsyncIterator[str]:
        ...


def raise_for_status(status: int, provider: str) -> None:
    if status == 429:
        raise RateLimited(f"{provider} rate limit reached")
    if status >= 400:
        raise ProviderError(f"{provider} returned HTTP {status}")
