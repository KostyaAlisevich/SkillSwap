create table if not exists public.trusted_course_creators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.trusted_course_creators enable row level security;

create or replace function public.umlivo_can_create_learning_content()
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.is_admin is true)
    or exists (select 1 from public.trusted_course_creators t where t.user_id=auth.uid())
  );
$$;
revoke all on function public.umlivo_can_create_learning_content() from public, anon;
grant execute on function public.umlivo_can_create_learning_content() to authenticated;

revoke all on table public.trusted_course_creators from anon;
grant select, insert, delete on table public.trusted_course_creators to authenticated;
revoke update, truncate, references, trigger on table public.trusted_course_creators from authenticated;

create policy trusted_course_creators_admin_select on public.trusted_course_creators for select to authenticated
using (exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.is_admin is true));
create policy trusted_course_creators_admin_insert on public.trusted_course_creators for insert to authenticated
with check (exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.is_admin is true) and granted_by=auth.uid());
create policy trusted_course_creators_admin_delete on public.trusted_course_creators for delete to authenticated
using (exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.is_admin is true));

drop policy if exists umlivo_courses_insert_teacher on public.courses;
create policy umlivo_courses_insert_trusted_creator on public.courses for insert to authenticated
with check (author_id=auth.uid() and public.umlivo_can_create_learning_content() and status='draft');
drop policy if exists umlivo_courses_update_teacher on public.courses;
create policy umlivo_courses_update_trusted_creator on public.courses for update to authenticated
using (author_id=auth.uid() and public.umlivo_can_create_learning_content() and status in ('draft','rejected'))
with check (author_id=auth.uid() and public.umlivo_can_create_learning_content() and status in ('draft','rejected'));

drop policy if exists umlivo_course_modules_insert_teacher on public.course_modules;
create policy umlivo_course_modules_insert_trusted_creator on public.course_modules for insert to authenticated
with check (exists (select 1 from public.courses c where c.id=course_modules.course_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')));
drop policy if exists umlivo_course_modules_update_teacher on public.course_modules;
create policy umlivo_course_modules_update_trusted_creator on public.course_modules for update to authenticated
using (exists (select 1 from public.courses c where c.id=course_modules.course_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')))
with check (exists (select 1 from public.courses c where c.id=course_modules.course_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')));
drop policy if exists umlivo_course_modules_delete_teacher on public.course_modules;
create policy umlivo_course_modules_delete_trusted_creator on public.course_modules for delete to authenticated
using (exists (select 1 from public.courses c where c.id=course_modules.course_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')));

drop policy if exists umlivo_course_lessons_insert_teacher on public.course_lessons;
create policy umlivo_course_lessons_insert_trusted_creator on public.course_lessons for insert to authenticated
with check (exists (select 1 from public.course_modules m join public.courses c on c.id=m.course_id where m.id=course_lessons.module_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')));
drop policy if exists umlivo_course_lessons_update_teacher on public.course_lessons;
create policy umlivo_course_lessons_update_trusted_creator on public.course_lessons for update to authenticated
using (exists (select 1 from public.course_modules m join public.courses c on c.id=m.course_id where m.id=course_lessons.module_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')))
with check (exists (select 1 from public.course_modules m join public.courses c on c.id=m.course_id where m.id=course_lessons.module_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')));
drop policy if exists umlivo_course_lessons_delete_teacher on public.course_lessons;
create policy umlivo_course_lessons_delete_trusted_creator on public.course_lessons for delete to authenticated
using (exists (select 1 from public.course_modules m join public.courses c on c.id=m.course_id where m.id=course_lessons.module_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content() and c.status in ('draft','rejected')));

drop policy if exists umlivo_quizzes_author_insert on public.quizzes;
create policy umlivo_quizzes_trusted_insert on public.quizzes for insert to authenticated
with check (created_by=auth.uid() and exists (select 1 from public.courses c where c.id=quizzes.course_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content()));
drop policy if exists umlivo_quizzes_author_update on public.quizzes;
create policy umlivo_quizzes_trusted_update on public.quizzes for update to authenticated
using (created_by=auth.uid() and exists (select 1 from public.courses c where c.id=quizzes.course_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content()))
with check (created_by=auth.uid() and exists (select 1 from public.courses c where c.id=quizzes.course_id and c.author_id=auth.uid() and public.umlivo_can_create_learning_content()));

drop policy if exists umlivo_quiz_questions_author_write on public.quiz_questions;
create policy umlivo_quiz_questions_trusted_write on public.quiz_questions for all to authenticated
using (exists (select 1 from public.quizzes q join public.courses c on c.id=q.course_id where q.id=quiz_questions.quiz_id and q.created_by=auth.uid() and c.author_id=auth.uid() and public.umlivo_can_create_learning_content()))
with check (exists (select 1 from public.quizzes q join public.courses c on c.id=q.course_id where q.id=quiz_questions.quiz_id and q.created_by=auth.uid() and c.author_id=auth.uid() and public.umlivo_can_create_learning_content()));

drop policy if exists umlivo_quiz_options_author_write on public.quiz_options;
create policy umlivo_quiz_options_trusted_write on public.quiz_options for all to authenticated
using (exists (select 1 from public.quiz_questions x join public.quizzes q on q.id=x.quiz_id join public.courses c on c.id=q.course_id where x.id=quiz_options.question_id and q.created_by=auth.uid() and c.author_id=auth.uid() and public.umlivo_can_create_learning_content()))
with check (exists (select 1 from public.quiz_questions x join public.quizzes q on q.id=x.quiz_id join public.courses c on c.id=q.course_id where x.id=quiz_options.question_id and q.created_by=auth.uid() and c.author_id=auth.uid() and public.umlivo_can_create_learning_content()));

create or replace function public.umlivo_publish_quiz(p_quiz_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_course_id uuid; v_question_count integer;
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  select q.course_id into v_course_id from public.quizzes q join public.courses c on c.id=q.course_id
  where q.id=p_quiz_id and q.created_by=auth.uid() and c.author_id=auth.uid()
    and public.umlivo_can_create_learning_content() for update of q;
  if v_course_id is null then raise exception 'Тест не найден или у тебя нет прав на его публикацию'; end if;
  select count(*) into v_question_count from public.quiz_questions x where x.quiz_id=p_quiz_id;
  if v_question_count=0 then raise exception 'Добавь хотя бы один вопрос'; end if;
  if exists (select 1 from public.quiz_questions x left join lateral
    (select count(*) option_count,count(*) filter(where o.is_correct) correct_count from public.quiz_options o where o.question_id=x.id) stats on true
    where x.quiz_id=p_quiz_id and (stats.option_count<2 or stats.correct_count<>1))
  then raise exception 'В каждом вопросе должно быть минимум два варианта и ровно один правильный'; end if;
  update public.quizzes set is_published=true,updated_at=now() where id=p_quiz_id;
end;
$$;
revoke all on function public.umlivo_publish_quiz(uuid) from public, anon;
grant execute on function public.umlivo_publish_quiz(uuid) to authenticated;