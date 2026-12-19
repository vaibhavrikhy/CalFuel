from datetime import datetime, timedelta, timezone

from app.flare import _food_key, analyse, flare_weight
from app.models import FlareRequest, LoggedMeal, SkinEntry

START = datetime(2026, 9, 1, tzinfo=timezone.utc)


def day(n: int, hour: int) -> datetime:
    return START + timedelta(days=n, hours=hour)


def build(beer_days: set[int], flare_days: set[int], days: int = 40) -> FlareRequest:
    meals, skin = [], []
    for d in range(days):
        meals.append(LoggedMeal(at=day(d, 13), label="Burrito bowl", kcal=600, items=["1 bowl chicken soup", "rice"]))
        if d in beer_days:
            meals.append(LoggedMeal(at=day(d, 21), label="Beer", kcal=300, alcoholStd=2, items=["2 pints beer"]))
    for d in flare_days:
        skin.append(SkinEntry(at=day(d, 9), severity=2, tags=["Itchy"]))
    return FlareRequest(meals=meals, skin=skin)


def test_beer_before_flares_is_the_top_suspect():
    flares = {5, 12, 19, 26, 33}
    beers = {d - 1 for d in flares} | {9}
    suspects, n_flares, n_calm = analyse(build(beers, flares))
    assert n_flares == 5 and n_calm >= 8
    top = suspects[0]
    assert top.factor in {"alcohol", "beer"} and top.kind == "drink" and top.flaresWith == 5 and top.lift > 3
    assert all(s.factor != "chicken soup" for s in suspects)


def test_days_right_after_a_flare_dont_count_as_calm():
    req = build(set(), {10, 30, 50}, days=60)
    _, _, calm = analyse(req)
    assert calm == 60 - 3 * 6


def test_fewer_than_three_flares_is_not_enough():
    suspects, n_flares, _ = analyse(build({4, 10}, {5, 11}))
    assert n_flares == 2 and suspects == []


def test_flare_notes_a_few_hours_apart_are_one_flare():
    req = build(set(), {5, 15, 25})
    req.skin.append(SkinEntry(at=day(5, 15), severity=3))
    assert analyse(req)[1] == 3


def test_the_last_six_hours_before_a_flare_are_ignored():
    req = build(set(), {5, 15, 25})
    for d in (5, 15, 25):
        req.meals.append(LoggedMeal(at=day(d, 7), label="Beer", kcal=300, alcoholStd=2, items=["beer"]))
    suspects, _, _ = analyse(req)
    assert all(s.factor not in {"beer", "alcohol"} for s in suspects)


def test_food_names_are_grouped_without_portions():
    assert _food_key("2 bowls chicken soup") == "chicken soup"
    assert _food_key("Pad thai (restaurant), 1 plate") == "pad thai"
    assert _food_key("2 large pegs whisky") == "whisky"


def test_a_score_of_two_is_not_a_flare_but_three_is():
    req = build(set(), set())
    req.skin += [SkinEntry(at=day(5, 9), score=2), SkinEntry(at=day(12, 9), score=3), SkinEntry(at=day(19, 9), score=3)]
    assert analyse(req)[1] == 2


def test_flare_weight_rewards_worse_flares():
    assert flare_weight(3) == 1.0
    assert flare_weight(4) == 1.5
    assert flare_weight(5) == 2.0


def test_worse_flares_count_more_toward_a_suspects_lift():
    def build_with_scores(cheese_flare_scores: list[int], other_flare_score: int) -> FlareRequest:
        meals, skin = [], []
        flare_days = [5, 12, 19, 26, 33]
        for d in range(40):
            meals.append(LoggedMeal(at=day(d, 13), label="Burrito bowl", kcal=600, items=["chicken soup"]))
        for i, d in enumerate(flare_days[:len(cheese_flare_scores)]):
            meals.append(LoggedMeal(at=day(d, 9), label="Cheese", kcal=200, items=["cheese"]))
            skin.append(SkinEntry(at=day(d, 23), score=cheese_flare_scores[i]))
        for d in flare_days[len(cheese_flare_scores):]:
            skin.append(SkinEntry(at=day(d, 23), score=other_flare_score))
        return FlareRequest(meals=meals, skin=skin)

    worse = next(s for s in analyse(build_with_scores([5, 5], 3))[0] if s.factor == "cheese")
    milder = next(s for s in analyse(build_with_scores([3, 3], 3))[0] if s.factor == "cheese")
    assert worse.lift > milder.lift
    assert worse.flaresWith == milder.flaresWith == 2
