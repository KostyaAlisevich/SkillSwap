-- Open teacher applications to all users aged 18+.
-- Reviews, ratings, teaching tenure and entrance tests are not eligibility criteria.
alter table public.teacher_applications
  add column if not exists experience text not null default '',
  add column if not exists sample_lesson text not null default '';

create or replace function public.umlivo_apply_teacher_v2(
  p_first_name text,
  p_last_name text,
  p_age integer,
  p_specialty text,
  p_about text,
  p_strengths text,
  p_experience text,
  p_sample_lesson text,
  p_contact_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Необходимо войти в аккаунт';
  end if;
  if coalesce(p_age, 0) < 18 then
    raise exception 'Подать заявку могут только пользователи от 18 лет';
  end if;
  if p_age > 100 then
    raise exception 'Проверь указанный возраст';
  end if;
  if exists (select 1 from public.teachers where user_id = v_uid) then
    raise exception 'Статус учителя уже получен';
  end if;
  if exists (
    select 1 from public.teacher_applications
    where user_id = v_uid and status = 'pending'
  ) then
    raise exception 'Заявка уже находится на рассмотрении';
  end if;
  if length(trim(coalesce(p_first_name, ''))) = 0
     or length(trim(coalesce(p_last_name, ''))) = 0
     or length(trim(coalesce(p_specialty, ''))) = 0
     or length(trim(coalesce(p_about, ''))) < 20
     or length(trim(coalesce(p_strengths, ''))) < 20
     or length(trim(coalesce(p_sample_lesson, ''))) < 80
     or length(trim(coalesce(p_contact_email, ''))) = 0 then
    raise exception 'Заполни обязательные поля заявки и добавь пример урока (не менее 80 символов)';
  end if;

  insert into public.teacher_applications(
    user_id, first_name, last_name, age, specialty, about,
    strengths, improvements, contact_email, experience, sample_lesson
  )
  values (
    v_uid, trim(p_first_name), trim(p_last_name), p_age, trim(p_specialty),
    trim(p_about), trim(p_strengths), left(coalesce(p_experience, ''), 1200),
    trim(p_contact_email), left(coalesce(p_experience, ''), 1200),
    left(trim(p_sample_lesson), 6000)
  )
  returning id into v_id;

  insert into public.notifications(user_id, type, title, body, entity_id)
  select u.id, 'teacher_application', 'Новая заявка учителя',
         'Поступила новая заявка Umlivo Teacher.', v_id
  from auth.users u
  where lower(u.email) = 'alisevickonstantin@gmail.com'
  on conflict do nothing;

  return v_id;
end;
$function$;

revoke all on function public.umlivo_apply_teacher_v2(text,text,integer,text,text,text,text,text,text) from public;
revoke all on function public.umlivo_apply_teacher_v2(text,text,integer,text,text,text,text,text,text) from anon;
grant execute on function public.umlivo_apply_teacher_v2(text,text,integer,text,text,text,text,text,text) to authenticated;

revoke all on function public.umlivo_apply_teacher(text,text,integer,text,text,text,text,text) from public, anon, authenticated;

drop trigger if exists umlivo_teacher_invitation_after_task_review on public.request_reviews;
drop function if exists public.umlivo_invite_teacher_after_task_review();

update public.notifications
set title = 'Открыта подача заявок на статус учителя',
    body = 'Если тебе уже исполнилось 18 лет, ты можешь самостоятельно подать заявку в разделе «Наставники и занятия». Отзывы и рейтинги не требуются. Решение принимает основатель Umlivo.'
where type = 'teacher_invitation';

notify pgrst, 'reload schema';
