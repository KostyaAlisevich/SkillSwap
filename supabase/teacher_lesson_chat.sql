-- Private messaging for confirmed Umlivo teacher lessons.
create table if not exists public.teacher_lesson_messages (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.teacher_lessons(id) on delete cascade,
  sender_id uuid not null references public.profiles(user_id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists teacher_lesson_messages_lesson_created_idx
  on public.teacher_lesson_messages(lesson_id, created_at);

alter table public.teacher_lesson_messages enable row level security;

drop policy if exists teacher_lesson_messages_read on public.teacher_lesson_messages;
create policy teacher_lesson_messages_read
  on public.teacher_lesson_messages for select to authenticated
  using (
    exists (
      select 1 from public.teacher_lessons l
      where l.id = lesson_id
        and auth.uid() in (l.teacher_id, l.learner_id)
        and l.status in ('confirmed', 'completed')
    )
  );

drop policy if exists teacher_lesson_messages_send on public.teacher_lesson_messages;
create policy teacher_lesson_messages_send
  on public.teacher_lesson_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.teacher_lessons l
      where l.id = lesson_id
        and auth.uid() in (l.teacher_id, l.learner_id)
        and l.status in ('confirmed', 'completed')
    )
  );

grant select, insert on public.teacher_lesson_messages to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'teacher_lesson_messages'
  ) then
    alter publication supabase_realtime add table public.teacher_lesson_messages;
  end if;
end $$;
