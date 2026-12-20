# Umlivo 3.0 — Technical specification

Status: foundation plus connected learning workspace (migration and provider setup still required)
Product direction: full learning platform  
Repository: `KostyaAlisevich/SkillSwap`

## 1. Product decisions

- Course access: free and paid.
- Real-money payments: disabled in the first implementation phase. Paid-course fields are reserved, but no checkout, payment capture, payout, or fake balance payment is allowed.
- Course creation: only approved teachers (an existing row in `public.teachers`). A teacher may create drafts; publication requires platform moderation.
- Design: branded purple visual system.
- Migration: preserve existing accounts, profiles, XP, levels, achievements, coins, teachers, applications, lessons, reviews, notifications, follows, blocks, messages, and request history.
- Legacy skill-exchange requests remain available as archived/legacy data until a separate migration and retention decision is approved. Do not drop legacy tables.

## 2. Existing system audit

Observed in the current repository:
- React 18.3, Vite 5.4, Supabase JS 2.57, lucide-react.
- Authentication and Supabase client are already present.
- The application entry is `src/main.jsx`; the main product is still concentrated in a large `src/App.jsx`.
- `src/UmlivoHub.jsx` currently combines teacher discovery, teacher applications, lessons, lesson chat, reviews, notifications, and old Academy resources.
- `src/AdminPanel.jsx` contains legacy administration and newer user statistics/teacher-role controls.
- Existing database migrations include the original skill-exchange schema, `umlivo_2.sql`, and `admin_user_management.sql`.
- The current UI contains legacy skill-exchange copy and a mixture of blue hard-coded values and a purple browser theme-color. This foundation introduces design tokens; visual migration should happen feature-by-feature.
- The repository does not currently expose a dedicated router or feature-module structure in the audited entry files.

Audit limitations:
- This is a source-level repository audit. No live Supabase schema introspection, credentials, local npm install, build, browser test, or Vercel deployment was performed.
- SQL migrations must be reviewed against the actual Supabase schema and applied by the project owner.
- Existing SQL files contain historical assumptions. New migrations must be additive and must not re-run old setup scripts blindly.

## 3. Product architecture

### Learner experience
1. Home: continue learning, recommended courses, recent activity, upcoming live sessions.
2. Catalog: search, categories, filters, course detail, free/paid labels.
3. Course player: modules, lessons, text/video/resources, lesson progress.
4. Assessments: quizzes, exams, assignments, teacher review.
5. Certificates: issued certificates and public verification.
6. AI tutor: course-aware explanations, practice prompts, safe study support.
7. Communities: learning groups, posts, comments, reactions, moderation.
8. Live: schedule, booking, private room, session chat, safety/report controls.
9. Marketplace: free and paid course listings; payments are disabled until provider/legal readiness.
10. Profile: learning history, achievements, certificates, privacy settings.

### Teacher experience
- Teacher dashboard, course editor, modules/lessons, draft submission, moderation state, learners, assignments, schedule, live sessions, course analytics.
- Only approved teacher accounts may create courses.
- Teachers cannot directly set a course to published. Publication is a privileged moderation action to be implemented server-side.
- Revoking teacher status must not delete historical courses, lesson records, reviews, or certificates.

### Administration
- Preserve current founder/admin controls.
- Add course moderation, reports, community moderation, certificate revocation, live-session safety operations, marketplace configuration, and audit log.
- All privileged actions must be checked server-side; client-side role flags are display hints only.

## 4. Data model roadmap

### Existing data — preserve
- `auth.users`, `profiles`, `teachers`, `teacher_applications`, `teacher_lessons`, `teacher_lesson_reviews`, `teacher_lesson_messages`, `notifications`, `user_follows`, `user_blocks`, `requests`, `request_messages`, `request_reviews`, admin logs/settings and XP/achievement fields.

### Learning foundation (migration 001)
- `courses`: course metadata, author, moderation state, free/paid access metadata.
- `course_modules`: ordered sections.
- `course_lessons`: lesson content and preview flag.
- `course_enrollments`: learner access and enrollment source.
- `course_lesson_progress`: idempotent lesson completion records.

### Later additive migrations
- Assessment: `quizzes`, `quiz_questions`, `quiz_options`, `quiz_attempts`, `quiz_answers`, `assignments`, `assignment_submissions`, `assignment_reviews`.
- Certificates: `certificates`, `certificate_templates`, revocation/verification data.
- Communities: `communities`, `community_members`, `community_posts`, `community_comments`, `community_reactions`, moderation records.
- Live: `live_sessions`, `live_participants`, `live_chat_messages`, `teacher_availability`.
- AI: `ai_conversations`, `ai_messages`, `ai_usage`, `ai_feedback`.
- Marketplace: `course_products`, `orders`, `order_items`, `payments`, `refunds`, `instructor_payouts`. Do not activate payment flows until a provider, webhook verification, refund rules, tax/legal requirements, and guardian/merchant requirements are reviewed.

## 5. Authorization and security

