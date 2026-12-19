import json

from app.providers import ProviderError, RateLimited
from tests.conftest import AUTH, GOOD, PROFILE, Scripted

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100


def est(client, text="chicken salad, 2 eggs", photos=(), headers=AUTH, extra=None):
    body = {"text": text, "profile": PROFILE, **(extra or {})}
    files = [("photos", (f"p{i}.jpg", data, "image/jpeg")) for i, data in enumerate(photos)]
    return client.post("/estimate", data={"request": json.dumps(body)}, files=files or None, headers=headers)


def test_health_is_public_and_says_nothing_else(make_client):
    r = make_client().get("/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_everything_else_needs_the_token(make_client):
    c = make_client()
    assert est(c, headers={}).status_code == 401
    assert est(c, headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert c.post("/coach", json={}).status_code == 401
    assert c.post("/flare-analysis", json={}).status_code == 401


def test_no_api_docs_are_exposed(make_client):
    c = make_client()
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert c.get(path).status_code == 404


def test_estimate_adds_up_totals_itself(make_client):
    p = Scripted([GOOD])
    r = est(make_client(p))
    assert r.status_code == 200
    body = r.json()
    assert body["isFood"] is True
    assert body["kcal"] == 460 and body["protein"] == 30 and body["fat"] == 34
    assert body["label"] == "Chicken salad and eggs"


def test_sugar_is_added_up_and_missing_sugar_stays_unknown(make_client):
    with_sugar = json.dumps({"label": "Oats", "items": [
        {"name": "Oats with banana", "kcal": 300, "p": 10, "c": 50, "f": 6, "s": 14.2},
        {"name": "Coffee, 2 tsp sugar", "kcal": 40, "p": 1, "c": 9, "f": 0, "s": 8},
    ]})
    p = Scripted([with_sugar, GOOD])
    c = make_client(p)
    assert est(c).json()["sugar"] == 22.2
    assert est(c).json()["sugar"] is None
    assert '"s":0' in p.prompts[0] and "1 tsp sugar is about 4 g" in p.prompts[0]


def test_estimate_retries_once_then_succeeds(make_client):
    p = Scripted(["not json at all", GOOD])
    r = est(make_client(p))
    assert r.status_code == 200 and len(p.prompts) == 2


def test_estimate_gives_a_clear_error_after_two_bad_answers(make_client):
    bad_numbers = json.dumps({"label": "x", "items": [{"name": "x", "kcal": -5, "p": 0, "c": 0, "f": 0}]})
    p = Scripted(["{oops", bad_numbers])
    r = est(make_client(p))
    assert r.status_code == 502
    assert "enter the numbers by hand" in r.json()["error"]
    assert len(p.prompts) == 2


def test_rate_limit_is_not_retried_and_says_wait(make_client):
    p = Scripted([RateLimited("x"), GOOD])
    r = est(make_client(p))
    assert r.status_code == 429 and "Wait a minute" in r.json()["error"]
    assert len(p.prompts) == 1


def test_provider_outage_returns_a_safe_message(make_client):
    p = Scripted([ProviderError("gemini returned HTTP 500 secret detail"), ProviderError("again")])
    r = est(make_client(p))
    assert r.status_code == 502 and "secret detail" not in r.text


def test_not_food(make_client):
    p = Scripted([json.dumps({"items": [], "note": "That doesn't look like food."})])
    body = est(make_client(p), text="my cat").json()
    assert body["isFood"] is False and body["kcal"] == 0


def test_json_inside_code_fences_is_accepted(make_client):
    p = Scripted(["```json\n" + GOOD + "\n```"])
    assert est(make_client(p)).status_code == 200


def test_photos_are_checked(make_client):
    p = Scripted([GOOD, GOOD])
    c = make_client(p)
    assert est(c, photos=[JPEG] * 5).status_code == 422
    assert est(c, photos=[b"%PDF-1.7 not an image"]).status_code == 422
    assert est(c, photos=[JPEG[:4] + b"0" * (5 * 1024 * 1024)]).status_code == 413
    r = est(c, text="", photos=[JPEG, PNG])
    assert r.status_code == 200
    assert [i.mime for i in p.images[0]] == ["image/jpeg", "image/png"]


def test_needs_text_or_a_photo(make_client):
    assert est(make_client(Scripted([GOOD])), text="  ").status_code == 422


def test_estimates_log_how_long_they_took_and_why_they_were_refused(make_client, caplog):
    caplog.set_level("INFO", logger="ai")
    c = make_client(Scripted([GOOD]))
    assert est(c, text="salmon and rice").status_code == 200
    assert est(c, text="", photos=[b"%PDF-1.7 not an image"]).status_code == 422
    assert est(c, text=" ").status_code == 422
    lines = [r.getMessage() for r in caplog.records if r.name.startswith("ai")]
    assert any(m.startswith("estimate ok in ") and m.endswith("s (0 photos)") for m in lines)
    assert "estimate refused: a photo isn't JPEG, PNG or WebP (21 bytes)" in lines
    assert "estimate refused: no description and no photo" in lines
    assert not any("salmon" in m for m in lines)


def test_invalid_requests_dont_echo_what_was_sent(make_client):
    c = make_client(Scripted([GOOD]))
    bad = dict(PROFILE, weightLb=-1)
    r = c.post("/estimate", data={"request": json.dumps({"text": "x", "profile": bad})}, headers=AUTH)
    assert r.status_code == 422 and "multivitamin" not in r.text
    r = c.post("/coach", json={"question": "hi", "profile": bad, "now": "2026-11-15T12:00:00Z"}, headers=AUTH)
    assert r.status_code == 422 and "multivitamin" not in r.text


def coach_body(**kw):
    return {"question": "How am I doing today?", "profile": PROFILE, "now": "2026-11-15T19:30:00+05:30", **kw}


def test_coach_streams_text_then_done(make_client):
    p = Scripted(stream=["You're ", "on track."])
    r = make_client(p).post("/coach", json=coach_body(), headers=AUTH)
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/event-stream")
    assert 'data: {"text": "You\'re "}' in r.text and "event: done" in r.text


def test_coach_reports_errors_inside_the_stream(make_client):
    p = Scripted(stream=["Partial ", RateLimited("x")])
    r = make_client(p).post("/coach", json=coach_body(), headers=AUTH)
    assert "event: error" in r.text and "Wait a minute" in r.text


def test_coach_failure_uses_coach_wording(make_client):
    p = Scripted(stream=["Partial ", ProviderError("x")])
    r = make_client(p).post("/coach", json=coach_body(), headers=AUTH)
    assert "event: error" in r.text and "The coach couldn't answer" in r.text and "numbers by hand" not in r.text


def test_coach_keeps_only_the_last_8_turns(make_client):
    history = [{"role": "user" if i % 2 == 0 else "assistant", "content": f"turn {i}"} for i in range(9)]
    r = make_client(Scripted()).post("/coach", json=coach_body(history=history), headers=AUTH)
    assert r.status_code == 422


def test_flare_without_enough_data_skips_the_model(make_client):
    p = Scripted([])
    body = {"meals": [], "skin": [{"at": "2026-11-10T09:00:00Z", "severity": 3, "text": "", "tags": []}]}
    r = make_client(p).post("/flare-analysis", json=body, headers=AUTH)
    assert r.status_code == 200
    assert r.json()["enoughData"] is False and "Not enough data" in r.json()["summary"]
    assert p.prompts == []


def test_a_model_timeout_is_a_friendly_502_not_a_crash(make_client):
    import httpx

    class Slow:
        name = "slow"

        async def generate_json(self, prompt, images):
            raise httpx.ReadTimeout("timed out")

        async def stream_text(self, messages):
            raise httpx.ReadTimeout("timed out")
            yield ""

    c = make_client(Slow())
    r = est(c)
    assert r.status_code == 502
    assert "Try again" in r.json()["error"]
    r = c.post("/coach", json=coach_body(), headers=AUTH)
    assert "event: error" in r.text
