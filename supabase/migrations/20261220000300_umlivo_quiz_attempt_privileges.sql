-- Prevent clients from forging quiz scores or passing flags when creating attempts.
-- Safe for projects that have already applied migration 002.
begin;
revoke insert on public.quiz_attempts from public, anon, authenticated;
grant insert (quiz_id, learner_id) on public.quiz_attempts to authenticated;
notify pgrst, 'reload schema';
commit;
