-- Allow course authors to read their own enrollment and progress on published courses.
-- This lets a teacher enroll in a course they created to test the learner experience.
drop policy if exists umlivo_course_enrollments_read on public.course_enrollments;
create policy umlivo_course_enrollments_read on public.course_enrollments
for select to authenticated
using (
  learner_id = (select auth.uid())
  or exists (
    select 1 from public.courses c
    where c.id = course_id and c.author_id = (select auth.uid())
  )
);

notify pgrst, 'reload schema';
