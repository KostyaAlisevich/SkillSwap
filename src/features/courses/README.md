# Courses feature foundation

This module is the first data-access layer for the Umlivo 3.0 course system.

## Prerequisite

Apply `supabase/migrations/20261220000100_umlivo_learning_foundation.sql` in the Supabase SQL Editor after the existing Umlivo migrations. Do not run the legacy schema files again on a populated project.

## Exports

- `listPublishedCourses`: catalog query; only published rows are returned by the query and RLS.
- `getCourseBySlug`: course details, modules, and lesson outline. Lesson bodies are deliberately not selected by this outline query.
- `createCourseDraft`: creates a draft using the authenticated user's ID. Database RLS verifies that the user is an approved teacher.
- `submitCourseForReview`: sends an owned draft/rejected course to moderation through a server-side RPC.
- `enrollInFreeCourse`: server-side enrollment for published free courses only.
- `completeCourseLesson`: server-side, idempotent lesson completion for enrolled learners.

Paid checkout is intentionally absent. A paid course cannot be purchased until a payment provider, verified webhooks, refund handling, and platform/legal requirements are implemented.
