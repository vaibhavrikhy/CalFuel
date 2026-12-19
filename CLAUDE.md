# CalFuel

A calorie, macro, alcohol, water and skin-flare tracker with an AI coach. It is an iPhone home-screen app (PWA) for a small, invite-only group of people, and it runs on free tiers only.

Personal context for the owner (health notes, preferences, the deployment address) lives in `CLAUDE.local.md` and `private/`, which are gitignored and never committed.

## Read first
- `schema.sql`: Supabase Postgres schema with row-level security. `migrations/` holds the changes, run by hand in the Supabase SQL Editor.
- `PROMPTS.md`: the estimator and coach prompts, and the portion guide.

## Monorepo layout
- `web/`: TypeScript, React, Vite PWA (iPhone home-screen app)
- `core-api/`: Java 21, Spring Boot 4, Gradle. The system of record and the only service the browser calls.
- `ai-service/`: Python 3.12, FastAPI (meal estimates, coach, flare analysis)
- `jobs/`: Node, TypeScript (web-push water reminders)
- `deploy/mac/`: runs the services on a Mac under launchd (127.0.0.1 only), reached over Tailscale Serve HTTPS. `deploy/mac/deploy.sh` ships any change.

## Product rules (keep these)
- **$0 to run.** Free tiers only. No paid API keys and no card or billing account attached to any service. The AI runs on Gemini's free tier only (`ai-service/app/providers/gemini.py`). Never add a paid provider (this includes the Claude/Anthropic API, OpenAI and paid Gemini). If Gemini's free tier changes or needs a card, stop and ask the owner before adding another provider.
- **Design:** frosted "liquid glass" cards, mobile first. Bottom tab bar (Today, Week, camera button, Coach, Profile) with a round camera button that opens a slide-up log sheet.
- **iPhone first.** Test at 320, 390 and 430 px. Inputs use a 16px font so iOS doesn't zoom. Grids use `minmax(0,1fr)`. Use safe-area insets.
- **Logging:** usually photos or exact descriptions. Don't assume any one cuisine, and never show generic preset foods. The "Log again" row is built from the person's own most-logged meals.
- **Skin notes are text only.** No skin photos. Severity is Clear, Mild, Flaring or Bad flare, plus a 0-5 score and tags.
- **Drinks and skin are opt-in.** Setup asks two Yes/No questions: "Do you drink alcohol?" (only from 21; under 21 drinks are always off, enforced in core-api) and "Do you have a skin condition or allergy you want to track?". People who say No never see that part of the app. Change them in Profile.
- **Targets can be typed in.** Profile lets each person set their own calorie and macro goals; blank macros follow the calorie goal.
- **Alcohol** is logged like a meal. The estimator returns standard drinks (10 g ethanol) and knows common pour sizes (shots, glasses, cans, pints). No cuisine is the default: the prompts, examples and portion guide stay cuisine-neutral.
- **Health notes** are optional, typed by each person, and go only to the coach (never to the estimator). The coach favours anti-inflammatory whole foods, never tells anyone to cut whole food groups without a doctor, treats alcohol as a possible skin trigger, and sends medication questions to their doctor.
- **Flare analysis:** a flare is a severity score of 3 or more. Compare foods, tags and drinks in the 6-72 h before each flare against calm days, name the top 2-3 suspects with a confidence level, and say when there isn't enough data (fewer than about 3 flares). Worse flares (4, 5) count for more than a 3 when working out how often a factor precedes a flare, but confidence and the "before N of M flares" count stay plain, unweighted numbers. Present it as a pattern, not proof.
- **Targets** use Mifflin-St Jeor from each person's own profile. There are no built-in stats: someone new fills in the setup screen first.

## Multi-user rules
- Accounts are invite-only: sign-ups stay off and the owner creates accounts in the Supabase dashboard.
- The owner manages accounts but the app has no admin screen or endpoint that shows anyone else's meals, photos, skin notes, health notes or water.
- Every new table needs row-level security, a per-user filter in every query, and user A vs user B tests.

## Conventions
- Secrets come from env vars only, never from tracked files. LLM keys exist only in ai-service.
- core-api checks the Supabase JWT against the project's public JWKS (ES256), so it holds no JWT secret. Every query filters by `sub`, and each transaction also switches to the `authenticated` role so row-level security applies as a second layer.
- Logs never contain meals, health notes, push endpoints or secrets.
- The model's JSON is validated with Pydantic; retry once, then return a clear error the UI can show.
