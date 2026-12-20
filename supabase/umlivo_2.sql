-- Umlivo 2.0 foundation
-- Safe additive migration: preserves existing profiles, coins, requests and messages.
-- Run once in Supabase SQL Editor after the existing Umlivo migrations.

begin;


-- Private per-user upload paths in a public image bucket (only images, max 5 MB).
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('umlivo-media','umlivo-media',true,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict(id) do update set public=true,file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Umlivo images are publicly readable" on storage.objects;
create policy "Umlivo images are publicly readable" on storage.objects
for select using (bucket_id='umlivo-media');

drop policy if exists "Users upload own Umlivo images" on storage.objects;
create policy "Users upload own Umlivo images" on storage.objects
for insert to authenticated with check (
  bucket_id='umlivo-media' and (storage.foldername(name))[1]=auth.uid()::text
);

drop policy if exists "Users update own Umlivo images" on storage.objects;
create policy "Users update own Umlivo images" on storage.objects
for update to authenticated using (
  bucket_id='umlivo-media' and (storage.foldername(name))[1]=auth.uid()::text
) with check (
  bucket_id='umlivo-media' and (storage.foldername(name))[1]=auth.uid()::text
);

drop policy if exists "Users delete own Umlivo images" on storage.objects;
create policy "Users delete own Umlivo images" on storage.objects
for delete to authenticated using (
  bucket_id='umlivo-media' and (storage.foldername(name))[1]=auth.uid()::text
);


alter table public.profiles
  add column if not exists cover_url text,
  add column if not exists xp integer not null default 0 check (xp >= 0),
  add column if not exists level integer not null default 1 check (level >= 1),
  add column if not exists achievements jsonb not null default '[]'::jsonb;

create table if not exists public.request_reviews (
  request_id uuid primary key references public.requests(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(user_id) on delete cascade,
  recipient_id uuid not null references public.profiles(user_id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 600),
  created_at timestamptz not null default now(),
  check (reviewer_id <> recipient_id)
);

create table if not exists public.teacher_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  first_name text not null check (char_length(trim(first_name)) between 1 and 60),
  last_name text not null check (char_length(trim(last_name)) between 1 and 60),
  age integer not null check (age >= 18 and age <= 100),
  specialty text not null check (char_length(trim(specialty)) between 2 and 100),
  about text not null check (char_length(trim(about)) between 20 and 1200),
  strengths text not null check (char_length(trim(strengths)) between 2 and 600),
  improvements text not null check (char_length(trim(improvements)) between 2 and 600),
  contact_email text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decision_reason text not null default '',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists teacher_applications_status_created_idx
  on public.teacher_applications(status, created_at desc);

create table if not exists public.teachers (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  application_id uuid not null unique references public.teacher_applications(id),
  specialty text not null,
  about text not null,
  approved_at timestamptz not null default now(),
  is_listed boolean not null default true
);

create table if not exists public.teacher_lessons (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(user_id) on delete cascade,
  learner_id uuid not null references public.profiles(user_id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  details text not null default '' check (char_length(details) <= 1000),
  starts_at timestamptz not null,
  duration_minutes integer not null default 30 check (duration_minutes between 15 and 180),
  status text not null default 'requested' check (status in ('requested','confirmed','completed','cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (teacher_id <> learner_id)
);
create index if not exists teacher_lessons_teacher_start_idx on public.teacher_lessons(teacher_id, starts_at);
create index if not exists teacher_lessons_learner_start_idx on public.teacher_lessons(learner_id, starts_at);

create table if not exists public.teacher_lesson_reviews (
  lesson_id uuid primary key references public.teacher_lessons(id) on delete cascade,
  teacher_id uuid not null references public.teachers(user_id) on delete cascade,
  learner_id uuid not null references public.profiles(user_id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 600),
  created_at timestamptz not null default now()
);
create index if not exists teacher_reviews_teacher_idx on public.teacher_lesson_reviews(teacher_id, created_at desc);

create table if not exists public.teacher_coin_rewards (
  lesson_id uuid primary key references public.teacher_lessons(id) on delete cascade,
  teacher_id uuid not null references public.profiles(user_id) on delete cascade,
  amount numeric(10,2) not null default 15 check (amount = 15),
  created_at timestamptz not null default now()
);

create table if not exists public.user_follows (
  follower_id uuid not null references public.profiles(user_id) on delete cascade,
  followed_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  actor_id uuid references public.profiles(user_id) on delete set null,
  type text not null,
  title text not null,
  body text not null default '',
  entity_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);

create table if not exists public.academy_resources (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(user_id) on delete set null,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  category text not null default 'Общее',
  resource_url text not null check (resource_url ~ '^https?://'),
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(user_id) on delete cascade,
  reported_user_id uuid references public.profiles(user_id) on delete cascade,
  request_id uuid references public.requests(id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','rejected')),
  created_at timestamptz not null default now(),
  check (reported_user_id is not null or request_id is not null)
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.teacher_lessons
  add column if not exists guardian_acknowledged boolean not null default false,
  add column if not exists reminder_24h_sent boolean not null default false,
  add column if not exists reminder_1h_sent boolean not null default false;

alter table public.request_messages
  add column if not exists read_at timestamptz,
  add column if not exists edited_at timestamptz,
  add column if not exists reply_to uuid references public.request_messages(id) on delete set null,
  add column if not exists attachment_url text;

-- All new tables use row-level security. Sensitive teacher application contact
-- details are visible only to the applicant and the verified founder.
do $$
declare t text;
begin
  foreach t in array array[
    'request_reviews','teacher_applications','teachers','teacher_lessons',
    'teacher_lesson_reviews','teacher_coin_rewards','user_follows',
    'notifications','academy_resources','user_reports','user_blocks'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Founder authorization is checked against auth.users, never against a client-supplied email.
create or replace function public.umlivo_is_founder()
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists(select 1 from auth.users u
    where u.id=auth.uid() and lower(coalesce(u.email,''))='alisevickonstantin@gmail.com');
$fn$;

drop policy if exists "request_reviews_read" on public.request_reviews;
create policy "request_reviews_read" on public.request_reviews for select to authenticated using (true);
drop policy if exists "teacher_applications_read" on public.teacher_applications;
create policy "teacher_applications_read" on public.teacher_applications for select to authenticated
using (user_id = auth.uid() or public.umlivo_is_founder());
drop policy if exists "teachers_read" on public.teachers;
create policy "teachers_read" on public.teachers for select to authenticated using (is_listed or user_id=auth.uid());
drop policy if exists "teacher_lessons_read" on public.teacher_lessons;
create policy "teacher_lessons_read" on public.teacher_lessons for select to authenticated using (auth.uid() in (teacher_id, learner_id));
drop policy if exists "teacher_lesson_reviews_read" on public.teacher_lesson_reviews;
create policy "teacher_lesson_reviews_read" on public.teacher_lesson_reviews for select to authenticated using (true);
drop policy if exists "teacher_coin_rewards_read" on public.teacher_coin_rewards;
create policy "teacher_coin_rewards_read" on public.teacher_coin_rewards for select to authenticated using (teacher_id=auth.uid());
drop policy if exists "follows_read" on public.user_follows;
create policy "follows_read" on public.user_follows for select to authenticated using (follower_id=auth.uid() or followed_id=auth.uid());
drop policy if exists "notifications_read" on public.notifications;
create policy "notifications_read" on public.notifications for select to authenticated using (user_id=auth.uid());
drop policy if exists "academy_read" on public.academy_resources;
create policy "academy_read" on public.academy_resources for select to authenticated using (is_published or public.umlivo_is_founder());
drop policy if exists "academy_founder_insert" on public.academy_resources;
create policy "academy_founder_insert" on public.academy_resources for insert to authenticated
with check (public.umlivo_is_founder() and author_id=auth.uid());
drop policy if exists "academy_founder_update" on public.academy_resources;
create policy "academy_founder_update" on public.academy_resources for update to authenticated
using (public.umlivo_is_founder()) with check (public.umlivo_is_founder());
drop policy if exists "academy_founder_delete" on public.academy_resources;
create policy "academy_founder_delete" on public.academy_resources for delete to authenticated
using (public.umlivo_is_founder());
drop policy if exists "reports_read" on public.user_reports;
create policy "reports_read" on public.user_reports for select to authenticated using (reporter_id=auth.uid());
drop policy if exists "blocks_read" on public.user_blocks;
create policy "blocks_read" on public.user_blocks for select to authenticated using (blocker_id=auth.uid());

grant select on public.request_reviews, public.teacher_applications, public.teachers,
  public.teacher_lessons, public.teacher_lesson_reviews, public.teacher_coin_rewards,
  public.user_follows, public.notifications, public.academy_resources,
  public.user_reports, public.user_blocks to authenticated;
grant update (cover_url) on public.profiles to authenticated;
grant insert, update, delete on public.academy_resources to authenticated;
create unique index if not exists notifications_single_teacher_invitation
  on public.notifications(user_id, type) where type='teacher_invitation';

create or replace function public.umlivo_apply_teacher(
  p_first_name text, p_last_name text, p_age integer, p_specialty text,
  p_about text, p_strengths text, p_improvements text, p_contact_email text
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if coalesce(p_age,0)<18 then raise exception 'Подать заявку могут только пользователи от 18 лет'; end if;
  if exists(select 1 from public.teachers where user_id=auth.uid()) then raise exception 'Статус учителя уже получен'; end if;
  if exists(select 1 from public.teacher_applications where user_id=auth.uid() and status='pending') then raise exception 'Заявка уже находится на рассмотрении'; end if;
  insert into public.teacher_applications(user_id,first_name,last_name,age,specialty,about,strengths,improvements,contact_email)
  values(auth.uid(),trim(p_first_name),trim(p_last_name),p_age,trim(p_specialty),trim(p_about),trim(p_strengths),trim(p_improvements),trim(p_contact_email))
  returning id into v_id;
  insert into public.notifications(user_id,type,title,body,entity_id)
  select u.id,'teacher_application','Новая заявка учителя','Поступила новая заявка Umlivo Teacher.',v_id
  from auth.users u where lower(u.email)='alisevickonstantin@gmail.com'
  on conflict do nothing;
  return v_id;
end; $$;

create or replace function public.umlivo_founder_decide_teacher(
  p_application_id uuid, p_approve boolean, p_reason text default ''
) returns void language plpgsql security definer set search_path = ''
as $$
declare a public.teacher_applications%rowtype;
begin
  if not public.umlivo_is_founder() then raise exception 'Рассматривать заявки может только основатель Umlivo'; end if;
  select * into a from public.teacher_applications where id=p_application_id for update;
  if not found or a.status<>'pending' then raise exception 'Заявка не найдена или уже рассмотрена'; end if;
  update public.teacher_applications set status=case when p_approve then 'approved' else 'rejected' end,
    decision_reason=left(coalesce(p_reason,''),500),reviewed_by=auth.uid(),reviewed_at=now()
  where id=p_application_id;
  if p_approve then
    insert into public.teachers(user_id,application_id,specialty,about)
    values(a.user_id,a.id,a.specialty,a.about)
    on conflict(user_id) do update set application_id=excluded.application_id,specialty=excluded.specialty,about=excluded.about,is_listed=true;
  end if;
  insert into public.notifications(user_id,type,title,body,entity_id)
  values(a.user_id,'teacher_decision',
    case when p_approve then 'Заявка одобрена' else 'Заявка отклонена' end,
    case when p_approve then 'Тебе присвоен статус «Учитель Umlivo».' else 'Причина: '||left(coalesce(p_reason,'не указана'),500) end,
    a.id);
end; $$;

create or replace function public.umlivo_teacher_directory()
returns table(user_id uuid,display_name text,avatar_url text,cover_url text,specialty text,about text,
  rating numeric,review_count bigint,level integer)
language sql stable security definer set search_path = ''
as $$
  select t.user_id,p.display_name,p.avatar_url,p.cover_url,t.specialty,t.about,
    coalesce(avg(r.rating),0)::numeric(3,2),count(r.lesson_id),coalesce(p.level,1)
  from public.teachers t join public.profiles p on p.user_id=t.user_id
  left join public.teacher_lesson_reviews r on r.teacher_id=t.user_id
  where t.is_listed=true and coalesce(p.profile_public,true)=true
  group by t.user_id,p.display_name,p.avatar_url,p.cover_url,t.specialty,t.about,p.level
  order by count(r.lesson_id) desc, avg(r.rating) desc nulls last, p.display_name;
$$;

drop function if exists public.umlivo_schedule_teacher_lesson(uuid,text,text,timestamptz,integer);
create or replace function public.umlivo_schedule_teacher_lesson(
  p_teacher_id uuid,p_title text,p_details text,p_starts_at timestamptz,p_duration integer default 30,p_guardian_ack boolean default false
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_duration integer;
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if not coalesce(p_guardian_ack,false) then raise exception 'Подтверди правила безопасного обучения'; end if;
  if p_teacher_id=auth.uid() then raise exception 'Нельзя записаться на собственное занятие'; end if;
  if not exists(select 1 from public.teachers where user_id=p_teacher_id and is_listed) then raise exception 'Учитель не найден'; end if;
  if p_starts_at < now() or p_starts_at > now()+interval '90 days' then raise exception 'Выбери дату в ближайшие 90 дней'; end if;
  v_duration:=greatest(15,least(coalesce(p_duration,30),180));
  if exists(select 1 from public.teacher_lessons l
    where l.status in ('requested','confirmed')
      and (l.teacher_id in (p_teacher_id,auth.uid()) or l.learner_id in (p_teacher_id,auth.uid()))
      and l.starts_at < p_starts_at + make_interval(mins=>v_duration)
      and l.starts_at + make_interval(mins=>l.duration_minutes) > p_starts_at) then
    raise exception 'На это время уже есть другое занятие. Выбери другой слот.';
  end if;
  insert into public.teacher_lessons(teacher_id,learner_id,title,details,starts_at,duration_minutes,guardian_acknowledged)
  values(p_teacher_id,auth.uid(),trim(p_title),left(coalesce(p_details,''),1000),p_starts_at,v_duration,true)
  returning id into v_id;
  insert into public.notifications(user_id,actor_id,type,title,body,entity_id)
  values(p_teacher_id,auth.uid(),'lesson_request','Новая заявка на занятие',trim(p_title),v_id);
  return v_id;
end; $$;

create or replace function public.umlivo_update_teacher_lesson(p_lesson_id uuid,p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare l public.teacher_lessons%rowtype;
begin
  if p_status not in ('confirmed','completed','cancelled') then raise exception 'Недопустимый статус занятия'; end if;
  select * into l from public.teacher_lessons where id=p_lesson_id for update;
  if not found or auth.uid() not in (l.teacher_id,l.learner_id) then raise exception 'Занятие недоступно'; end if;
  if p_status='confirmed' and (auth.uid()<>l.teacher_id or l.status<>'requested') then raise exception 'Подтвердить новое занятие может только учитель'; end if;
  if p_status='completed' and (auth.uid()<>l.teacher_id or l.status<>'confirmed') then raise exception 'Завершить занятие может только учитель после подтверждения'; end if;
  if p_status='cancelled' and l.status not in ('requested','confirmed') then raise exception 'Завершённое занятие нельзя отменить'; end if;
  update public.teacher_lessons set status=p_status,completed_at=case when p_status='completed' then now() else completed_at end where id=p_lesson_id;
  insert into public.notifications(user_id,actor_id,type,title,body,entity_id)
  values(case when auth.uid()=l.teacher_id then l.learner_id else l.teacher_id end,auth.uid(),'lesson_update',
    'Изменение занятия','Статус занятия: '||p_status,p_lesson_id);
end; $$;

create or replace function public.umlivo_review_teacher_lesson(p_lesson_id uuid,p_rating integer,p_comment text default '')
returns void language plpgsql security definer set search_path = ''
as $$
declare l public.teacher_lessons%rowtype; v_count bigint; v_avg numeric;
begin
  if p_rating not between 1 and 5 then raise exception 'Оценка должна быть от 1 до 5'; end if;
  select * into l from public.teacher_lessons where id=p_lesson_id;
  if not found or l.learner_id<>auth.uid() or l.status<>'completed' then raise exception 'Оценить можно только завершённое занятие'; end if;
  insert into public.teacher_lesson_reviews(lesson_id,teacher_id,learner_id,rating,comment)
  values(l.id,l.teacher_id,l.learner_id,p_rating,left(coalesce(p_comment,''),600));
  if p_rating between 4 and 5 then
    insert into public.teacher_coin_rewards(lesson_id,teacher_id,amount) values(l.id,l.teacher_id,15)
    on conflict(lesson_id) do nothing;
    if found then update public.profiles set coins=coins+15,xp=xp+25 where user_id=l.teacher_id; end if;
  else
    update public.profiles set xp=xp+5 where user_id=l.teacher_id;
  end if;
  select count(*),avg(rating) into v_count,v_avg from public.teacher_lesson_reviews where teacher_id=l.teacher_id;
  if v_count>=10 and v_avg=5 then
    insert into public.notifications(user_id,type,title,body,entity_id)
    values(l.teacher_id,'teacher_invitation','Приглашение в Учителя Umlivo',
      'У тебя 10 или более отзывов со средней оценкой 5.0. Подай заявку на статус учителя.',null)
    on conflict (user_id,type) where type='teacher_invitation' do nothing;
  end if;
end; $$;

create or replace function public.umlivo_follow_user(p_target uuid,p_follow boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_target=auth.uid() then raise exception 'Недопустимое действие'; end if;
  if p_follow then insert into public.user_follows(follower_id,followed_id) values(auth.uid(),p_target) on conflict do nothing;
  else delete from public.user_follows where follower_id=auth.uid() and followed_id=p_target; end if;
end; $$;

create or replace function public.umlivo_mark_notification_read(p_notification uuid)
returns void language sql security definer set search_path = ''
as $$
  update public.notifications set is_read=true where id=p_notification and user_id=auth.uid();
$$;

create or replace function public.umlivo_create_report(p_reported_user uuid,p_request uuid,p_reason text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if p_reported_user=auth.uid() then raise exception 'Нельзя пожаловаться на себя'; end if;
  insert into public.user_reports(reporter_id,reported_user_id,request_id,reason)
  values(auth.uid(),p_reported_user,p_request,trim(p_reason)) returning id into v_id;
  return v_id;
end; $$;

create or replace function public.umlivo_block_user(p_target uuid,p_block boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_target=auth.uid() then raise exception 'Недопустимое действие'; end if;
  if p_block then insert into public.user_blocks(blocker_id,blocked_id) values(auth.uid(),p_target) on conflict do nothing;
  else delete from public.user_blocks where blocker_id=auth.uid() and blocked_id=p_target; end if;
end; $$;

-- The existing aggregate review function is corrected to record one real review
-- from the request owner and to make rating counts auditable.
create or replace function public.rate_help_request(p_request_id uuid,p_stars integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_helper uuid;
begin
  if p_stars<1 or p_stars>5 then raise exception 'Оценка должна быть от 1 до 5'; end if;
  select helper_id into v_helper from public.requests
    where id=p_request_id and owner_id=auth.uid() and status='completed';
  if not found or v_helper is null then raise exception 'Оценить можно только завершённое задание'; end if;
  insert into public.request_reviews(request_id,reviewer_id,recipient_id,rating)
  values(p_request_id,auth.uid(),v_helper,p_stars);
  update public.requests set rating=p_stars,reviews=1,reviewed_at=now() where id=p_request_id;
  update public.profiles set xp=xp+10 where user_id=v_helper;
end; $$;



create or replace function public.umlivo_notify_request_review()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  insert into public.notifications(user_id,actor_id,type,title,body,entity_id)
  values(NEW.recipient_id,NEW.reviewer_id,'request_review','Новый отзыв',
    'Тебе оставили оценку: '||NEW.rating||' из 5.',NEW.request_id);
  return NEW;
end; $fn$;
drop trigger if exists umlivo_request_review_notification on public.request_reviews;
create trigger umlivo_request_review_notification after insert on public.request_reviews
for each row execute function public.umlivo_notify_request_review();

create or replace function public.umlivo_notify_request_completed()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  if OLD.status is distinct from NEW.status and NEW.status='completed' then
    insert into public.notifications(user_id,type,title,body,entity_id)
    values(NEW.owner_id,'task_completed','Задание завершено',NEW.title,NEW.id);
    if NEW.helper_id is not null then
      insert into public.notifications(user_id,type,title,body,entity_id)
      values(NEW.helper_id,'task_completed','Задание завершено',NEW.title,NEW.id);
    end if;
  end if;
  return NEW;
end; $fn$;
drop trigger if exists umlivo_request_completed_notification on public.requests;
create trigger umlivo_request_completed_notification after update of status on public.requests
for each row execute function public.umlivo_notify_request_completed();


-- Notifications for new messages and learning achievements.
create or replace function public.umlivo_notify_request_message()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare v_target uuid;
begin
  select case when r.owner_id=NEW.sender_id then r.helper_id else r.owner_id end
    into v_target from public.requests r where r.id=NEW.request_id;
  if v_target is not null then
    insert into public.notifications(user_id,actor_id,type,title,body,entity_id)
    values(v_target,NEW.sender_id,'request_message','Новое сообщение',left(NEW.body,140),NEW.request_id);
  end if;
  return NEW;
end; $fn$;
drop trigger if exists umlivo_notify_request_message on public.request_messages;
create trigger umlivo_notify_request_message after insert on public.request_messages
for each row execute function public.umlivo_notify_request_message();

create or replace function public.umlivo_notify_achievements()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare item jsonb;
begin
  for item in select value from jsonb_array_elements(coalesce(NEW.achievements,'[]'::jsonb))
  loop
    if not (coalesce(OLD.achievements,'[]'::jsonb) @> jsonb_build_array(item)) then
      insert into public.notifications(user_id,type,title,body)
      values(NEW.user_id,'achievement','Новое достижение',
        case item #>> '{}' when 'first_steps' then 'Получено достижение «Первые шаги».'
          when 'learning_streak' then 'Получено достижение за 100 XP.'
          when 'knowledge_sharer' then 'Получено достижение за 500 XP.'
          else 'Получено новое достижение.' end);
    end if;
  end loop;
  return NEW;
end; $fn$;
drop trigger if exists umlivo_achievement_notification on public.profiles;
create trigger umlivo_achievement_notification after update of achievements on public.profiles
for each row when (NEW.achievements is distinct from OLD.achievements)
execute function public.umlivo_notify_achievements();

-- Followed users appear in the skills discovery area and can notify followers.
create or replace function public.umlivo_notify_follow()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  insert into public.notifications(user_id,actor_id,type,title,body)
  values(NEW.followed_id,NEW.follower_id,'new_follower','Новый подписчик','Кто-то добавил тебя в избранное.');
  return NEW;
end; $fn$;
drop trigger if exists umlivo_follow_notification on public.user_follows;
create trigger umlivo_follow_notification after insert on public.user_follows
for each row execute function public.umlivo_notify_follow();

-- Calendar reminders are generated by the database even when the user is offline.
alter table public.teacher_lessons
  add column if not exists reminder_24h_sent boolean not null default false,
  add column if not exists reminder_1h_sent boolean not null default false,
  add column if not exists guardian_acknowledged boolean not null default false;

create or replace function public.umlivo_send_lesson_reminders()
returns void language plpgsql security definer set search_path = ''
as $fn$
declare l record;
begin
  for l in
    update public.teacher_lessons
    set reminder_24h_sent=true
    where status in ('requested','confirmed') and reminder_24h_sent=false
      and starts_at>now()
      and starts_at<=now()+interval '24 hours'
    returning id,teacher_id,learner_id,title,starts_at
  loop
    insert into public.notifications(user_id,type,title,body,entity_id)
    values(l.teacher_id,'lesson_reminder','Занятие завтра',l.title||' · '||to_char(l.starts_at,'DD.MM HH24:MI'),l.id),
          (l.learner_id,'lesson_reminder','Занятие завтра',l.title||' · '||to_char(l.starts_at,'DD.MM HH24:MI'),l.id);
  end loop;
  for l in
    update public.teacher_lessons
    set reminder_1h_sent=true
    where status in ('requested','confirmed') and reminder_1h_sent=false
      and starts_at>now()
      and starts_at<=now()+interval '1 hour'
    returning id,teacher_id,learner_id,title,starts_at
  loop
    insert into public.notifications(user_id,type,title,body,entity_id)
    values(l.teacher_id,'lesson_reminder','Занятие через час',l.title||' · '||to_char(l.starts_at,'DD.MM HH24:MI'),l.id),
          (l.learner_id,'lesson_reminder','Занятие через час',l.title||' · '||to_char(l.starts_at,'DD.MM HH24:MI'),l.id);
  end loop;
end; $fn$;

create extension if not exists pg_cron;
do $do$
declare j record;
begin
  for j in select jobid from cron.job where jobname='umlivo-lesson-reminders' loop
    perform cron.unschedule(j.jobid);
  end loop;
  perform cron.schedule('umlivo-lesson-reminders','*/15 * * * *','select public.umlivo_send_lesson_reminders();');
end $do$;


-- XP/level are recalculated safely by one database trigger.
create or replace function public.umlivo_sync_level()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.level := greatest(1,1+floor(greatest(new.xp,0)/100.0)::integer);
  if new.xp>=10 and not (new.achievements @> '["first_steps"]'::jsonb) then
    new.achievements := new.achievements || '["first_steps"]'::jsonb;
  end if;
  if new.xp>=100 and not (new.achievements @> '["learning_streak"]'::jsonb) then
    new.achievements := new.achievements || '["learning_streak"]'::jsonb;
  end if;
  if new.xp>=500 and not (new.achievements @> '["knowledge_sharer"]'::jsonb) then
    new.achievements := new.achievements || '["knowledge_sharer"]'::jsonb;
  end if;
  return new;
end; $$;
drop trigger if exists umlivo_profile_level on public.profiles;
create trigger umlivo_profile_level before insert or update of xp on public.profiles
for each row execute function public.umlivo_sync_level();

-- Publicly visible resources are read-only to members; founder manages content.
create policy "academy_founder_manage" on public.academy_resources for all to authenticated
using (public.umlivo_is_founder()) with check (public.umlivo_is_founder());


alter table public.request_messages
  add column if not exists is_deleted boolean not null default false;
alter table public.request_messages
  drop constraint if exists request_messages_attachment_https;
alter table public.request_messages
  add constraint request_messages_attachment_https
  check (attachment_url is null or attachment_url ~ '^https://');

create or replace function public.umlivo_mark_request_messages_read(p_request_id uuid)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if not exists(select 1 from public.requests r where r.id=p_request_id and auth.uid() in (r.owner_id,r.helper_id)) then
    raise exception 'Чат недоступен';
  end if;
  update public.request_messages set read_at=now()
  where request_id=p_request_id and sender_id<>auth.uid() and read_at is null;
end; $fn$;

create or replace function public.umlivo_edit_request_message(p_message_id uuid,p_body text)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.request_messages m set body=trim(p_body),edited_at=now()
  where m.id=p_message_id and m.sender_id=auth.uid()
    and exists(select 1 from public.requests r where r.id=m.request_id and r.status='in_progress' and auth.uid() in (r.owner_id,r.helper_id))
    and char_length(trim(p_body)) between 1 and 2000;
  if not found then raise exception 'Нельзя изменить это сообщение'; end if;
end; $fn$;

create or replace function public.umlivo_delete_request_message(p_message_id uuid)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.request_messages m set body='Сообщение удалено',is_deleted=true,edited_at=now()
  where m.id=p_message_id and m.sender_id=auth.uid()
    and exists(select 1 from public.requests r where r.id=m.request_id and r.status='in_progress' and auth.uid() in (r.owner_id,r.helper_id));
  if not found then raise exception 'Нельзя удалить это сообщение'; end if;
end; $fn$;

create or replace function public.admin_list_user_reports()
returns table(report_id uuid,reporter_id uuid,reporter_name text,reported_user_id uuid,reported_name text,
  request_id uuid,reason text,status text,created_at timestamptz)
language plpgsql security definer set search_path = ''
as $fn$
begin
  if not public.is_skill_swap_admin() then raise exception 'Недостаточно прав администратора'; end if;
  return query select r.id,r.reporter_id,coalesce(p1.display_name,'Участник'),r.reported_user_id,
    coalesce(p2.display_name,''),r.request_id,r.reason,r.status,r.created_at
  from public.user_reports r
  left join public.profiles p1 on p1.user_id=r.reporter_id
  left join public.profiles p2 on p2.user_id=r.reported_user_id
  order by r.created_at desc;
end; $fn$;

create or replace function public.admin_review_user_report(p_report_id uuid,p_status text)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if not public.is_skill_swap_admin() then raise exception 'Недостаточно прав администратора'; end if;
  if p_status not in ('reviewing','resolved','rejected') then raise exception 'Недопустимый статус жалобы'; end if;
  update public.user_reports set status=p_status where id=p_report_id;
  if not found then raise exception 'Жалоба не найдена'; end if;
end; $fn$;


revoke all on function public.umlivo_is_founder() from public, anon;
revoke all on function public.umlivo_apply_teacher(text,text,integer,text,text,text,text,text) from public, anon;
revoke all on function public.umlivo_founder_decide_teacher(uuid,boolean,text) from public, anon;
revoke all on function public.umlivo_teacher_directory() from public, anon;
revoke all on function public.umlivo_schedule_teacher_lesson(uuid,text,text,timestamptz,integer,boolean) from public, anon;
revoke all on function public.umlivo_update_teacher_lesson(uuid,text) from public, anon;
revoke all on function public.umlivo_review_teacher_lesson(uuid,integer,text) from public, anon;
revoke all on function public.umlivo_follow_user(uuid,boolean) from public, anon;
revoke all on function public.umlivo_mark_notification_read(uuid) from public, anon;
revoke all on function public.umlivo_create_report(uuid,uuid,text) from public, anon;
revoke all on function public.umlivo_block_user(uuid,boolean) from public, anon;
revoke all on function public.rate_help_request(uuid,integer) from public, anon;
revoke all on function public.umlivo_mark_request_messages_read(uuid) from public, anon;
revoke all on function public.umlivo_edit_request_message(uuid,text) from public, anon;
revoke all on function public.umlivo_delete_request_message(uuid) from public, anon;
revoke all on function public.admin_list_user_reports() from public, anon;
revoke all on function public.admin_review_user_report(uuid,text) from public, anon;

grant execute on function public.umlivo_is_founder() to authenticated;
grant execute on function public.umlivo_apply_teacher(text,text,integer,text,text,text,text,text) to authenticated;
grant execute on function public.umlivo_founder_decide_teacher(uuid,boolean,text) to authenticated;
grant execute on function public.umlivo_teacher_directory() to authenticated;
grant execute on function public.umlivo_schedule_teacher_lesson(uuid,text,text,timestamptz,integer,boolean) to authenticated;
grant execute on function public.umlivo_update_teacher_lesson(uuid,text) to authenticated;
grant execute on function public.umlivo_review_teacher_lesson(uuid,integer,text) to authenticated;
grant execute on function public.umlivo_follow_user(uuid,boolean) to authenticated;
grant execute on function public.umlivo_mark_notification_read(uuid) to authenticated;
grant execute on function public.umlivo_create_report(uuid,uuid,text) to authenticated;
grant execute on function public.umlivo_block_user(uuid,boolean) to authenticated;
grant execute on function public.rate_help_request(uuid,integer) to authenticated;
grant execute on function public.umlivo_mark_request_messages_read(uuid) to authenticated;
grant execute on function public.umlivo_edit_request_message(uuid,text) to authenticated;
grant execute on function public.umlivo_delete_request_message(uuid) to authenticated;
grant execute on function public.admin_list_user_reports() to authenticated;
grant execute on function public.admin_review_user_report(uuid,text) to authenticated;

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='teacher_lessons') then
    alter publication supabase_realtime add table public.teacher_lessons;
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
