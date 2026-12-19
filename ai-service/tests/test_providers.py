import asyncio
import json

import httpx
import pytest

from app.providers import Image, Message, ProviderError, RateLimited
from app.providers.gemini import GeminiProvider

IMG = Image("image/jpeg", b"\xff\xd8\xffdata")


def run(coro):
    return asyncio.run(coro)


def collect(agen):
    async def go():
        return [x async for x in agen]
    return run(go())


def client(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def test_gemini_sends_the_key_in_a_header_never_the_url():
    seen = {}

    def handler(req: httpx.Request):
        seen["url"], seen["key"], seen["body"] = str(req.url), req.headers.get("x-goog-api-key"), json.loads(req.content)
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": '{"a":1}'}]}}]})

    out = run(GeminiProvider("SECRET-KEY", "gemini-x", client(handler)).generate_json("prompt", [IMG]))
    assert out == '{"a":1}'
    assert "SECRET-KEY" not in seen["url"] and seen["key"] == "SECRET-KEY"
    assert seen["body"]["generationConfig"]["responseMimeType"] == "application/json"
    assert seen["body"]["contents"][0]["parts"][1]["inline_data"]["mime_type"] == "image/jpeg"


def test_http_429_means_rate_limited_and_500_is_a_safe_error():
    with pytest.raises(RateLimited):
        run(GeminiProvider("k", "m", client(lambda r: httpx.Response(429, text="quota details"))).generate_json("p", []))
    with pytest.raises(ProviderError) as e:
        run(GeminiProvider("k", "m", client(lambda r: httpx.Response(500, text="internal secret"))).generate_json("p", []))
    assert "internal secret" not in str(e.value)


def test_gemini_stream():
    sse = "\n".join([
        'data: {"candidates":[{"content":{"parts":[{"text":"Hi "}]}}]}', "",
        'data: {"candidates":[{"content":{"parts":[{"text":"Sam"}]}}]}', "",
    ])
    p = GeminiProvider("k", "m", client(lambda r: httpx.Response(200, text=sse)))
    assert collect(p.stream_text([Message("user", "hello")])) == ["Hi ", "Sam"]


def test_gemini_falls_back_to_the_lite_model_when_busy():
    tried = []

    def handler(r):
        tried.append(r.url.path.split("/")[-1].split(":")[0])
        if "lite" in r.url.path:
            return httpx.Response(200, json={"candidates": [{"content": {"parts": [
                {"text": "thinking...", "thought": True}, {"text": "{\"ok\": 1}"}]}}]})
        return httpx.Response(503, text="busy")

    p = GeminiProvider("k", "main", client(handler), fallback="main-lite")
    assert run(p.generate_json("p", [])) == '{"ok": 1}'
    assert tried == ["main", "main-lite"]

    tried.clear()
    sse = 'data: {"candidates":[{"content":{"parts":[{"text":"Hi"}]}}]}\n\n'
    p = GeminiProvider("k", "main", client(lambda r: (tried.append(1), httpx.Response(503) if "lite" not in r.url.path else httpx.Response(200, text=sse))[1]), fallback="main-lite")
    assert collect(p.stream_text([Message("user", "hello")])) == ["Hi"]


def test_gemini_coach_falls_back_when_the_main_model_times_out():
    tried = []
    sse = 'data: {"candidates":[{"content":{"parts":[{"text":"Hi"}]}}]}\n\n'

    def handler(r):
        tried.append(r.url.path.split("/")[-1].split(":")[0])
        if "lite" in r.url.path:
            return httpx.Response(200, text=sse)
        raise httpx.ReadTimeout("slow", request=r)

    p = GeminiProvider("k", "main", client(handler), fallback="main-lite")
    assert collect(p.stream_text([Message("user", "hello")])) == ["Hi"]
    assert tried == ["main", "main-lite"]

    with pytest.raises(httpx.ReadTimeout):
        collect(GeminiProvider("k", "main", client(handler)).stream_text([Message("user", "hello")]))


def test_gemini_does_not_fall_back_on_a_bad_request():
    tried = []

    def handler(r):
        tried.append(r.url.path)
        return httpx.Response(400, text="bad")

    with pytest.raises(ProviderError):
        run(GeminiProvider("k", "main", client(handler), fallback="main-lite").generate_json("p", []))
    assert len(tried) == 1
