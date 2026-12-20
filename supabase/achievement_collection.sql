-- Umlivo: achievement collection and automatic awards.
-- Run this migration once in Supabase SQL Editor.

create or replace function public.umlivo_recalculate_achievements(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_created integer := 0;
  v_helped integer := 0;
  v_unique_people integer := 0;
  v_completed integer := 0;
  v_lessons integer := 0;
  v_teacher_reviews integer := 0;
  v_five_star integer := 0;
  v_new jsonb := '[]'::jsonb;
begin
  if p_user_id is null then return; end if;

  select count(*)::integer into v_created
  from public.requests
  where owner_id = p_user_id;

  select count(*)::integer, count(distinct owner_id)::integer
    into v_helped, v_unique_people
  from public.requests
  where helper_id = p_user_id and status = 'completed';

  v_completed := v_helped;

  select count(*)::integer into v_lessons
  from public.teacher_lessons
  where teacher_id = p_user_id and status = 'completed';

  select count(*)::integer into v_teacher_reviews
  from public.teacher_lesson_reviews
  where teacher_id = p_user_id;

  select count(*)::integer into v_five_star
  from public.request_reviews
  where recipient_id = p_user_id and rating = 5;

  if v_created >= 1 then v_new := v_new || '["first_request"]'::jsonb; end if;
  if v_helped >= 1 then v_new := v_new || '["first_helper"]'::jsonb; end if;
  if v_five_star >= 1 then v_new := v_new || '["five_star"]'::jsonb; end if;
  if v_unique_people >= 10 then v_new := v_new || '["help_ten_people"]'::jsonb; end if;
  if v_lessons >= 1 then v_new := v_new || '["first_lesson"]'::jsonb; end if;
  if v_teacher_reviews >= 10 then v_new := v_new || '["teacher_mentor"]'::jsonb; end if;
  if v_completed >= 20 then v_new := v_new || '["twenty_tasks"]'::jsonb; end if;

  update public.profiles p
  set achievements = (
    select coalesce(jsonb_agg(distinct item), '[]'::jsonb)
    from jsonb_array_elements(
      coalesce(p.achievements, '[]'::jsonb) || v_new
    ) as items(item)
  )
  where p.user_id = p_user_id
    and p.achievements is distinct from (
      select coalesce(jsonb_agg(distinct item), '[]'::jsonb)
      from jsonb_array_elements(
        coalesce(p.achievements, '[]'::jsonb) || v_new
      ) as items(item)
    );
end;
$$;

revoke all on function public.umlivo_recalculate_achievements(uuid) from public, anon, authenticated;

create or replace function public.umlivo_achievement_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if TG_TABLE_NAME = 'requests' then
    if TG_OP = 'INSERT' then
      perform public.umlivo_recalculate_achievements(NEW.owner_id);
    else
      perform public.umlivo_recalculate_achievements(NEW.owner_id);
      if NEW.helper_id is not null then
        perform public.umlivo_recalculate_achievements(NEW.helper_id);
      end if;
      if OLD.helper_id is not null and OLD.helper_id is distinct from NEW.helper_id then
        perform public.umlivo_recalculate_achievements(OLD.helper_id);
      end if;
    end if;
  elsif TG_TABLE_NAME = 'request_reviews' then
    perform public.umlivo_recalculate_achievements(NEW.recipient_id);
  elsif TG_TABLE_NAME = 'teacher_lessons' then
    perform public.umlivo_recalculate_achievements(NEW.teacher_id);
  elsif TG_TABLE_NAME = 'teacher_lesson_reviews' then
    perform public.umlivo_recalculate_achievements(NEW.teacher_id);
  end if;
  return NEW;
end;
$$;

drop trigger if exists umlivo_achievement_requests on public.requests;
create trigger umlivo_achievement_requests
after insert or update of status, helper_id on public.requests
for each row execute function public.umlivo_achievement_event();

drop trigger if exists umlivo_achievement_request_reviews on public.request_reviews;
create trigger umlivo_achievement_request_reviews
after insert on public.request_reviews
for each row execute function public.umlivo_achievement_event();

drop trigger if exists umlivo_achievement_teacher_lessons on public.teacher_lessons;
create trigger umlivo_achievement_teacher_lessons
after insert or update of status on public.teacher_lessons
for each row execute function public.umlivo_achievement_event();

drop trigger if exists umlivo_achievement_teacher_reviews on public.teacher_lesson_reviews;
create trigger umlivo_achievement_teacher_reviews
after insert on public.teacher_lesson_reviews
for each row execute function public.umlivo_achievement_event();

-- Backfill achievements for users who already completed qualifying actions.
do $$
declare u record;
begin
  for u in select user_id from public.profiles loop
    perform public.umlivo_recalculate_achievements(u.user_id);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
