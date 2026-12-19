from datetime import datetime
from pathlib import Path

from ..models import CoachRequest, EstimateRequest, LoggedMeal, Profile, SkinEntry, Suspect

PORTION_GUIDE = (Path(__file__).parent / "portion_guide.txt").read_text(encoding="utf-8").strip()

GOAL_NAMES = {"lose": "Lose ~1 lb/wk", "lose_slow": "Lose ~0.5 lb/wk", "maintain": "Maintain", "gain": "Lean gain"}
SEVERITY = ["Clear", "Mild", "Flaring", "Bad flare"]


def _safe(text: str) -> str:
    return text.replace('"""', '"')


def profile_blurb(p: Profile, include_health: bool) -> str:
    t = p.targets
    s = (f"Person: {p.age}y {'male' if p.sex == 'm' else 'female'}, {p.heightIn // 12}'{p.heightIn % 12}\", "
         f"{p.weightLb:g} lb. Goal: {GOAL_NAMES[p.goal]}. Daily targets: {t.kcal} kcal, {t.protein}g protein, "
         f"{t.carbs}g carbs, {t.fat}g fat.")
    if include_health and p.healthNotes.strip():
        s += f" Health notes: {p.healthNotes.strip()}"
    return s


def day_blurb(meals: list[LoggedMeal], label: str) -> str:
    if not meals:
        return f"Logged {label}: nothing. Totals: 0 kcal, 0g P."
    listed = "; ".join(f'"{m.label}" ({round(m.kcal)} kcal, {round(m.protein)}g P)' for m in meals)
    return (f"Logged {label}: {listed}. Totals: {round(sum(m.kcal for m in meals))} kcal, "
            f"{round(sum(m.protein for m in meals))}g P.")


def estimator_prompt(req: EstimateRequest, photo_count: int) -> str:
    parts = [
        "You are a nutrition estimator inside a personal calorie tracker.",
        profile_blurb(req.profile, include_health=False),
        day_blurb(req.todaySoFar, "today so far"),
        "",
        PORTION_GUIDE,
        "",
    ]
    lead = ""
    if req.fix:
        items = ", ".join(f"{i.name} {round(i.kcal)} kcal" for i in req.fix.items)
        lead += (f'This corrects an earlier estimate: "{_safe(req.fix.label)}" = {items}. '
                 "Apply the correction below and return the full corrected meal.\n")
    if photo_count:
        lead += (f"The person attached {photo_count} photo(s) of what they ate. Identify every food and drink and "
                 "estimate portions from plate and bowl size and visible oil, butter or sauce. ")
    text = _safe(req.text.strip()) or "(no description, use the photo)"
    parts.append(lead + f'Their description: """{text}"""')
    parts.append(
        "If they give exact amounts or weights, use those exactly. Otherwise use typical home portions for "
        "the cuisine the food belongs to. Be realistic, not optimistic: include cooking oil, butter, "
        "sauces, sugar in drinks.\n"
        "Return ONLY JSON in this exact shape:\n"
        '{"label":"short name for the meal, max 6 words","items":[{"name":"food with portion","kcal":0,"p":0,"c":0,"f":0,"s":0}],'
        '"assumptions":"short phrase on portions or oil you assumed, or empty if amounts were exact","alcohol":0,'
        '"note":"one short, specific, encouraging sentence on how this fits their goal and what\'s left today. No emoji."}\n'
        'p, c, f are grams of protein, carbs, fat. s is grams of total sugar (natural and added: fruit, milk, '
        'sweets, sauces, sugar or syrup in drinks; 1 tsp sugar is about 4 g). "alcohol" is the number of standard drinks in this entry '
        '(0 if none, one decimal). If there is no food, return {"items":[],"note":"That doesn\'t look like food."}.'
    )
    return "\n".join(parts)


