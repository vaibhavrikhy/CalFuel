import base64
import json
from collections.abc import AsyncIterator

import httpx

from .base import Image, Message, ProviderError, raise_for_status

BASE = "https://generativelanguage.googleapis.com/v1beta"
THINKING = {"thinkingLevel": "low"}
RETRYABLE = {429, 500, 502, 503, 504}


class GeminiProvider:
    name = "gemini"

    def __init__(self, api_key: str, model: str, client: httpx.AsyncClient, fallback: str = ""):
        self._models = [model] + ([fallback] if fallback and fallback != model else [])
        self._client = client
        self._headers = {"x-goog-api-key": api_key, "Content-Type": "application/json"}

    async def generate_json(self, prompt: str, images: list[Image]) -> str:
        parts: list[dict] = [{"text": prompt}]
        parts += [{"inline_data": {"mime_type": i.mime, "data": base64.b64encode(i.data).decode()}} for i in images]
        body = {
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2, "thinkingConfig": THINKING},
        }
        r = None
        for i, model in enumerate(self._models):
            last = i == len(self._models) - 1
            try:
                r = await self._client.post(f"{BASE}/models/{model}:generateContent", headers=self._headers, json=body)
            except httpx.TimeoutException:
                if last:
                    raise
                continue
            if r.status_code not in RETRYABLE or last:
                break
        assert r is not None
        raise_for_status(r.status_code, self.name)
        try:
            parts = r.json()["candidates"][0]["content"]["parts"]
            return "".join(p.get("text", "") for p in parts if not p.get("thought"))
        except (KeyError, IndexError, ValueError) as e:
            raise ProviderError("gemini returned an unexpected response") from e

    async def stream_text(self, messages: list[Message]) -> AsyncIterator[str]:
        contents = [{"role": "model" if m.role == "assistant" else "user", "parts": [{"text": m.text}]} for m in messages]
        body = {"contents": contents, "generationConfig": {"thinkingConfig": THINKING}}
        for i, model in enumerate(self._models):
            last = i == len(self._models) - 1
            url = f"{BASE}/models/{model}:streamGenerateContent?alt=sse"
            sent = False
            try:
                async with self._client.stream("POST", url, headers=self._headers, json=body) as r:
                    if r.status_code in RETRYABLE and not last:
                        continue
                    raise_for_status(r.status_code, self.name)
                    async for line in r.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        try:
                            chunk = json.loads(line[5:])
                            for p in chunk["candidates"][0]["content"]["parts"]:
                                if p.get("text") and not p.get("thought"):
                                    sent = True
                                    yield p["text"]
                        except (KeyError, IndexError, ValueError):
                            continue
                    return
            except httpx.TimeoutException:
                if last or sent:
                    raise
