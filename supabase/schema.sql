-- SkillSwap 15: Supabase schema
-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Участник SkillSwap',
  coins integer not null default 2 check (coins >= 0),
  skills_offered text[] not null default '{}',
  skills_wanted text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(user_id) on delete cascade,
  helper_id uuid references public.profiles(user_id) on delete set null,
  title text not null check (char_length(title) between 3 and 90),
  description text not null check (char_length(description) between 3 and 500),
  category text not null,
  status text not null default 'open' check (status in ('open','in_progress','completed')),
  rating numeric(2,1) not null default 5,
  reviews integer not null default 0,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists requests_created_at_idx on public.requests(created_at desc);
create index if not exists requests_status_idx on public.requests(status);

DO $$
BEGIN
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'requests') then
    alter publication supabase_realtime add table public.requests;
  end if;
END $$;

alter table public.profiles enable row level security;
alter table public.requests enable row level security;

drop policy if exists "Profiles readable by signed-in users" on public.profiles;
create policy "Profiles readable by signed-in users" on public.profiles for select to authenticated using (true);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Requests readable by signed-in users" on public.requests;
create policy "Requests readable by signed-in users" on public.requests for select to authenticated using (true);

create or replace function public.handle_new_skill_swap_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name, coins)
  values (new.id, 'Участник SkillSwap', 2)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_skill_swap_user_created on auth.users;
create trigger on_skill_swap_user_created after insert on auth.users
for each row execute procedure public.handle_new_skill_swap_user();

create or replace function public.create_help_request(p_title text, p_description text, p_category text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  update public.profiles set coins = coins - 1 where user_id = auth.uid() and coins >= 1;
  if not found then raise exception 'Недостаточно Time Coins'; end if;
  insert into public.requests(owner_id,title,description,category)
  values (auth.uid(), trim(p_title), trim(p_description), trim(p_category))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.claim_help_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  update public.requests set helper_id = auth.uid(), status = 'in_progress'
  where id = p_request_id and owner_id <> auth.uid() and status = 'open';
  if not found then raise exception 'Запрос уже занят или недоступен'; end if;
end;
$$;

create or replace function public.complete_help_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_helper uuid;
begin
  update public.requests set status = 'completed'
  where id = p_request_id and helper_id = auth.uid() and status = 'in_progress'
  returning helper_id into v_helper;
  if not found then raise exception 'Сессию нельзя завершить'; end if;
  update public.profiles set coins = coins + 1 where user_id = v_helper;
end;
$$;

create or replace function public.rate_help_request(p_request_id uuid, p_stars integer)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_stars < 1 or p_stars > 5 then raise exception 'Оценка должна быть от 1 до 5'; end if;
  update public.requests
  set rating = round(((rating * reviews) + p_stars)::numeric / (reviews + 1), 1), reviews = reviews + 1
  where id = p_request_id and helper_id = auth.uid() and status = 'completed';
  if not found then raise exception 'Не удалось сохранить оценку'; end if;
end;
$$;

revoke all on function public.create_help_request(text,text,text) from public, anon;
revoke all on function public.claim_help_request(uuid) from public, anon;
revoke all on function public.complete_help_request(uuid) from public, anon;
revoke all on function public.rate_help_request(uuid,integer) from public, anon;
grant usage on schema public to authenticated;
grant select on public.profiles, public.requests to authenticated;
grant update (display_name, skills_offered, skills_wanted) on public.profiles to authenticated;
grant execute on function public.create_help_request(text,text,text) to authenticated;
grant execute on function public.claim_help_request(uuid) to authenticated;
grant execute on function public.complete_help_request(uuid) to authenticated;
grant execute on function public.rate_help_request(uuid,integer) to authenticated;
