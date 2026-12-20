-- Allow approved teachers to set the optional course slug when creating a draft.
-- Migration 001 already grants the other draft columns; this repairs existing installs.
begin;
grant insert (slug) on public.courses to authenticated;
notify pgrst, 'reload schema';
commit;
