-- SkillSwap 15: only the request creator can finish a session and rate the helper.
-- Run this migration in Supabase SQL Editor.

ALTER TABLE public.requests
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

CREATE OR REPLACE FUNCTION public.complete_help_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_helper_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Необходимо войти в аккаунт';
  END IF;

  UPDATE public.requests
  SET status = 'completed',
      completed_at = COALESCE(completed_at, now()),
      completion_reason = 'owner',
      session_ends_at = NULL,
      session_paused_at = NULL,
      session_remaining_seconds = 0
  WHERE id = p_request_id
    AND owner_id = auth.uid()
    AND status = 'in_progress'
    AND helper_id IS NOT NULL
  RETURNING helper_id INTO v_helper_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Завершить сессию может только создатель задания';
  END IF;

  -- Зарезервированный коин за успешно завершённую помощь получает исполнитель.
  UPDATE public.profiles
  SET coins = coins + 1
  WHERE user_id = v_helper_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rate_help_request(
  p_request_id uuid,
  p_stars integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Необходимо войти в аккаунт';
  END IF;

  IF p_stars IS NULL OR p_stars < 1 OR p_stars > 5 THEN
    RAISE EXCEPTION 'Оценка должна быть от 1 до 5';
  END IF;

  UPDATE public.requests
  SET rating = round(((rating * reviews) + p_stars)::numeric / (reviews + 1), 1),
      reviews = reviews + 1,
      reviewed_at = now()
  WHERE id = p_request_id
    AND owner_id = auth.uid()
    AND status = 'completed'
    AND reviewed_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Оставить отзыв может только создатель завершённого задания';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_help_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rate_help_request(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_help_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rate_help_request(uuid, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
