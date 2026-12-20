-- Shared SkillSwap session timer: run once in Supabase SQL Editor.
alter table public.requests
  add column if not exists session_started_at timestamptz,
  add column if not exists session_ends_at timestamptz;

-- Give already accepted tasks a shared 15-minute timer starting now.
update public.requests
set session_started_at = now(),
    session_ends_at = now() + interval '15 minutes'
where status = 'in_progress'
  and session_ends_at is null;

create or replace function public.claim_help_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Необходимо войти в аккаунт';
  end if;

  update public.requests
  set helper_id = auth.uid(),
      status = 'in_progress',
      session_started_at = now(),
      session_ends_at = now() + interval '15 minutes'
  where id = p_request_id
    and owner_id <> auth.uid()
    and status = 'open';

  if not found then
    raise exception 'Запрос уже занят или недоступен';
  end if;
end;
$$;

revoke all on function public.claim_help_request(uuid) from public, anon;
grant execute on function public.claim_help_request(uuid) to authenticated;

-- Shared pause/resume controls for the SkillSwap session timer.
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

-- Refresh Supabase/PostgREST function cache after timer migration.
NOTIFY pgrst, 'reload schema';
