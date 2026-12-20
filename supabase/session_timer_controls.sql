-- SkillSwap 15: synchronized timer pause/resume controls.
-- Run this file once in Supabase SQL Editor. It does not reset active timers.

alter table public.requests
  add column if not exists session_paused_at timestamptz,
  add column if not exists session_remaining_seconds integer;

update public.requests
set session_remaining_seconds = greatest(
  0,
  ceil(extract(epoch from (session_ends_at - now())))::integer
)
where status = 'in_progress'
  and session_ends_at is not null
  and session_remaining_seconds is null;

create or replace function public.pause_help_session(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.requests
  set session_remaining_seconds = greatest(
        0,
        ceil(extract(epoch from (session_ends_at - now())))::integer
      ),
      session_paused_at = now(),
      session_ends_at = null
  where id = p_request_id
    and status = 'in_progress'
    and auth.uid() in (owner_id, helper_id)
    and session_paused_at is null
    and session_ends_at is not null
    and session_ends_at > now();

  if not found then
    raise exception 'Таймер уже остановлен или сессия недоступна';
  end if;
end;
$$;

create or replace function public.resume_help_session(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.requests
  set session_started_at = coalesce(session_started_at, now()),
      session_ends_at = now() + (greatest(0, session_remaining_seconds)::text || ' seconds')::interval,
      session_paused_at = null,
      last_activity_at = now(),
      last_activity_by = null
  where id = p_request_id
    and status = 'in_progress'
    and auth.uid() in (owner_id, helper_id)
    and session_paused_at is not null
    and coalesce(session_remaining_seconds, 0) > 0;

  if not found then
    raise exception 'Таймер нельзя продолжить: время закончилось или сессия недоступна';
  end if;
end;
$$;

revoke all on function public.pause_help_session(uuid) from public, anon;
revoke all on function public.resume_help_session(uuid) from public, anon;
grant execute on function public.pause_help_session(uuid) to authenticated;
grant execute on function public.resume_help_session(uuid) to authenticated;

-- Refresh Supabase/PostgREST function cache after migration.
NOTIFY pgrst, 'reload schema';
