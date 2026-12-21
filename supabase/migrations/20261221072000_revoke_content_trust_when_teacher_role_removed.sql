create or replace function public.umlivo_remove_trusted_access_on_teacher_delete()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
begin
  delete from public.trusted_course_creators where user_id=old.user_id;
  return old;
end;
$$;
drop trigger if exists umlivo_remove_trusted_access_after_teacher_delete on public.teachers;
create trigger umlivo_remove_trusted_access_after_teacher_delete
after delete on public.teachers
for each row execute function public.umlivo_remove_trusted_access_on_teacher_delete();