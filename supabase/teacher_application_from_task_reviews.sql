-- Legacy script retired.
-- Teacher applications are now open to any authenticated applicant aged 18+.
-- Reviews, ratings and invitation notifications are no longer used as eligibility criteria.
-- The active implementation is in:
-- supabase/migrations/20261221080000_open_teacher_applications_for_adults.sql
drop trigger if exists umlivo_teacher_invitation_after_task_review on public.request_reviews;
drop function if exists public.umlivo_invite_teacher_after_task_review();
