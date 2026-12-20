-- Founder-only course moderation.
-- The founder UUID is fixed server-side; client-side checks are only presentation.
create or replace function public.umlivo_founder_review_course(p_course_id uuid, p_decision text)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare v_status text;
begin
  if auth.uid() is distinct from '03fb7aab-c8dd-4919-9219-f6710938fcc3'::uuid then
    raise exception 'Только основатель может проверять и публиковать курсы';
  end if;
  if p_decision not in ('approve','reject') then
    raise exception 'Недопустимое решение модерации';
  end if;
  update public.courses
  set status = case when p_decision='approve' then 'published' else 'rejected' end,
      published_at = case when p_decision='approve' then now() else null end,
      updated_at = now()
  where id=p_course_id and status='pending_review'
  returning status into v_status;
  if not found then
    raise exception 'Курс не найден или уже рассмотрен';
  end if;
  return v_status;
end;
$function$;

revoke all on function public.umlivo_founder_review_course(uuid,text) from public;
grant execute on function public.umlivo_founder_review_course(uuid,text) to authenticated;
