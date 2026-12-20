-- Umlivo: secure administrator tools
-- Run once in Supabase SQL Editor after the existing Umlivo migrations.

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

-- Founder can control whether the founder badge is shown on their profile.
alter table public.profiles
  add column if not exists founder_badge_visible boolean not null default true;

-- Promote the requested account now if it already exists.
update public.profiles p
set is_admin = true
from auth.users u
where u.id = p.user_id
  and lower(u.email) = lower('alisevickonstantin@gmail.com');

-- Automatically promote this email if the account is registered later.
create or replace function public.handle_new_skill_swap_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name, coins, is_admin)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), 'Участник Umlivo'),
    2,
    lower(coalesce(new.email, '')) = lower('alisevickonstantin@gmail.com')
  )
  on conflict (user_id) do update
    set is_admin = public.profiles.is_admin or excluded.is_admin;
  return new;
end;
$$;

create or replace function public.is_skill_swap_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid() and is_admin = true
  );
$$;

revoke all on function public.is_skill_swap_admin() from public, anon;
grant execute on function public.is_skill_swap_admin() to authenticated;

-- Admin-only user directory. Email is read from auth.users, not editable by this RPC.
drop function if exists public.admin_list_users();

create function public.admin_list_users()
returns table (
  user_id uuid,
  email text,
  display_name text,
  coins numeric,
  created_at timestamptz,
  bio text,
  skills_offered text[],
  skills_wanted text[],
  avatar_url text,
  profile_public boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;

  return query
  select
    p.user_id::uuid,
    coalesce(u.email::text, ''),
    coalesce(p.display_name::text, 'Участник Umlivo'),
    coalesce(p.coins::numeric, 0::numeric),
    u.created_at::timestamptz,
    coalesce(p.bio::text, ''),
    coalesce(p.skills_offered::text[], array[]::text[]),
    coalesce(p.skills_wanted::text[], array[]::text[]),
    coalesce(p.avatar_url::text, ''),
    coalesce(p.profile_public::boolean, true)
  from public.profiles p
  left join auth.users u on u.id = p.user_id
  order by u.created_at desc nulls last;
end;
$$;

create table if not exists public.admin_coin_transactions (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  target_user_id uuid not null references auth.users(id),
  amount integer not null check (amount <> 0),
  reason text not null,
  created_at timestamptz not null default now()
);
alter table public.admin_coin_transactions enable row level security;

create or replace function public.admin_adjust_coins(
  p_user_id uuid,
  p_amount integer,
  p_reason text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;
  if p_user_id is null or p_amount is null or p_amount = 0 then
    raise exception 'Укажи ненулевое целое количество коинов';
  end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'Укажи причину изменения баланса';
  end if;

  update public.profiles
  set coins = coins + p_amount
  where user_id = p_user_id and coins + p_amount >= 0
  returning coins into v_balance;

  if not found then
    raise exception 'Пользователь не найден или баланс не может быть отрицательным';
  end if;

  insert into public.admin_coin_transactions(actor_id, target_user_id, amount, reason)
  values (auth.uid(), p_user_id, p_amount, left(trim(p_reason), 160));

  return v_balance;
end;
$$;

create table if not exists public.app_settings (
  id boolean primary key default true check (id = true),
  app_name text not null default 'Umlivo',
  description text not null default 'Обменивайся навыками, помогай другим и развивайся вместе.',
  registration_enabled boolean not null default true,
  maintenance_mode boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_settings(id) values (true) on conflict (id) do nothing;
alter table public.app_settings enable row level security;

create or replace function public.admin_get_settings()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_settings public.app_settings;
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;
  select * into v_settings from public.app_settings where id = true;
  return to_jsonb(v_settings);
end;
$$;

create or replace function public.admin_update_settings(
  p_app_name text,
  p_description text,
  p_registration_enabled boolean,
  p_maintenance_mode boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;
  insert into public.app_settings(id, app_name, description, registration_enabled, maintenance_mode, updated_at)
  values (true, left(trim(coalesce(p_app_name, 'Umlivo')), 60),
          left(trim(coalesce(p_description, '')), 240),
          coalesce(p_registration_enabled, true), coalesce(p_maintenance_mode, false), now())
  on conflict (id) do update set
    app_name = excluded.app_name,
    description = excluded.description,
    registration_enabled = excluded.registration_enabled,
    maintenance_mode = excluded.maintenance_mode,
    updated_at = now();
end;
$$;

revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_adjust_coins(uuid, integer, text) from public, anon;
revoke all on function public.admin_get_settings() from public, anon;
revoke all on function public.admin_update_settings(text, text, boolean, boolean) from public, anon;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_adjust_coins(uuid, integer, text) to authenticated;
grant execute on function public.admin_get_settings() to authenticated;
grant execute on function public.admin_update_settings(text, text, boolean, boolean) to authenticated;

-- Keep admin-only tables inaccessible through direct client queries.
revoke all on public.admin_coin_transactions from anon, authenticated;
revoke all on public.app_settings from anon, authenticated;


-- Public read-only settings used by the signup screen.
create or replace function public.get_public_app_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'app_name', app_name,
    'description', description,
    'registration_enabled', registration_enabled,
    'maintenance_mode', maintenance_mode
  )
  from public.app_settings
  where id = true;
$$;
revoke all on function public.get_public_app_settings() from public;
grant execute on function public.get_public_app_settings() to anon, authenticated;


-- Edit a member profile without exposing table-wide UPDATE permissions.
create or replace function public.admin_update_user_profile(
  p_user_id uuid,
  p_display_name text,
  p_bio text,
  p_skills_offered text[],
  p_skills_wanted text[],
  p_avatar_url text,
  p_profile_public boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_skill_swap_admin() then
    raise exception 'Недостаточно прав администратора';
  end if;
  if p_user_id is null then
    raise exception 'Пользователь не выбран';
  end if;
  if nullif(trim(coalesce(p_display_name, '')), '') is null then
    raise exception 'Имя не может быть пустым';
  end if;
  if char_length(trim(p_display_name)) > 30 or char_length(coalesce(p_bio, '')) > 300 then
    raise exception 'Слишком длинное имя или описание профиля';
  end if;
  if nullif(trim(coalesce(p_avatar_url, '')), '') is not null
     and trim(p_avatar_url) !~* '^https://'
  then
    raise exception 'Ссылка на аватар должна начинаться с https://';
  end if;

  update public.profiles
  set display_name = trim(p_display_name),
      bio = coalesce(p_bio, ''),
      skills_offered = coalesce(p_skills_offered, '{}'),
      skills_wanted = coalesce(p_skills_wanted, '{}'),
      avatar_url = nullif(trim(coalesce(p_avatar_url, '')), ''),
      profile_public = coalesce(p_profile_public, true)
  where user_id = p_user_id;

  if not found then
    raise exception 'Пользователь не найден';
  end if;
end;
$$;
revoke all on function public.admin_update_user_profile(uuid, text, text, text[], text[], text, boolean) from public, anon;
grant execute on function public.admin_update_user_profile(uuid, text, text, text[], text[], text, boolean) to authenticated;
