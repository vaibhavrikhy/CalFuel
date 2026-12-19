# CalFuel

A calorie, macro, water, alcohol and skin-flare tracker with an AI coach, built as an iPhone home-screen app (PWA).

## About

It is a personal project for a small, invite-only group. There is no public sign-up, and the real app (apart from the demo above) is not hosted anywhere public: its services run on the owner's own computer and are reached privately over [Tailscale](https://tailscale.com). It runs entirely on free tiers.

## What it does

- **Log meals** from a photo or a short description. An AI estimate fills in calories, protein, carbs, fat and sugar, and you can edit the numbers or type them in yourself.
- **Daily targets** from your own profile (Mifflin-St Jeor), or your own calorie and macro goals.
- **Water** with a glass that fills up, quick-add buttons and optional reminders (web push).
- **Optional tracking**, chosen at setup:
  - **Drinks** (21+ only), in standard drinks, with a weekly summary.
  - **Skin notes** (text only, never photos) with a 0-5 score and tags, plus **flare patterns**: what was logged 6-72 hours before each flare compared with calm days. It is shown as a pattern, not proof.
- **Coach**: a chat that sees your own logs and gives short, practical suggestions. It sends medication questions to a doctor.

## How it's built

| Folder | What | Stack |
| --- | --- | --- |
| `web/` | The app people use | TypeScript, React, Vite PWA |
| `core-api/` | The system of record; the only service the browser calls | Java 21, Spring Boot, Gradle |
| `ai-service/` | Meal estimates, coach and flare explanations | Python 3.12, FastAPI, Gemini (free tier) |
| `jobs/` | Water reminders | Node, TypeScript, web push |
| `deploy/mac/` | Runs everything on a Mac under launchd | Shell, Tailscale Serve |

Data lives in [Supabase](https://supabase.com) Postgres. core-api checks each Supabase login token against the project's public keys, filters every query by the signed-in person, and runs under Postgres row-level security as a second layer. No one, including the owner, gets an in-app view of anyone else's data.

- `schema.sql`: the database schema and row-level security policies. `migrations/` holds later changes.
- `PROMPTS.md`: the estimator and coach prompts.

## Development

Build the demo with `npm run build:demo` in `web/` (output in `web/dist-demo/`). `.github/workflows/demo.yml` publishes it to GitHub Pages on every push.

Tests: `npx vitest run` in `web/`, `./gradlew test` in `core-api/` (needs Docker), `pytest` in `ai-service/`.

## Not medical advice

Calorie targets, estimates and flare patterns are approximations.

## Try it

**Live demo:** open the link under **About** at the top right of this page. It runs entirely in your browser with a made-up person's data: tap around, log a meal, add water, ask the coach. Nothing is saved and nothing is sent anywhere. Meal estimates and coach replies are canned in the demo; the real app uses an AI.

<p>
  <img src="docs/screenshots/today.png" alt="Today: calorie and macro rings, the day's timeline, a water glass and meals" width="260">
  <img src="docs/screenshots/flare-patterns.png" alt="Flare patterns: what came before skin flares compared with calm days" width="260">
  <img src="docs/screenshots/coach.png" alt="Coach: a chat that answers from your own log" width="260">
</p>

## License

[MIT](LICENSE)
