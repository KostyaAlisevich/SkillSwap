-- Umlivo: complete admin user statistics, manual stats editing and teacher role control.
-- Run once in Supabase SQL Editor after admin_panel_complete.sql and umlivo_2.sql.

begin;

-- Manual teacher grants do not require a submitted application.
alter table public.teachers alter column application_id drop not null;

-- Preserve lesson history and reviews when a teacher role is revoked.
alter table public.teacher_lessons
  drop constraint if exists teacher_lessons_teacher_id_fkey;
alter table public.teacher_lessons
  add constraint teacher_lessons_teacher_id_fkey
  foreign key (teacher_id) references public.profiles(user_id) on delete cascade;

alter table public.teacher_lesson_reviews
  drop constraint if exists teacher_lesson_reviews_teacher_id_fkey;
alter table public.teacher_lesson_reviews
  add constraint teacher_lesson_reviews_teacher_id_fkey
  foreign key (teacher_id) references public.profiles(user_id) on delete cascade;

create or replace function public.admin_get_user_details(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;
  if p_user_id is null then raise exception 'Пользователь не выбран'; end if;

  select jsonb_build_object(
    'profile', jsonb_build_object(
      'user_id', p.user_id,
      'email', coalesce(u.email,''),
      'display_name', p.display_name,
      'coins', p.coins,
      'xp', p.xp,
      'level', p.level,
      'achievements', coalesce(p.achievements,'[]'::jsonb),
      'bio', coalesce(p.bio,''),
      'created_at', u.created_at,
      'is_admin', coalesce(p.is_admin,false),
      'is_suspended', coalesce(p.is_suspended,false),
      'profile_public', coalesce(p.profile_public,true)
    ),
    'teacher', jsonb_build_object(
      'active', t.user_id is not null,
      'specialty', coalesce(t.specialty,''),
      'about', coalesce(t.about,''),
      'is_listed', coalesce(t.is_listed,false),
      'approved_at', t.approved_at,
      'application_id', t.application_id
    ),
    'statistics', jsonb_build_object(
      'requests_created', (select count(*) from public.requests r where r.owner_id=p.user_id),
      'requests_open', (select count(*) from public.requests r where r.owner_id=p.user_id and r.status='open'),
      'requests_in_progress', (select count(*) from public.requests r where r.owner_id=p.user_id and r.status='in_progress'),
      'requests_completed_as_owner', (select count(*) from public.requests r where r.owner_id=p.user_id and r.status='completed'),
      'tasks_completed_as_helper', (select count(*) from public.requests r where r.helper_id=p.user_id and r.status='completed'),
      'tasks_active_as_helper', (select count(*) from public.requests r where r.helper_id=p.user_id and r.status='in_progress'),
      'task_reviews_received', (select count(*) from public.request_reviews rr where rr.recipient_id=p.user_id),
      'task_rating_average', (select coalesce(round(avg(rr.rating)::numeric,2),0) from public.request_reviews rr where rr.recipient_id=p.user_id),
      'lessons_as_teacher', (select count(*) from public.teacher_lessons l where l.teacher_id=p.user_id),
      'lessons_completed_as_teacher', (select count(*) from public.teacher_lessons l where l.teacher_id=p.user_id and l.status='completed'),
      'lessons_as_learner', (select count(*) from public.teacher_lessons l where l.learner_id=p.user_id),
      'teacher_reviews_received', (select count(*) from public.teacher_lesson_reviews tr where tr.teacher_id=p.user_id),
      'teacher_rating_average', (select coalesce(round(avg(tr.rating)::numeric,2),0) from public.teacher_lesson_reviews tr where tr.teacher_id=p.user_id),
      'followers', (select count(*) from public.user_follows f where f.followed_id=p.user_id),
      'following', (select count(*) from public.user_follows f where f.follower_id=p.user_id)
    )
  ) into v_result
  from public.profiles p
  left join auth.users u on u.id=p.user_id
  left join public.teachers t on t.user_id=p.user_id
  where p.user_id=p_user_id;

  if v_result is null then raise exception 'Пользователь не найден'; end if;
  return v_result;
end;
$$;

create or replace function public.admin_update_user_stats(
  p_user_id uuid,
  p_xp integer,
  p_coins numeric,
  p_achievements jsonb,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_xp integer;
  v_old_coins numeric;
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;
  if p_user_id is null or p_xp is null or p_xp < 0 or p_xp > 100000000 then
    raise exception 'XP должен быть от 0 до 100000000';
  end if;
  if p_coins is null or p_coins < 0 or p_coins > 100000000 then
    raise exception 'Баланс должен быть от 0 до 100000000';
  end if;
  if p_achievements is null or jsonb_typeof(p_achievements) <> 'array' then
    raise exception 'Достижения должны быть JSON-массивом';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_achievements) a
    where jsonb_typeof(a) <> 'string'
  ) then raise exception 'Каждое достижение должно быть строковым ID'; end if;
  if nullif(trim(coalesce(p_reason,'')),'') is null then
    raise exception 'Укажи причину изменения статистики';
  end if;

  select xp,coins into v_old_xp,v_old_coins
  from public.profiles where user_id=p_user_id for update;
  if not found then raise exception 'Пользователь не найден'; end if;

  update public.profiles
  set xp=p_xp, coins=round(p_coins,2), achievements=p_achievements
  where user_id=p_user_id;

  perform public.admin_write_log(
    'Ручное изменение статистики','user',p_user_id::text,
    jsonb_build_object(
      'old_xp',v_old_xp,'new_xp',p_xp,
      'old_coins',v_old_coins,'new_coins',round(p_coins,2),
      'achievements',p_achievements,
      'reason',left(trim(p_reason),200)
    )
  );
