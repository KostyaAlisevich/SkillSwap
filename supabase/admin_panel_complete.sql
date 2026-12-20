-- SkillSwap 15: expanded admin panel
-- Run this migration in Supabase SQL Editor after admin_panel.sql and realtime_inactivity.sql.

ALTER TABLE public.profiles
  ALTER COLUMN coins TYPE numeric(10,2) USING coins::numeric(10,2),
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_activity_log FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_write_log(
  p_action text, p_target_type text, p_target_id text, p_details jsonb DEFAULT '{}'::jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  INSERT INTO public.admin_activity_log(actor_id, action, target_type, target_id, details)
  VALUES (auth.uid(), left(p_action,100), left(p_target_type,60), left(p_target_id,120), coalesce(p_details,'{}'::jsonb));
END; $$;

DROP FUNCTION IF EXISTS public.admin_list_users();
CREATE FUNCTION public.admin_list_users()
RETURNS TABLE (
  user_id uuid, email text, display_name text, coins numeric, created_at timestamptz,
  bio text, skills_offered text[], skills_wanted text[], avatar_url text,
  profile_public boolean, is_suspended boolean, is_admin boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  RETURN QUERY SELECT p.user_id, coalesce(u.email,''), coalesce(p.display_name,'Участник SkillSwap'),
    coalesce(p.coins,0::numeric), u.created_at, coalesce(p.bio,''), coalesce(p.skills_offered,ARRAY[]::text[]),
    coalesce(p.skills_wanted,ARRAY[]::text[]), coalesce(p.avatar_url,''), coalesce(p.profile_public,true),
    coalesce(p.is_suspended,false), coalesce(p.is_admin,false)
  FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.user_id
  ORDER BY u.created_at DESC NULLS LAST;
END; $$;

DROP FUNCTION IF EXISTS public.admin_adjust_coins(uuid, integer, text);
DROP FUNCTION IF EXISTS public.admin_adjust_coins(uuid, numeric, text);
CREATE FUNCTION public.admin_adjust_coins(p_user_id uuid, p_amount numeric, p_reason text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_balance numeric;
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount=0 OR abs(p_amount)>100000 THEN
    RAISE EXCEPTION 'Укажи корректное ненулевое количество коинов';
  END IF;
  IF nullif(trim(coalesce(p_reason,'')),'') IS NULL THEN RAISE EXCEPTION 'Укажи причину'; END IF;
  UPDATE public.profiles SET coins=round(coins+p_amount,2)
  WHERE user_id=p_user_id AND coins+p_amount>=0 RETURNING coins INTO v_balance;
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден или баланс не может быть отрицательным'; END IF;
  INSERT INTO public.admin_coin_transactions(actor_id,target_user_id,amount,reason)
  VALUES(auth.uid(),p_user_id,p_amount, left(trim(p_reason),160));
  PERFORM public.admin_write_log('Изменение баланса','user',p_user_id::text,
    jsonb_build_object('amount',p_amount,'reason',left(trim(p_reason),160),'balance',v_balance));
  RETURN v_balance;
END; $$;

ALTER TABLE public.admin_coin_transactions
  ALTER COLUMN amount TYPE numeric(10,2) USING amount::numeric(10,2);

CREATE OR REPLACE FUNCTION public.admin_set_user_suspension(p_user_id uuid,p_suspended boolean,p_reason text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  IF p_user_id IS NULL OR p_user_id=auth.uid() THEN RAISE EXCEPTION 'Нельзя изменить собственный статус'; END IF;
  UPDATE public.profiles SET is_suspended=coalesce(p_suspended,false) WHERE user_id=p_user_id AND is_admin=false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден или это администратор'; END IF;
  PERFORM public.admin_write_log(CASE WHEN p_suspended THEN 'Блокировка пользователя' ELSE 'Разблокировка пользователя' END,
    'user',p_user_id::text,jsonb_build_object('reason',left(coalesce(p_reason,''),200)));
END; $$;

CREATE OR REPLACE FUNCTION public.admin_list_requests()
RETURNS TABLE (
  request_id uuid,title text,description text,category text,status text,
  owner_id uuid,owner_name text,helper_id uuid,helper_name text,
  rating numeric,reviews integer,created_at timestamptz,completed_at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  RETURN QUERY SELECT r.id,r.title,r.description,r.category,r.status,r.owner_id,
    coalesce(o.display_name,'Удалённый пользователь'),r.helper_id,
    coalesce(h.display_name,''),coalesce(r.rating,0),coalesce(r.reviews,0),r.created_at,
    r.completed_at
  FROM public.requests r LEFT JOIN public.profiles o ON o.user_id=r.owner_id
  LEFT JOIN public.profiles h ON h.user_id=r.helper_id ORDER BY r.created_at DESC;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_moderate_request(p_request_id uuid,p_action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_old_status text;
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  IF p_action NOT IN ('delete','complete','reopen') THEN RAISE EXCEPTION 'Неизвестное действие'; END IF;
  SELECT status INTO v_old_status FROM public.requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Задание не найдено'; END IF;
  IF p_action='delete' THEN
    DELETE FROM public.requests WHERE id=p_request_id;
  ELSIF p_action='complete' THEN
    UPDATE public.requests SET status='completed',completed_at=now(),completion_reason='admin' WHERE id=p_request_id;
  ELSE
    UPDATE public.requests SET status='open',helper_id=NULL,completed_at=NULL,completion_reason=NULL WHERE id=p_request_id;
  END IF;
  PERFORM public.admin_write_log('Модерация задания','request',p_request_id::text,
    jsonb_build_object('action',p_action,'previous_status',v_old_status));
END; $$;

CREATE OR REPLACE FUNCTION public.admin_get_stats()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  SELECT jsonb_build_object(
    'users',(SELECT count(*) FROM public.profiles),
    'suspended',(SELECT count(*) FROM public.profiles WHERE is_suspended),
    'coins',(SELECT coalesce(sum(coins),0) FROM public.profiles),
    'requests',(SELECT count(*) FROM public.requests),
    'open_requests',(SELECT count(*) FROM public.requests WHERE status='open'),
    'active_requests',(SELECT count(*) FROM public.requests WHERE status='in_progress'),
    'completed_requests',(SELECT count(*) FROM public.requests WHERE status='completed'),
    'reviews',(SELECT coalesce(sum(reviews),0) FROM public.requests),
    'average_rating',(SELECT coalesce(round(avg(rating),2),0) FROM public.requests WHERE reviews>0),
    'new_users_7d',(SELECT count(*) FROM public.profiles WHERE created_at>=now()-interval '7 days')
  ) INTO result;
  RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_list_logs(p_limit integer DEFAULT 100)
RETURNS TABLE(id bigint,actor_email text,action text,target_type text,target_id text,details jsonb,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_skill_swap_admin() THEN RAISE EXCEPTION 'Недостаточно прав администратора'; END IF;
  RETURN QUERY SELECT l.id,coalesce(u.email,''),l.action,l.target_type,l.target_id,l.details,l.created_at
  FROM public.admin_activity_log l LEFT JOIN auth.users u ON u.id=l.actor_id
  ORDER BY l.created_at DESC LIMIT greatest(1,least(coalesce(p_limit,100),250));
END; $$;

REVOKE ALL ON FUNCTION public.admin_write_log(text,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_adjust_coins(uuid,numeric,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_set_user_suspension(uuid,boolean,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_list_requests() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_moderate_request(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_get_stats() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_list_logs(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users(),public.admin_adjust_coins(uuid,numeric,text),
 public.admin_set_user_suspension(uuid,boolean,text),public.admin_list_requests(),
 public.admin_moderate_request(uuid,text),public.admin_get_stats(),public.admin_list_logs(integer)
 TO authenticated;


-- Audit profile and application-settings edits made by an administrator.
CREATE OR REPLACE FUNCTION public.admin_audit_row_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $
BEGIN
  IF public.is_skill_swap_admin() THEN
    IF TG_TABLE_NAME='app_settings' THEN
      PERFORM public.admin_write_log('Изменение настроек приложения','settings','global',
        jsonb_build_object('app_name',NEW.app_name,'registration_enabled',NEW.registration_enabled,
          'maintenance_mode',NEW.maintenance_mode));
    ELSIF TG_TABLE_NAME='profiles' AND OLD.user_id IS DISTINCT FROM NEW.user_id THEN
      PERFORM public.admin_write_log('Изменение профиля','user',NEW.user_id::text,'{}'::jsonb);
    ELSIF TG_TABLE_NAME='profiles' AND (
      OLD.display_name IS DISTINCT FROM NEW.display_name OR OLD.bio IS DISTINCT FROM NEW.bio OR
      OLD.avatar_url IS DISTINCT FROM NEW.avatar_url OR OLD.profile_public IS DISTINCT FROM NEW.profile_public OR
      OLD.skills_offered IS DISTINCT FROM NEW.skills_offered OR OLD.skills_wanted IS DISTINCT FROM NEW.skills_wanted
    ) THEN
      PERFORM public.admin_write_log('Редактирование профиля','user',NEW.user_id::text,'{}'::jsonb);
    END IF;
  END IF;
  RETURN NEW;
END; $;

DROP TRIGGER IF EXISTS admin_audit_app_settings ON public.app_settings;
CREATE TRIGGER admin_audit_app_settings AFTER UPDATE ON public.app_settings
FOR EACH ROW EXECUTE FUNCTION public.admin_audit_row_change();

DROP TRIGGER IF EXISTS admin_audit_profiles ON public.profiles;
CREATE TRIGGER admin_audit_profiles AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.admin_audit_row_change();

NOTIFY pgrst,'reload schema';
