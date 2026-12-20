-- SkillSwap 15: shared 15-minute timer and synchronized pause/resume.
-- Run once after schema.sql, profile_settings.sql and request_chat.sql.
-- The inactivity migration later replaces claim_help_request with its extended version.

ALTER TABLE public.requests
  ADD COLUMN IF NOT EXISTS session_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS session_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS session_paused_at timestamptz,
  ADD COLUMN IF NOT EXISTS session_remaining_seconds integer;

-- Initialize only sessions that are not currently paused.
UPDATE public.requests
SET session_started_at = COALESCE(session_started_at, now()),
    session_ends_at = now() + interval '15 minutes'
WHERE status = 'in_progress'
  AND session_ends_at IS NULL
  AND session_paused_at IS NULL;

UPDATE public.requests
SET session_remaining_seconds = GREATEST(
  0,
  CEIL(EXTRACT(EPOCH FROM (session_ends_at - now())))::integer
)
WHERE status = 'in_progress'
  AND session_ends_at IS NOT NULL
  AND session_remaining_seconds IS NULL;

CREATE OR REPLACE FUNCTION public.claim_help_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Необходимо войти в аккаунт';
  END IF;

  UPDATE public.requests
  SET helper_id = auth.uid(),
      status = 'in_progress',
      session_started_at = now(),
      session_ends_at = now() + interval '15 minutes',
      session_paused_at = NULL,
      session_remaining_seconds = NULL
  WHERE id = p_request_id
    AND owner_id <> auth.uid()
    AND status = 'open';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Запрос уже занят или недоступен';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.pause_help_session(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.requests
  SET session_remaining_seconds = GREATEST(
        0,
        CEIL(EXTRACT(EPOCH FROM (session_ends_at - now())))::integer
      ),
      session_paused_at = now(),
      session_ends_at = NULL
  WHERE id = p_request_id
    AND status = 'in_progress'
    AND auth.uid() IN (owner_id, helper_id)
    AND session_paused_at IS NULL
    AND session_ends_at IS NOT NULL
    AND session_ends_at > now();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Таймер уже остановлен, завершён или сессия недоступна';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.resume_help_session(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.requests
  SET session_started_at = COALESCE(session_started_at, now()),
      session_ends_at = now() + (GREATEST(0, session_remaining_seconds)::text || ' seconds')::interval,
      session_paused_at = NULL,
      last_activity_at = now(),
      last_activity_by = NULL
  WHERE id = p_request_id
    AND status = 'in_progress'
    AND auth.uid() IN (owner_id, helper_id)
    AND session_paused_at IS NOT NULL
    AND COALESCE(session_remaining_seconds, 0) > 0;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Таймер нельзя продолжить: время закончилось или сессия недоступна';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_help_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pause_help_session(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resume_help_session(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_help_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pause_help_session(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resume_help_session(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
