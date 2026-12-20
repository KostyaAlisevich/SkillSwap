-- Umlivo 3.0 / Migration 001: additive learning foundation
-- Safe to apply after the existing Umlivo migrations (including umlivo_2.sql).
-- Does NOT drop or rewrite legacy data. Payments are intentionally not implemented.
begin;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null check (char_length(trim(title)) between 3 and 140),
  summary text not null default '' check (char_length(summary) <= 300),
  description text not null default '',
  cover_url text,
  category text not null default 'Общее',
  level text not null default 'beginner'
    check (level in ('beginner','intermediate','advanced','all')),
  language text not null default 'ru',
  author_id uuid not null references public.profiles(user_id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft','pending_review','published','rejected','archived')),
  access_type text not null default 'free' check (access_type in ('free','paid')),
  price numeric(10,2) not null default 0 check (price >= 0),
  currency char(3) not null default 'EUR',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_free_price_check check (
    (access_type = 'free' and price = 0) or
    (access_type = 'paid' and price > 0)
  )
);

create index if not exists courses_catalog_idx
  on public.courses(status, category, created_at desc);
create index if not exists courses_author_idx
  on public.courses(author_id, created_at desc);

create table if not exists public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique(course_id, sort_order)
);
create index if not exists course_modules_course_idx
  on public.course_modules(course_id, sort_order);

create table if not exists public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.course_modules(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  lesson_type text not null default 'text'
    check (lesson_type in ('text','video','resource','practice')),
  content text not null default '',
  video_url text,
  duration_minutes integer not null default 0
    check (duration_minutes between 0 and 600),
  sort_order integer not null default 0,
  is_preview boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(module_id, sort_order)
);
create index if not exists course_lessons_module_idx
  on public.course_lessons(module_id, sort_order);

create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  learner_id uuid not null references public.profiles(user_id) on delete cascade,
  status text not null default 'active'
    check (status in ('active','completed','cancelled')),
  access_source text not null default 'free'
    check (access_source in ('free','purchase','admin','invite')),
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(course_id, learner_id)
);
create index if not exists course_enrollments_learner_idx
  on public.course_enrollments(learner_id, enrolled_at desc);
create index if not exists course_enrollments_course_idx
  on public.course_enrollments(course_id, status);

create table if not exists public.course_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.course_lessons(id) on delete cascade,
  learner_id uuid not null references public.profiles(user_id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique(lesson_id, learner_id)
);
create index if not exists course_lesson_progress_learner_idx
  on public.course_lesson_progress(learner_id, completed_at desc);

-- Updated-at trigger helper is deliberately namespaced to avoid colliding with legacy functions.
create or replace function public.umlivo_learning_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  new.updated_at = now();
  return new;
end;
$fn$;

drop trigger if exists courses_set_updated_at on public.courses;
create trigger courses_set_updated_at
before update on public.courses
for each row execute function public.umlivo_learning_set_updated_at();

drop trigger if exists course_lessons_set_updated_at on public.course_lessons;
create trigger course_lessons_set_updated_at
before update on public.course_lessons
for each row execute function public.umlivo_learning_set_updated_at();

alter table public.courses enable row level security;
alter table public.course_modules enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.course_lesson_progress enable row level security;

-- Course metadata is public only after moderation. Authors can always see their own courses.
drop policy if exists umlivo_courses_read on public.courses;
create policy umlivo_courses_read on public.courses
for select to authenticated
using (status = 'published' or author_id = (select auth.uid()));

-- A teacher may create their own draft. Status and author_id cannot be edited by the client.
drop policy if exists umlivo_courses_insert_teacher on public.courses;
create policy umlivo_courses_insert_teacher on public.courses
for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.teachers t where t.user_id = (select auth.uid())
  )
  and status = 'draft'
);

drop policy if exists umlivo_courses_update_teacher on public.courses;
create policy umlivo_courses_update_teacher on public.courses
for update to authenticated
using (
  author_id = (select auth.uid())
  and exists (select 1 from public.teachers t where t.user_id = (select auth.uid()))
  and status in ('draft','rejected')
)
with check (
  author_id = (select auth.uid())
  and exists (select 1 from public.teachers t where t.user_id = (select auth.uid()))
  and status in ('draft','rejected')
);

