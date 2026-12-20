-- SkillSwap 15: automatically close sessions when the shared 15-minute timer expires.
-- Run after session_timer.sql and realtime_inactivity.sql.

CREATE OR REPLACE FUNCTION public.check_help_session_expiry(p_request_id uuid)
RETURNS boolean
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
      completed_at = now(),
      completion_reason = 'timer_expired',
      session_ends_at = NULL,
      session_paused_at = NULL,
      session_remaining_seconds = 0
  WHERE id = p_request_id
    AND status = 'in_progress'
    AND session_paused_at IS NULL
    AND session_ends_at IS NOT NULL
    AND session_ends_at <= now()
    AND auth.uid() IN (owner_id, helper_id)
  RETURNING helper_id INTO v_helper_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- The reserved coin is released to the helper when the 15-minute session expires.
  UPDATE public.profiles
  SET coins = coins + 1
  WHERE user_id = v_helper_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.check_help_session_expiry(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_help_session_expiry(uuid) TO authenticated;

-- Offline fallback: close expired sessions even when neither participant has the app open.
CREATE OR REPLACE FUNCTION public.close_expired_help_sessions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session record;
BEGIN
  FOR v_session IN
    SELECT id
    FROM public.requests
    WHERE status = 'in_progress'
      AND session_paused_at IS NULL
      AND session_ends_at IS NOT NULL
      AND session_ends_at <= now()
  LOOP
    WITH closed AS (
      UPDATE public.requests
      SET status = 'completed',
          completed_at = now(),
          completion_reason = 'timer_expired',
          session_ends_at = NULL,
          session_paused_at = NULL,
          session_remaining_seconds = 0
      WHERE id = v_session.id
        AND status = 'in_progress'
        AND session_paused_at IS NULL
        AND session_ends_at <= now()
      RETURNING helper_id
    )
    UPDATE public.profiles p
    SET coins = p.coins + 1
    FROM closed
    WHERE p.user_id = closed.helper_id;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.close_expired_help_sessions() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  j record;
BEGIN
  FOR j IN
    SELECT jobid FROM cron.job WHERE jobname = 'skillswap-expiry-check'
  LOOP
    PERFORM cron.unschedule(j.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'skillswap-expiry-check',
    '* * * * *',
    'SELECT public.close_expired_help_sessions();'
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