end;
$$;

create or replace function public.admin_set_teacher_role(
  p_user_id uuid,
  p_grant boolean,
  p_age integer default null,
  p_specialty text default 'Наставник Umlivo',
  p_about text default 'Учитель Umlivo, добавлен администратором.'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;
  if p_user_id is null or p_user_id=auth.uid() then
    raise exception 'Нельзя изменить собственную роль этим действием';
  end if;
  if not exists(select 1 from public.profiles where user_id=p_user_id) then
    raise exception 'Пользователь не найден';
  end if;

  if p_grant then
    if coalesce(p_age,0) < 18 or p_age > 100 then
      raise exception 'Статус учителя можно выдать только после подтверждения возраста 18+';
    end if;
    if char_length(trim(coalesce(p_specialty,''))) < 2 or char_length(trim(coalesce(p_specialty,''))) > 100 then
      raise exception 'Укажи специализацию от 2 до 100 символов';
    end if;
    if char_length(coalesce(p_about,'')) > 1200 then
      raise exception 'Описание не должно превышать 1200 символов';
    end if;

    insert into public.teachers(user_id,application_id,specialty,about,is_listed)
    values(p_user_id,null,trim(p_specialty),trim(coalesce(p_about,'')),true)
    on conflict(user_id) do update
      set specialty=excluded.specialty,about=excluded.about,is_listed=true;
    insert into public.notifications(user_id,type,title,body)
    values(p_user_id,'teacher_decision','Статус учителя выдан',
      'Администратор Umlivo вручную присвоил тебе роль учителя. Заявка не требовалась.');
    perform public.admin_write_log('Выдача роли учителя','user',p_user_id::text,
      jsonb_build_object('age_confirmed',p_age,'specialty',trim(p_specialty),'manual',true));
  else
    delete from public.teachers where user_id=p_user_id;
    if not found then raise exception 'У пользователя нет роли учителя'; end if;
    insert into public.notifications(user_id,type,title,body)
    values(p_user_id,'teacher_decision','Роль учителя снята',
      'Администратор Umlivo снял с твоего аккаунта роль учителя.');
    perform public.admin_write_log('Снятие роли учителя','user',p_user_id::text,
      jsonb_build_object('manual',true));
  end if;
end;
$$;

revoke all on function public.admin_get_user_details(uuid) from public,anon;
revoke all on function public.admin_update_user_stats(uuid,integer,numeric,jsonb,text) from public,anon;
revoke all on function public.admin_set_teacher_role(uuid,boolean,integer,text,text) from public,anon;

grant execute on function public.admin_get_user_details(uuid) to authenticated;
grant execute on function public.admin_update_user_stats(uuid,integer,numeric,jsonb,text) to authenticated;
grant execute on function public.admin_set_teacher_role(uuid,boolean,integer,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
