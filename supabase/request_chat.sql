-- SkillSwap 15: shared chat for accepted requests
create table if not exists public.request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  sender_id uuid not null references public.profiles(user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists request_messages_request_created_idx
  on public.request_messages(request_id, created_at);

alter table public.request_messages enable row level security;

drop policy if exists "Participants can read request messages" on public.request_messages;
create policy "Participants can read request messages"
on public.request_messages for select to authenticated
using (
  exists (
    select 1 from public.requests r
    where r.id = request_id
      and r.status = 'in_progress'
      and auth.uid() in (r.owner_id, r.helper_id)
  )
);

drop policy if exists "Participants can send request messages" on public.request_messages;
create policy "Participants can send request messages"
on public.request_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.requests r
    where r.id = request_id
      and r.status = 'in_progress'
      and auth.uid() in (r.owner_id, r.helper_id)
  )
);

grant select, insert on public.request_messages to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'request_messages'
  ) then
    alter publication supabase_realtime add table public.request_messages;
  end if;
end $$;