-- Module metadata can be read for published courses; only the approved course author can edit.
drop policy if exists umlivo_course_modules_read on public.course_modules;
create policy umlivo_course_modules_read on public.course_modules
for select to authenticated
using (
  exists (
    select 1 from public.courses c
    where c.id = course_id
      and (c.status = 'published' or c.author_id = (select auth.uid()))
  )
);
drop policy if exists umlivo_course_modules_insert_teacher on public.course_modules;
create policy umlivo_course_modules_insert_teacher on public.course_modules
for insert to authenticated
with check (
  exists (
    select 1 from public.courses c
    join public.teachers t on t.user_id = c.author_id
    where c.id = course_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
);
drop policy if exists umlivo_course_modules_update_teacher on public.course_modules;
create policy umlivo_course_modules_update_teacher on public.course_modules
for update to authenticated
using (
  exists (
    select 1 from public.courses c
    join public.teachers t on t.user_id = c.author_id
    where c.id = course_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
)
with check (
  exists (
    select 1 from public.courses c
    join public.teachers t on t.user_id = c.author_id
    where c.id = course_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
);
drop policy if exists umlivo_course_modules_delete_teacher on public.course_modules;
create policy umlivo_course_modules_delete_teacher on public.course_modules
for delete to authenticated
using (
  exists (
    select 1 from public.courses c
    join public.teachers t on t.user_id = c.author_id
    where c.id = course_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
);

-- Lesson content is visible to the author, enrolled learners, or everyone only for preview lessons.
drop policy if exists umlivo_course_lessons_read on public.course_lessons;
create policy umlivo_course_lessons_read on public.course_lessons
for select to authenticated
using (
  exists (
    select 1
    from public.course_modules m
    join public.courses c on c.id = m.course_id
    where m.id = module_id
      and (
        c.author_id = (select auth.uid())
        or (c.status = 'published' and is_preview = true)
        or exists (
          select 1 from public.course_enrollments e
          where e.course_id = c.id
            and e.learner_id = (select auth.uid())
            and e.status in ('active','completed')
        )
      )
  )
);
drop policy if exists umlivo_course_lessons_insert_teacher on public.course_lessons;
create policy umlivo_course_lessons_insert_teacher on public.course_lessons
for insert to authenticated
with check (
  exists (
    select 1
    from public.course_modules m
    join public.courses c on c.id = m.course_id
    join public.teachers t on t.user_id = c.author_id
    where m.id = module_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
);
drop policy if exists umlivo_course_lessons_update_teacher on public.course_lessons;
create policy umlivo_course_lessons_update_teacher on public.course_lessons
for update to authenticated
using (
  exists (
    select 1
    from public.course_modules m
    join public.courses c on c.id = m.course_id
    join public.teachers t on t.user_id = c.author_id
    where m.id = module_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
)
with check (
  exists (
    select 1
    from public.course_modules m
    join public.courses c on c.id = m.course_id
    join public.teachers t on t.user_id = c.author_id
    where m.id = module_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
);
drop policy if exists umlivo_course_lessons_delete_teacher on public.course_lessons;
create policy umlivo_course_lessons_delete_teacher on public.course_lessons
for delete to authenticated
using (
  exists (
    select 1
    from public.course_modules m
    join public.courses c on c.id = m.course_id
    join public.teachers t on t.user_id = c.author_id
    where m.id = module_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
);

-- Enrollments and progress are readable only by the learner and the course author.
drop policy if exists umlivo_course_enrollments_read on public.course_enrollments;
create policy umlivo_course_enrollments_read on public.course_enrollments
for select to authenticated
using (
  learner_id = (select auth.uid())
  or exists (
    select 1 from public.courses c
    where c.id = course_id and c.author_id = (select auth.uid()) and c.status in ('draft','rejected')
  )
);

drop policy if exists umlivo_course_lesson_progress_read on public.course_lesson_progress;
create policy umlivo_course_lesson_progress_read on public.course_lesson_progress
for select to authenticated
using (
  learner_id = (select auth.uid())
  or exists (
    select 1
    from public.course_lessons l
    join public.course_modules m on m.id = l.module_id
    join public.courses c on c.id = m.course_id
    where l.id = lesson_id and c.author_id = (select auth.uid())
  )
);

-- Remove broad client-side writes; grant only the minimum needed to author content.
revoke all on public.courses, public.course_modules, public.course_lessons,
  public.course_enrollments, public.course_lesson_progress from anon, authenticated;

grant select on public.courses, public.course_modules, public.course_lessons,
  public.course_enrollments, public.course_lesson_progress to authenticated;

grant insert (slug, title, summary, description, cover_url, category, level, language,
  author_id, access_type, price, currency)
on public.courses to authenticated;
grant update (title, summary, description, cover_url, category, level, language,
  access_type, price, currency)
on public.courses to authenticated;

grant insert (course_id, title, description, sort_order)
on public.course_modules to authenticated;
grant update (title, description, sort_order)
on public.course_modules to authenticated;
grant delete on public.course_modules to authenticated;

grant insert (module_id, title, lesson_type, content, video_url,
  duration_minutes, sort_order, is_preview)
on public.course_lessons to authenticated;
grant update (title, lesson_type, content, video_url,
  duration_minutes, sort_order, is_preview)
on public.course_lessons to authenticated;
grant delete on public.course_lessons to authenticated;

-- Teachers submit drafts for moderation; they cannot publish directly.
create or replace function public.umlivo_submit_course_for_review(p_course_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'Необходимо войти в аккаунт';
  end if;
  if not exists (
    select 1 from public.teachers t where t.user_id = auth.uid()
  ) then
    raise exception 'Создавать и отправлять курсы могут только одобренные преподаватели';
  end if;

  update public.courses
  set status = 'pending_review', updated_at = now()
  where id = p_course_id
    and author_id = auth.uid()
    and status in ('draft','rejected');

  if not found then
    raise exception 'Курс не найден или сейчас его нельзя отправить на проверку';
  end if;
end;
$fn$;

-- Enrollment is server-mediated. During this phase only free published courses can be joined.
create or replace function public.umlivo_enroll_free_course(p_course_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_learner uuid := auth.uid();
  v_enrollment_id uuid;
begin
  if v_learner is null then
    raise exception 'Необходимо войти в аккаунт';
  end if;

  if not exists (
    select 1 from public.courses c
    where c.id = p_course_id
      and c.status = 'published'
      and c.access_type = 'free'
  ) then
    raise exception 'Курс недоступен для бесплатной записи';
  end if;

  insert into public.course_enrollments(course_id, learner_id, access_source)
  values (p_course_id, v_learner, 'free')
  on conflict (course_id, learner_id) do nothing
  returning id into v_enrollment_id;

  if v_enrollment_id is null then
    select e.id into v_enrollment_id
    from public.course_enrollments e
    where e.course_id = p_course_id and e.learner_id = v_learner;
  end if;

  return v_enrollment_id;
end;
$fn$;

-- Completion is idempotent: repeating the call never creates duplicate progress.
create or replace function public.umlivo_complete_course_lesson(p_lesson_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_learner uuid := auth.uid();
  v_course_id uuid;
  v_progress_id uuid;
begin
  if v_learner is null then
    raise exception 'Необходимо войти в аккаунт';
  end if;

  select c.id into v_course_id
  from public.course_lessons l
  join public.course_modules m on m.id = l.module_id
  join public.courses c on c.id = m.course_id
  where l.id = p_lesson_id and c.status = 'published';

  if v_course_id is null then
    raise exception 'Урок не найден или курс не опубликован';
  end if;

  if not exists (
    select 1 from public.course_enrollments e
    where e.course_id = v_course_id
      and e.learner_id = v_learner
      and e.status in ('active','completed')
  ) then
    raise exception 'Сначала запишитесь на курс';
  end if;

  insert into public.course_lesson_progress(lesson_id, learner_id)
  values (p_lesson_id, v_learner)
  on conflict (lesson_id, learner_id) do nothing
  returning id into v_progress_id;

  if v_progress_id is null then
    select p.id into v_progress_id
    from public.course_lesson_progress p
    where p.lesson_id = p_lesson_id and p.learner_id = v_learner;
  end if;

  return v_progress_id;
end;
$fn$;

revoke all on function public.umlivo_enroll_free_course(uuid) from public, anon;
revoke all on function public.umlivo_complete_course_lesson(uuid) from public, anon;
grant execute on function public.umlivo_submit_course_for_review(uuid) to authenticated;
grant execute on function public.umlivo_enroll_free_course(uuid) to authenticated;
grant execute on function public.umlivo_complete_course_lesson(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
