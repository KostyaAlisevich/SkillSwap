-- SkillSwap 15: near-real-time inactivity closure and 0.5 coin reward
-- Run after the existing session timer and request chat migrations.

ALTER TABLE public.profiles
  ALTER COLUMN coins TYPE numeric(10,2)
  USING coins::numeric(10,2);

ALTER TABLE public.requests
  ADD COLUMN IF NOT EXISTS last_activity_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_activity_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS completion_reason text;

-- Every new chat message refreshes the shared activity timestamp.
CREATE OR REPLACE FUNCTION public.update_help_session_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.requests
  SET last_activity_at = now(),
      last_activity_by = NEW.sender_id
  WHERE id = NEW.request_id
    AND status = 'in_progress';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS request_message_activity
ON public.request_messages;

CREATE TRIGGER request_message_activity
AFTER INSERT ON public.request_messages
FOR EACH ROW
EXECUTE FUNCTION public.update_help_session_activity();

-- Start the 15-minute timer and activity clock as soon as a request is accepted.
CREATE OR REPLACE FUNCTION public.claim_help_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
      session_remaining_seconds = NULL,
      last_activity_at = now(),
      last_activity_by = NULL,
      completed_at = NULL,
      completion_reason = NULL
  WHERE id = p_request_id
    AND owner_id <> auth.uid()
    AND status = 'open';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Запрос уже занят или недоступен';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_help_request(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.claim_help_request(uuid) TO authenticated;

-- Called by both participants' open clients every 5 seconds.
-- The row update is atomic, so the 0.5 reward can only be issued once.
CREATE OR REPLACE FUNCTION public.check_help_session_inactivity(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reward_user_id uuid;
BEGIN
  UPDATE public.requests
  SET status = 'completed',
      completed_at = now(),
      completion_reason = 'inactive',
      session_ends_at = NULL,
      session_paused_at = NULL,
      session_remaining_seconds = 0
  WHERE id = p_request_id
    AND status = 'in_progress'
    AND session_paused_at IS NULL
    AND auth.uid() IN (owner_id, helper_id)
    AND COALESCE(last_activity_at, session_started_at, created_at)
        <= now() - interval '2 minutes'
  RETURNING last_activity_by INTO v_reward_user_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- The participant who sent the last message receives the 0.5 coin.
  IF v_reward_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET coins = coins + 0.5
    WHERE user_id = v_reward_user_id;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.check_help_session_inactivity(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.check_help_session_inactivity(uuid) TO authenticated;

-- Existing active sessions begin their inactivity window from this migration.
UPDATE public.requests
SET last_activity_at = now(),
    last_activity_by = NULL,
    session_started_at = COALESCE(session_started_at, now()),
    session_ends_at = COALESCE(session_ends_at, now() + interval '15 minutes')
WHERE status = 'in_progress'
  AND last_activity_at IS NULL;

-- Fallback for when both participants are offline.
-- pg_cron checks once per minute; active clients check every 5 seconds.
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.close_inactive_help_sessions()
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
      AND COALESCE(last_activity_at, session_started_at, created_at)
          <= now() - interval '2 minutes'
  LOOP
    WITH closed AS (
      UPDATE public.requests
      SET status = 'completed',
          completed_at = now(),
          completion_reason = 'inactive',
          session_ends_at = NULL,
          session_paused_at = NULL,
          session_remaining_seconds = 0
      WHERE id = v_session.id
        AND status = 'in_progress'
        AND session_paused_at IS NULL
      RETURNING last_activity_by
    )
    UPDATE public.profiles p
    SET coins = p.coins + 0.5
    FROM closed
    WHERE p.user_id = closed.last_activity_by
      AND closed.last_activity_by IS NOT NULL;
  END LOOP;
END;
$$;

DO $$
DECLARE
  j record;
BEGIN
  FOR j IN SELECT jobid FROM cron.job WHERE jobname = 'skillswap-inactivity-check'
  LOOP
    PERFORM cron.unschedule(j.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'skillswap-inactivity-check',
    '* * * * *',
    'SELECT public.close_inactive_help_sessions();'
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
