import re
from datetime import timedelta

import pandas as pd

from .models import FlareRequest, Suspect

WINDOW_START = timedelta(hours=72)
WINDOW_END = timedelta(hours=6)
SAME_EPISODE = timedelta(hours=24)
MIN_FLARES = 3
MAX_SUSPECTS = 3
FLARE_SCORE = 3

_SCORE_FROM_SEVERITY = {0: 0, 1: 1, 2: 3, 3: 5}

_PORTION = re.compile(r"\b(\d+([.,]\d+)?|half|one|two|three|small|medium|large|big|katori|katoris|bowl|bowls|plate|"
                      r"plates|cup|cups|glass|glasses|peg|pegs|pint|pints|bottle|bottles|can|cans|piece|pieces|pcs|"
                      r"tbsp|tsp|ml|g|gm|grams?|kg|oz|slice|slices|serving|servings|of|with|a|an)\b", re.I)


DRINKS = {"beer", "wine", "whisky", "whiskey", "rum", "vodka", "gin", "tequila", "brandy", "cider", "breezer",
          "cocktail", "champagne", "sake", "toddy", "feni", "mojito", "margarita", "shot", "shots"}


def _food_key(name: str) -> str:
    s = re.sub(r"\(.*?\)", " ", name.lower())
    s = _PORTION.sub(" ", s)
    s = re.sub(r"[^a-z\s]", " ", s)
    return " ".join(s.split())


def _factors(req: FlareRequest) -> pd.DataFrame:
    rows: list[dict] = []
    for m in req.meals:
        names = m.items or [m.label]
        for n in names:
            key = _food_key(n)
            if key:
                kind = "drink" if DRINKS & set(key.split()) else "food"
                rows.append({"at": m.at, "factor": key, "kind": kind})
        if m.alcoholStd > 0:
            rows.append({"at": m.at, "factor": "alcohol", "kind": "drink"})
    for s in req.skin:
        for t in s.tags:
            if t.strip():
                rows.append({"at": s.at, "factor": t.strip().lower(), "kind": "tag"})
    df = pd.DataFrame(rows, columns=["at", "factor", "kind"])
    if not df.empty:
        df["at"] = pd.to_datetime(df["at"], utc=True)
    return df


def _score(s) -> int | None:
    if s.score is not None:
        return s.score
    if s.severity is not None:
        return _SCORE_FROM_SEVERITY.get(s.severity)
    return None


def flare_weight(score: int) -> float:
    return 1.0 + 0.5 * max(0, score - FLARE_SCORE)


def _flare_times(req: FlareRequest) -> list[tuple[pd.Timestamp, int]]:
    entries = sorted(
        ((pd.Timestamp(s.at).tz_convert("UTC"), score) for s in req.skin if (score := _score(s)) is not None and score >= FLARE_SCORE),
        key=lambda e: e[0],
    )
    episodes: list[tuple[pd.Timestamp, int]] = []
    for t, score in entries:
        if not episodes or t - episodes[-1][0] > SAME_EPISODE:
            episodes.append((t, score))
        else:
            episodes[-1] = (episodes[-1][0], max(episodes[-1][1], score))
    return episodes


def _calm_times(req: FlareRequest, flares: list[pd.Timestamp]) -> list[pd.Timestamp]:
    days = sorted({pd.Timestamp(m.at).tz_convert("UTC").normalize() for m in req.meals})
    calm = []
    for d in days:
        anchor = d + pd.Timedelta(hours=21)
        if not any(abs(f - anchor) <= WINDOW_START for f in flares):
            calm.append(anchor)
    return calm


def _window_sets(df: pd.DataFrame, anchors: list[pd.Timestamp]) -> list[set[tuple[str, str]]]:
    out = []
    for a in anchors:
        w = df[(df["at"] >= a - WINDOW_START) & (df["at"] <= a - WINDOW_END)]
        out.append(set(zip(w["factor"], w["kind"])))
    return out


def _confidence(flares: int, with_factor: int, lift: float) -> str:
    if flares >= 10 and with_factor >= 5 and lift >= 3:
        return "high"
    if flares >= 5 and with_factor >= 3 and lift >= 2:
        return "medium"
    return "low"


def analyse(req: FlareRequest) -> tuple[list[Suspect], int, int]:
    flares = _flare_times(req)
    flare_times = [t for t, _ in flares]
    weights = [flare_weight(score) for _, score in flares]
    total_weight = sum(weights)
    calm = _calm_times(req, flare_times)
    if len(flares) < MIN_FLARES:
        return [], len(flares), len(calm)

    df = _factors(req)
    if df.empty:
        return [], len(flares), len(calm)
    before_flare = _window_sets(df, flare_times)
    before_calm = _window_sets(df, calm)

    counts = []
    for factor, kind in set().union(*before_flare) if before_flare else set():
        a = sum((factor, kind) in s for s in before_flare)
        a_weighted = sum(w for s, w in zip(before_flare, weights, strict=True) if (factor, kind) in s)
        b = sum((factor, kind) in s for s in before_calm)
        flare_rate = a_weighted / total_weight if total_weight else 0.0
        calm_rate = b / len(calm) if calm else 0.0
        lift = ((a_weighted + 0.5) / (total_weight + 1)) / ((b + 0.5) / (len(calm) + 1))
        counts.append((factor, kind, a, flare_rate, calm_rate, lift))

    ranked = sorted(
        (c for c in counts if c[2] >= 2 and c[5] >= 1.5),
        key=lambda c: (c[5], c[2]),
        reverse=True,
    )[:MAX_SUSPECTS]
    suspects = [
        Suspect(factor=f, kind=k, flaresWith=a, flareRate=round(fr, 2), calmRate=round(cr, 2), lift=round(lift, 2),
                confidence=_confidence(len(flares), a, lift))  # type: ignore[arg-type]
        for f, k, a, fr, cr, lift in ranked
    ]
    return suspects, len(flares), len(calm)


def plain_summary(suspects: list[Suspect], flares: int) -> str:
    if flares < MIN_FLARES:
        return (f"Not enough data yet: {flares} flare{'s' if flares != 1 else ''} logged, and about {MIN_FLARES} are "
                "needed before patterns mean anything. Keep logging meals, drinks and skin notes.")
    if not suspects:
        return ("Nothing stands out yet: no food, drink or tag shows up clearly more often before flares than on calm "
                "days. That's useful to know too. Keep logging.")
    top = "; ".join(f"{s.factor} (before {s.flaresWith} of {flares} flares, {s.lift:.1f}x calm days)" for s in suspects)
    return f"Possible patterns: {top}. This is a pattern, not proof; an allergist or dermatologist can test suspected foods."
