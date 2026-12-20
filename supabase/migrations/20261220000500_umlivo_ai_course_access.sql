-- Restrict AI course context to published courses the learner may access.
-- Also repairs existing installations that applied migration 002 already.
begin;
drop policy if exists umlivo_ai_conversations_insert on public.ai_tutor_conversations;
create policy umlivo_ai_conversations_insert on public.ai_tutor_conversations
for insert to authenticated with check (
  user_id=auth.uid() and (
    course_id is null or exists (
      select 1 from public.courses c
      where c.id=course_id and c.status='published'
        and (
          c.author_id=auth.uid() or exists (
            select 1 from public.course_enrollments e
            where e.course_id=c.id and e.learner_id=auth.uid() and e.status in ('active','completed')
          )
        )
    )
  )
);
notify pgrst, 'reload schema';
commit;
