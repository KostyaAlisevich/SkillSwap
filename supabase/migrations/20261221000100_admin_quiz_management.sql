CREATE OR REPLACE FUNCTION public.admin_list_all_quizzes()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_skill_swap_admin() then
    raise exception 'Доступ только для администраторов';
  end if;
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', q.id, 'course_id', q.course_id, 'course_title', c.title,
      'title', q.title, 'description', q.description,
      'passing_score', q.passing_score, 'is_published', q.is_published,
      'created_at', q.created_at,
      'attempts_count', (select count(*) from public.quiz_attempts a where a.quiz_id=q.id),
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'prompt', x.prompt, 'explanation', x.explanation,
          'points', x.points, 'sort_order', x.sort_order,
          'options', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', o.id, 'label', o.label, 'is_correct', o.is_correct,
              'sort_order', o.sort_order
            ) order by o.sort_order, o.id)
            from public.quiz_options o where o.question_id=x.id
          ), '[]'::jsonb)
        ) order by x.sort_order, x.id)
        from public.quiz_questions x where x.quiz_id=q.id
      ), '[]'::jsonb)
    ) order by q.created_at desc
  ), '[]'::jsonb)
  into result
  from public.quizzes q
  join public.courses c on c.id=q.course_id;
  return result;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_save_quiz_content(p_quiz_id uuid, p_title text, p_description text, p_passing_score integer, p_questions jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  qrow jsonb; orow jsonb; v_question_id uuid; v_option_id uuid;
  v_seen_questions uuid[] := array[]::uuid[]; v_seen_options uuid[];
  v_attempts integer; v_correct_count integer;
begin
  if auth.uid() is null or not public.is_skill_swap_admin() then raise exception 'Доступ только для администраторов'; end if;
  if p_quiz_id is null or length(trim(coalesce(p_title,''))) < 3 or length(p_title)>160 then raise exception 'Проверь название теста'; end if;
  if p_passing_score < 1 or p_passing_score > 100 then raise exception 'Проходной балл должен быть от 1 до 100'; end if;
  if p_questions is null or jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions)<1 or jsonb_array_length(p_questions)>100 then raise exception 'В тесте должно быть от 1 до 100 вопросов'; end if;
  if not exists(select 1 from public.quizzes where id=p_quiz_id) then raise exception 'Тест не найден'; end if;
  select count(*) into v_attempts from public.quiz_attempts where quiz_id=p_quiz_id;
  update public.quizzes set title=trim(p_title), description=coalesce(p_description,''), passing_score=p_passing_score, updated_at=now() where id=p_quiz_id;

  for qrow in select value from jsonb_array_elements(p_questions) loop
    if length(trim(coalesce(qrow->>'prompt',''))) < 3 then raise exception 'Текст каждого вопроса должен содержать минимум 3 символа'; end if;
    if qrow->'options' is null or jsonb_typeof(qrow->'options') is distinct from 'array' or jsonb_array_length(qrow->'options')<2 or jsonb_array_length(qrow->'options')>8 then raise exception 'У каждого вопроса должно быть от 2 до 8 вариантов ответа'; end if;
    select count(*) into v_correct_count from jsonb_array_elements(qrow->'options') opt where coalesce((opt->>'is_correct')::boolean,false);
    if v_correct_count <> 1 then raise exception 'У каждого вопроса должен быть ровно один правильный ответ'; end if;

    if nullif(qrow->>'id','') is not null then
      v_question_id := (qrow->>'id')::uuid;
      if not exists(select 1 from public.quiz_questions where id=v_question_id and quiz_id=p_quiz_id) then raise exception 'Вопрос не принадлежит этому тесту'; end if;
      update public.quiz_questions set prompt=trim(qrow->>'prompt'), explanation=coalesce(qrow->>'explanation',''), points=greatest(1,least(100,coalesce((qrow->>'points')::integer,1))), sort_order=coalesce((qrow->>'sort_order')::integer,0) where id=v_question_id;
    else
      insert into public.quiz_questions(quiz_id,prompt,explanation,points,sort_order)
      values(p_quiz_id,trim(qrow->>'prompt'),coalesce(qrow->>'explanation',''),greatest(1,least(100,coalesce((qrow->>'points')::integer,1))),coalesce((qrow->>'sort_order')::integer,0))
      returning id into v_question_id;
    end if;
    v_seen_questions := array_append(v_seen_questions,v_question_id);
    v_seen_options := array[]::uuid[];

    for orow in select value from jsonb_array_elements(qrow->'options') loop
      if length(trim(coalesce(orow->>'label',''))) < 1 then raise exception 'Вариант ответа не может быть пустым'; end if;
      if nullif(orow->>'id','') is not null then
        v_option_id := (orow->>'id')::uuid;
        if not exists(select 1 from public.quiz_options where id=v_option_id and question_id=v_question_id) then raise exception 'Вариант ответа не принадлежит этому вопросу'; end if;
        update public.quiz_options set label=trim(orow->>'label'), is_correct=coalesce((orow->>'is_correct')::boolean,false), sort_order=coalesce((orow->>'sort_order')::integer,0) where id=v_option_id;
      else
        insert into public.quiz_options(question_id,label,is_correct,sort_order)
        values(v_question_id,trim(orow->>'label'),coalesce((orow->>'is_correct')::boolean,false),coalesce((orow->>'sort_order')::integer,0))
        returning id into v_option_id;
      end if;
      v_seen_options := array_append(v_seen_options,v_option_id);
    end loop;

    if v_attempts=0 then
      delete from public.quiz_options where question_id=v_question_id and not(id=any(v_seen_options));
    elsif exists(select 1 from public.quiz_options where question_id=v_question_id and not(id=any(v_seen_options))) then
      raise exception 'Нельзя удалять варианты ответов из теста с историей попыток.';
    end if;
  end loop;

  if v_attempts=0 then
    delete from public.quiz_options where question_id in (select id from public.quiz_questions where quiz_id=p_quiz_id and not(id=any(v_seen_questions)));
    delete from public.quiz_questions where quiz_id=p_quiz_id and not(id=any(v_seen_questions));
  elsif exists(select 1 from public.quiz_questions where quiz_id=p_quiz_id and not(id=any(v_seen_questions))) then
    raise exception 'Нельзя удалять вопросы из теста, по которому уже есть попытки. Измени текст или варианты ответа вместо удаления.';
  end if;
end;
$function$
;

revoke all on function public.admin_list_all_quizzes() from public, anon;
revoke all on function public.admin_save_quiz_content(uuid,text,text,integer,jsonb) from public, anon;
grant execute on function public.admin_list_all_quizzes() to authenticated;
grant execute on function public.admin_save_quiz_content(uuid,text,text,integer,jsonb) to authenticated;