def _hhmm(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%d %H:%M")


def history_log(meals: list[LoggedMeal], skin: list[SkinEntry]) -> str:
    rows: list[tuple[datetime, str]] = []
    for m in meals:
        kind = f"DRINKS ({m.alcoholStd:g} std)" if m.alcoholStd > 0 else "MEAL"
        items = f" [{'; '.join(m.items)}]" if m.items else ""
        rows.append((m.at, f"{_hhmm(m.at)} {kind}: {m.label}{items}"))
    for s in skin:
        sev = f"{s.score}/5" if s.score is not None else SEVERITY[s.severity] if s.severity is not None else "note"
        extra = " - ".join(x for x in [s.text.strip(), ", ".join(s.tags)] if x)
        rows.append((s.at, f"{_hhmm(s.at)} SKIN: {sev}{' - ' + extra if extra else ''}"))
    rows.sort(key=lambda r: r[0])
    return "\n".join(r[1] for r in rows) or "(nothing logged yet)"


COACH_RULES = (
    'You are a friendly, direct personal nutrition coach inside their calorie tracker. Talk to them as "you". '
    "Be specific to their numbers, practical and brief (under 120 words). Plain text, no markdown, no emoji. "
    "Base suggestions on the food they actually log, not on generic staples they may not eat. Don't assume any one cuisine. "
    "Take their health notes into account. If they have a skin condition (such as eczema, psoriasis or hives): favour an anti-inflammatory, whole-food pattern (omega-3 rich "
    "fish, nuts and seeds, colourful vegetables, yogurt/probiotics if tolerated, enough water), never tell them to cut "
    "out whole food groups without a dermatologist or allergist, and if they mention a flare, help them spot possible "
    "food patterns from their log. Never comment on dosing or changing their medication; send that to their doctor. "
    "If they log alcohol: count drinks as calories; for a skin condition, treat alcohol as a possible flare trigger (it widens blood "
    "vessels and beer and wine are high in histamine) when looking at flares, and be matter-of-fact, not preachy; "
    "mention it when weekly drinks are high (over about 10-14 standard drinks) or clearly line up with flares. "
    "Never recommend going below 1500 kcal for a male or 1200 for a female. Days with 0 kcal were probably not logged."
)

FLARE_RULES = (
    "When they ask what triggered a flare or inflammation: look at foods and other notes (sleep, stress, sweat, "
    "products, weather, medication timing) in the 6-72 hours before each flare, compare against calm days, and name "
    "the top 2-3 suspects with how often each preceded a flare versus calm days. Say how confident you are, and say "
    "when there isn't enough data yet (fewer than about 3 flares). Remind them briefly that this shows a pattern, not "
    "proof, and that an allergist can test suspected foods. Suggest one practical next step, such as noting that food "
    "carefully for 2 weeks. You may go up to 200 words for this kind of question."
)


def coach_context(req: CoachRequest) -> str:
    week = "\n".join(
        f"{d.date}: {round(d.kcal)} kcal, {round(d.protein)}g P" + (f", {d.alcoholStd:g} standard drinks" if d.alcoholStd else "")
        for d in req.week
    ) or "(no days logged)"
    return "\n".join([
        COACH_RULES,
        profile_blurb(req.profile, include_health=True),
        day_blurb(req.today, f"today (now {req.now.strftime('%H:%M')})"),
        "Last 7 days:",
        week,
        "",
        "Full log of meals and skin notes, last 30 days, oldest first:",
        history_log(req.meals30, req.skin30),
        "",
        FLARE_RULES,
        "",
        "Question: ",
    ])


def flare_explain_prompt(suspects: list[Suspect], flares: int, calm: int, health_notes: str = "") -> str:
    table = "\n".join(
        f"- {s.factor} ({s.kind}): before {s.flaresWith} of {flares} flares ({s.flareRate:.0%}) vs {s.calmRate:.0%} "
        f"of {calm} calm days; {s.lift:.1f}x as common before flares; confidence {s.confidence}"
        for s in suspects
    ) or "- No factor stood out."
    return (
        "You explain skin flare patterns to someone inside their food and skin tracker. Plain text, no markdown, no emoji, "
        "under 150 words. Talk to them as \"you\".\n"
        "A statistics step already compared what was logged 6-72 hours before each flare against calm days. "
        "Use ONLY these results; do not invent other suspects or numbers:\n"
        f"{table}\n"
        "Explain the top suspects in plain words with the numbers, and how confident to be. Say clearly this is a "
        "pattern, not proof, and that an allergist or dermatologist can test suspected foods. Never suggest cutting "
        "out whole food groups, and never comment on medication; send that to their doctor. End with one practical "
        "next step, such as noting that food carefully for 2 weeks.\n"
        'Return ONLY JSON: {"summary":"your explanation"}'
    )
