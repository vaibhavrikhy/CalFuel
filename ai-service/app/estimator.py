import logging

from pydantic import ValidationError

from .models import EstimateRequest, MealEstimate, ModelEstimate
from .prompts.build import estimator_prompt
from .providers import Image, Provider, ProviderError, RateLimited

log = logging.getLogger("ai.estimate")


async def estimate(provider: Provider, req: EstimateRequest, images: list[Image]) -> MealEstimate:
    prompt = estimator_prompt(req, len(images))
    last: Exception | None = None
    for attempt in (1, 2):
        try:
            raw = await provider.generate_json(prompt, images)
            parsed = ModelEstimate.model_validate_json(_strip_fences(raw))
            return _finish(parsed, provider.name)
        except RateLimited:
            raise
        except (ValidationError, ValueError, ProviderError) as e:
            last = e
            log.warning("estimate attempt %d failed: %s", attempt, type(e).__name__)
    raise ProviderError("The estimator didn't return a usable answer") from last


def _strip_fences(raw: str) -> str:
    s = raw.strip()
    if s.startswith("```"):
        s = s.split("\n", 1)[1] if "\n" in s else ""
        s = s.rsplit("```", 1)[0]
    return s.strip()


def _finish(m: ModelEstimate, provider: str) -> MealEstimate:
    is_food = bool(m.items)
    sugars = [i.s for i in m.items if i.s is not None]
    return MealEstimate(
        isFood=is_food,
        label=(m.label or ("Meal" if is_food else ""))[:60],
        items=m.items,
        kcal=round(sum(i.kcal for i in m.items), 1),
        protein=round(sum(i.p for i in m.items), 1),
        carbs=round(sum(i.c for i in m.items), 1),
        fat=round(sum(i.f for i in m.items), 1),
        sugar=round(sum(sugars), 1) if sugars else None,
        alcoholStd=round(m.alcohol, 1),
        assumptions=m.assumptions,
        note=m.note or ("" if is_food else "That doesn't look like food."),
        provider=provider,
    )
