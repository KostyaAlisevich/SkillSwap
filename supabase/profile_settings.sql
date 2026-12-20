-- SkillSwap 15: profile and account settings
alter table public.profiles
  add column if not exists bio text not null default '',
  add column if not exists avatar_url text,
  add column if not exists profile_public boolean not null default true;

grant update (display_name, skills_offered, skills_wanted, bio, avatar_url, profile_public)
on public.profiles to authenticated;

drop policy if exists "Profiles readable by signed-in users" on public.profiles;
create policy "Profiles readable by signed-in users" on public.profiles
for select to authenticated
using (profile_public = true or auth.uid() = user_id);
