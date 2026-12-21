-- Publish quizzes through a server-side function.
-- Answer-key columns are intentionally not readable by authenticated browser clients.
create or replace function public.umlivo_publish_quiz(p_quiz_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_course_id uuid;
  v_question_count integer;
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  select q.course_id into v_course_id
  from public.quizzes q
  join public.courses c on c.id = q.course_id
  where q.id = p_quiz_id
    and q.created_by = auth.uid()
    and c.author_id = auth.uid()
    and exists (select 1 from public.teachers t where t.user_id = auth.uid())
  for update of q;
  if v_course_id is null then raise exception 'Тест не найден или у тебя нет прав на его публикацию'; end if;
  select count(*) into v_question_count from public.quiz_questions x where x.quiz_id = p_quiz_id;
  if v_question_count = 0 then raise exception 'Добавь хотя бы один вопрос'; end if;
  if exists (
    select 1 from public.quiz_questions x
    left join lateral (
      select count(*) as option_count, count(*) filter (where o.is_correct) as correct_count
      from public.quiz_options o where o.question_id = x.id
    ) stats on true
    where x.quiz_id = p_quiz_id and (stats.option_count < 2 or stats.correct_count <> 1)
  ) then raise exception 'В каждом вопросе должно быть минимум два варианта и ровно один правильный'; end if;
  update public.quizzes set is_published = true, updated_at = now() where id = p_quiz_id;
end;
$fn$;
revoke all on function public.umlivo_publish_quiz(uuid) from public, anon;
grant execute on function public.umlivo_publish_quiz(uuid) to authenticated;
notify pgrst, 'reload schema';