- Enable RLS on every new user-facing table.
- Default deny: grant only required table/column operations.
- Course author identity must match `auth.uid()` and an approved row in `public.teachers`.
- Authors can create drafts and submit them for review; authors cannot self-publish.
- Published course metadata is readable to signed-in users. Lesson content is readable to the author, enrolled learners, or everyone only when explicitly marked as preview.
- Enrollment is server-mediated and only free published courses can be enrolled in during this phase.
- Lesson completion is server-mediated and idempotent.
- Quiz answer keys must never be exposed to ordinary client queries; grading is server-side.
- Certificates are issued only by a server function after eligibility checks. Public verification uses an unguessable public code and exposes only minimal certificate data.
- AI keys and payment secrets remain in Edge Function secrets; never ship them in Vite variables.
- Live rooms are private and membership-gated. Recording is off by default.
- Add rate limits, file validation, reporting, blocking, audit logs, and backup/restore procedures before public launch.

## 6. Frontend target structure

```text
src/
  app/                 # app shell, route table, providers, layouts
  components/          # shared UI primitives
  features/
    auth/
    home/
    catalog/
    courses/
    learning/
    assessments/
    certificates/
    teachers/
    live/
    communities/
    marketplace/
    ai/
    profile/
    achievements/
    notifications/
  admin/               # administration pages and components
  hooks/
  lib/                 # Supabase client, access helpers, formatting
  styles/              # tokens, global, layout, responsive
supabase/
  migrations/
  functions/
docs/
  UMLIVO_3_SPEC.md
```

Do not move the entire existing app in one change. Extract one feature at a time, keeping old routes/pages operational during the transition.

## 7. Phased implementation

1. Foundation: audit, branch, design tokens, additive learning schema, safe enrollment/progress RPCs.
2. App shell: routing, responsive navigation, purple design system, preserve auth/profile/admin.
3. Courses: catalog, details, teacher course editor, moderation workflow.
4. Learning: player, lesson state, learner dashboard.
5. Assessments: question editor, server grading, assignments and reviews.
6. Certificates: eligibility, issuance, PDF/rendering, public verification.
7. AI tutor: Edge Function, context filtering, usage limits and safe prompt policy.
8. Communities: groups, posts, comments, moderation and reporting.
9. Live: scheduling, provider integration, private rooms and safety.
10. Marketplace: free discovery first; payments only after provider and compliance review.
11. QA and release: migration rehearsal, RLS tests, multi-account tests, mobile/desktop checks, build, staged deployment.

## 8. Current implementation status

Implemented in the frontend and additive SQL migrations:
- Course catalogue, course details, teacher draft editor, persisted teacher course list, free enrollment, lesson progress and completion state.
- Teacher-created single-choice quizzes, server-side grading and pass thresholds.
- Server-checked course certificates and minimal public verification RPC.
- Public learning communities with membership and posts.
- Live-session scheduling, enrollment-gated participation for course sessions, private meeting-link retrieval and participant chat. The video room itself is external; no video provider is bundled.
- AI tutor conversation history and a Supabase Edge Function that calls an OpenAI-compatible provider. Provider secrets and function deployment are required.
- Marketplace catalogue for free and paid course listings. Payments, checkout and payouts remain disabled by design.

Not yet verified against the production Supabase project: live schema compatibility, RLS behavior with real accounts, Edge Function deployment/secrets, Realtime configuration and end-to-end browser workflows. A local Vite production build and isolated PostgreSQL-compatible migration execution are useful checks, but they do not replace production integration tests.

## 9. Acceptance criteria for the foundation

- No existing table is dropped or truncated.
- No existing user ID, profile, XP, level, achievement, coin balance, teacher record, lesson, review, or message is rewritten.
- A non-teacher cannot create a course.
- An approved teacher can create a draft and submit it for moderation.
- A teacher cannot publish a course by editing a row.
- Only published courses appear in the public catalog.
- Only enrolled learners, course authors, or explicitly preview lessons can read lesson content.
- Only free published courses can be enrolled in during this phase.
- Lesson completion is idempotent.
- No payment is captured and no client-side balance is treated as a payment.
- Migration is additive and safe to roll back before application data is created; after data exists, use forward-fix migrations rather than destructive rollback.

## 10. Environment

Existing frontend environment variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Future server-only secrets (names to be selected when integrations are implemented):
- AI provider API key.
- Live/video provider credentials.
- Payment provider secrets and webhook signing secret.

Never prefix server-only secrets with `VITE_`.


## Исправления безопасности и навигации

- Миграция `20261220000300_umlivo_quiz_attempt_privileges.sql` ограничивает создание попытки теста только полями `quiz_id` и `learner_id`. Результат, процент и флаг прохождения записывает только серверная RPC-функция проверки ответов.
- В списке обучения используется фактическая дата записи `course_enrollments.enrolled_at`.
- Быстрые переходы ведут к каталогу, моему обучению, тестам, сертификатам, сообществам, Live, AI-репетитору и маркетплейсу.
- На мобильных устройствах основные разделы находятся в нижней панели, настройки и административная панель — в меню «Ещё».

- Миграция `20261220000400_umlivo_course_slug_insert.sql` добавляет недостающее право на необязательный `slug`, который отправляется при создании черновика курса.
- Миграция `20261220000500_umlivo_ai_course_access.sql` и проверка в Edge Function не позволяют использовать AI-контекст неопубликованного курса или курса, на который пользователь не записан.
