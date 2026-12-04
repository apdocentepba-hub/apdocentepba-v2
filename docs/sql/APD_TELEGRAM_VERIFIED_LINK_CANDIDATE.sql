-- Candidate only. Do not apply to production. Backend authenticates issuance.
BEGIN;
CREATE TABLE public.apd_telegram_link_challenges (
 user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
 digest text NOT NULL UNIQUE CHECK (digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL
);
CREATE TABLE public.apd_telegram_verified_links (
 user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
 chat_id text NOT NULL UNIQUE CHECK (chat_id ~ '^[1-9][0-9]{0,15}$'),
 verified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.apd_telegram_link_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apd_telegram_verified_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apd_telegram_link_challenges,public.apd_telegram_verified_links FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.apd_telegram_link_challenges TO service_role;
GRANT SELECT,INSERT ON public.apd_telegram_verified_links TO service_role;
CREATE FUNCTION public.apd_telegram_issue_link(p_user_id uuid,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('ok',false); END IF;
 -- Serialize issuance and consumption per account.
 PERFORM 1 FROM public.users WHERE id=p_user_id AND activo IS TRUE FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false); END IF;
 INSERT INTO public.apd_telegram_link_challenges(user_id,digest,expires_at)
 VALUES(p_user_id,p_digest,clock_timestamp()+interval '5 minutes')
 ON CONFLICT(user_id) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at;
 RETURN jsonb_build_object('ok',true);
END $f$;
CREATE FUNCTION public.apd_telegram_consume_link(p_digest text,p_chat_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE owner_id uuid; existing_chat text;
BEGIN
 IF p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' OR p_chat_id IS NULL OR p_chat_id !~ '^[1-9][0-9]{0,15}$' THEN RETURN jsonb_build_object('ok',false); END IF;
 SELECT user_id INTO owner_id FROM public.apd_telegram_link_challenges WHERE digest=p_digest;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false); END IF;
 PERFORM 1 FROM public.users WHERE id=owner_id AND activo IS TRUE FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false); END IF;
 DELETE FROM public.apd_telegram_link_challenges WHERE user_id=owner_id AND digest=p_digest AND expires_at>clock_timestamp()
 RETURNING user_id INTO owner_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false); END IF;
 -- Unique keys reject both account rebinding and chat reassignment. No legacy KV import.
 INSERT INTO public.apd_telegram_verified_links(user_id,chat_id) VALUES(owner_id,p_chat_id) ON CONFLICT DO NOTHING;
 SELECT chat_id INTO existing_chat FROM public.apd_telegram_verified_links WHERE user_id=owner_id;
 IF existing_chat IS DISTINCT FROM p_chat_id THEN RETURN jsonb_build_object('ok',false); END IF;
 RETURN jsonb_build_object('ok',true,'user_id',owner_id);
END $f$;
REVOKE ALL ON FUNCTION public.apd_telegram_issue_link(uuid,text),public.apd_telegram_consume_link(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apd_telegram_issue_link(uuid,text),public.apd_telegram_consume_link(text,text) TO service_role;
-- Invoker row lock on users requires UPDATE privilege; existing service-role contract must be verified before deployment.
COMMIT;
