import json
from collections.abc import AsyncIterator

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers import Image, Message

TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}

PROFILE = {
    "age": 27, "sex": "m", "heightIn": 67, "weightLb": 185, "goal": "lose",
    "healthNotes": "Seasonal allergies. Takes a daily multivitamin.",
    "targets": {"kcal": 1950, "protein": 160, "carbs": 181, "fat": 65},
}

GOOD = json.dumps({
    "label": "Chicken salad and eggs",
    "items": [{"name": "Chicken salad, 1 bowl", "kcal": 320, "p": 18, "c": 8, "f": 24},
              {"name": "2 boiled eggs", "kcal": 140, "p": 12, "c": 1, "f": 10}],
    "assumptions": "1 tsp oil",
    "alcohol": 0,
    "note": "Good protein; about 1,490 kcal left today.",
})


class Scripted:

    name = "scripted"

    def __init__(self, answers=None, stream=None):
        self.answers = list(answers or [])
        self.stream = list(stream or ["Hello ", "Sam"])
        self.prompts: list[str] = []
        self.images: list[list[Image]] = []
        self.messages: list[list[Message]] = []

    async def generate_json(self, prompt: str, images: list[Image]) -> str:
        self.prompts.append(prompt)
        self.images.append(images)
        a = self.answers.pop(0)
        if isinstance(a, Exception):
            raise a
        return a

    async def stream_text(self, messages: list[Message]) -> AsyncIterator[str]:
        self.messages.append(messages)
        for s in self.stream:
            if isinstance(s, Exception):
                raise s
            yield s


@pytest.fixture
def settings() -> Settings:
    return Settings(gemini_api_key="k", ai_service_token=TOKEN, _env_file=None)


@pytest.fixture
def make_client(settings):
    clients = []

    def _make(provider=None):
        c = TestClient(create_app(settings, provider))
        c.__enter__()
        clients.append(c)
        return c

    yield _make
    for c in clients:
        c.__exit__(None, None, None)
