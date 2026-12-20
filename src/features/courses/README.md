# Umlivo learning workspace

The learning area is being migrated incrementally from the original skill-exchange product. Existing profiles, accounts, requests, XP, coins, teacher records, reviews and messages remain in place.

## Frontend modules

- `CourseCenter.jsx` — course catalogue, course details, teacher editor and enrollment.
- `courseService.js` — course, lesson and progress operations.
- `LearningWorkspace.jsx` — learner/teacher dashboard, assessments, certificates, communities, live scheduling/chat, AI tutor and marketplace catalogue.
- `learningService.js` — Supabase operations for the expanded learning workspace.

## Database setup

Apply the migrations in order in the Supabase SQL Editor:

1. `supabase/migrations/20261220000100_umlivo_learning_foundation.sql`
2. `supabase/migrations/20261220000200_umlivo_full_learning.sql`

The migrations are additive and do not drop legacy tables or rewrite existing account data. Run them against a backup first. The project owner must verify the assumptions about `profiles(user_id)` and `teachers(user_id)` against the live Supabase schema before applying.

## AI tutor setup

Deploy the Edge Function from the repository root:

```bash
supabase functions deploy umlivo-ai
```

Set server-side Supabase Function secrets (never expose these as `VITE_` variables):

```bash
supabase secrets set AI_API_KEY=YOUR_PROVIDER_KEY
supabase secrets set AI_BASE_URL=https://api.openai.com/v1
supabase secrets set AI_MODEL=gpt-4o-mini
```

For an OpenAI-compatible provider, set its compatible base URL and model name. The Edge Function validates the user's Supabase session, stores private conversation history, and applies a per-user request limit. Provider keys remain server-side.

## Integration boundaries

- Course checkout and payments are intentionally disabled. Paid course prices are display metadata only; no order, payment, coin debit or payout is performed.
- Live sessions provide scheduling, participant authorization, private meeting-link retrieval and an in-app text chat. A video provider/streaming service is not bundled; a teacher may attach an HTTPS meeting URL.
- AI answers require the Edge Function deployment and provider secrets above.
- Certificate issuance is server-checked: all course lessons and all published course tests must be completed/passed. Public verification returns only validity, course title and issue date.

## Verification

Run `npm ci` and `npm run build` from the repository root after changes. A successful frontend build does not prove that the Supabase migrations have been applied or that Edge Function secrets are configured; those require separate project-owner setup and live testing.
