-- Umlivo rebrand: update the live application title and description.
-- Run this once in Supabase SQL Editor after deploying the rebrand.

UPDATE public.app_settings
SET
  app_name = 'Umlivo',
  description = 'Обменивайся навыками, помогай другим и развивайся вместе.',
  updated_at = now()
WHERE id = true;

NOTIFY pgrst, 'reload schema';
