-- Fix teacher invitation criteria.
-- Only reviews for completed feed tasks (request_reviews) count toward teacher invitations.
-- Reviews of teacher lessons must never trigger an invitation.
begin;

create unique index if not exists notifications_single_teacher_invitation
  on public.notifications(user_id, type)
  where type = 'teacher_invitation';

create or replace function public.umlivo_review_teacher_lesson(
  p_lesson_id uuid,
  p_rating integer,
  p_comment text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.teacher_lessons%rowtype;
begin
  if p_rating not between 1 and 5 then
    raise exception 'Оценка должна быть от 1 до 5';
  end if;

  select * into l
  from public.teacher_lessons
  where id = p_lesson_id;

  if not found or l.learner_id <> auth.uid() or l.status <> 'completed' then
    raise exception 'Оценить можно только завершённое занятие';
  end if;

  insert into public.teacher_lesson_reviews(
    lesson_id, teacher_id, learner_id, rating, comment
  )
  values (
    l.id, l.teacher_id, l.learner_id, p_rating, left(coalesce(p_comment, ''), 600)
  );

  if p_rating between 4 and 5 then
    insert into public.teacher_coin_rewards(lesson_id, teacher_id, amount)
    values (l.id, l.teacher_id, 15)
    on conflict (lesson_id) do nothing;

    if found then
      update public.profiles
      set coins = coins + 15, xp = xp + 25
      where user_id = l.teacher_id;
    end if;
  else
    update public.profiles
    set xp = xp + 5
    where user_id = l.teacher_id;
  end if;
end;
$$;

create or replace function public.umlivo_invite_teacher_after_task_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_average numeric;
begin
  select count(*)::integer, avg(rating)
  into v_count, v_average
  from public.request_reviews
  where recipient_id = new.recipient_id;

  if v_count >= 10 and v_average = 5 then
    insert into public.notifications(user_id, type, title, body)
    values (
      new.recipient_id,
      'teacher_invitation',
      'Ты можешь стать учителем Umlivo!',
      'У тебя уже 10 или больше отзывов за выполненные задания в ленте со средней оценкой 5.0. Если тебе есть 18 лет, можешь подать заявку. Её рассмотрит основатель.'
    )
    on conflict (user_id, type)
    where type = 'teacher_invitation'
    do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists umlivo_teacher_invitation_after_task_review
  on public.request_reviews;

create trigger umlivo_teacher_invitation_after_task_review
after insert on public.request_reviews
for each row
execute function public.umlivo_invite_teacher_after_task_review();

insert into public.notifications(user_id, type, title, body)
select
  r.recipient_id,
  'teacher_invitation',
  'Ты можешь стать учителем Umlivo!',
  'У тебя уже 10 или больше отзывов за выполненные задания в ленте со средней оценкой 5.0. Если тебе есть 18 лет, можешь подать заявку. Её рассмотрит основатель.'
from public.request_reviews r
group by r.recipient_id
having count(*) >= 10 and avg(r.rating) = 5
on conflict (user_id, type)
where type = 'teacher_invitation'
do nothing;

notify pgrst, 'reload schema';
commit;
