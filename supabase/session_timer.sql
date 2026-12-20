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
