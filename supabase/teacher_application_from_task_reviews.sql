-- Umlivo: teacher invitations are based on reviews received for completed feed tasks.
-- Run this migration once in Supabase SQL Editor after umlivo_2.sql.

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
    select new.recipient_id,
           'teacher_invitation',
           'Ты можешь стать учителем Umlivo!',
           'У тебя уже 10 или больше отзывов за выполненные задания со средней оценкой 5.0. Если тебе есть 18 лет, можешь подать заявку. Её рассмотрит основатель.'
    where not exists (
      select 1
      from public.notifications n
      where n.user_id = new.recipient_id
        and n.type = 'teacher_invitation'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists umlivo_teacher_invitation_after_task_review on public.request_reviews;
create trigger umlivo_teacher_invitation_after_task_review
after insert on public.request_reviews
for each row
execute function public.umlivo_invite_teacher_after_task_review();

-- Backfill invitations for users who already met the criteria before this migration.
insert into public.notifications(user_id, type, title, body)
select r.recipient_id,
       'teacher_invitation',
       'Ты можешь стать учителем Umlivo!',
       'У тебя уже 10 или больше отзывов за выполненные задания со средней оценкой 5.0. Если тебе есть 18 лет, можешь подать заявку. Её рассмотрит основатель.'
from public.request_reviews r
group by r.recipient_id
having count(*) >= 10 and avg(r.rating) = 5
   and not exists (
     select 1 from public.notifications n
     where n.user_id = r.recipient_id
       and n.type = 'teacher_invitation'
   );
