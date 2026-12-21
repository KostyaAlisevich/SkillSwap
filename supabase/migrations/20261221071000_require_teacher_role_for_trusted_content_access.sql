create or replace function public.umlivo_can_create_learning_content()
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.is_admin is true)
    or exists (
      select 1 from public.trusted_course_creators t
      join public.teachers teacher on teacher.user_id=t.user_id
      where t.user_id=auth.uid()
    )
  );
$$;
revoke all on function public.umlivo_can_create_learning_content() from public, anon;
grant execute on function public.umlivo_can_create_learning_content() to authenticated;

drop policy if exists trusted_course_creators_admin_insert on public.trusted_course_creators;
create policy trusted_course_creators_admin_insert on public.trusted_course_creators for insert to authenticated
with check (
  exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.is_admin is true)
  and granted_by=auth.uid()
  and exists (select 1 from public.teachers t where t.user_id=trusted_course_creators.user_id)
);