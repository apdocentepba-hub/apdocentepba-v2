-- Candidate only. Requires explicit release authorization and verified runtime support.
-- No credentials or personal identifiers in source control. Fill the four exact
-- account UUIDs privately in the temp table before running; empty input aborts.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
SELECT pg_advisory_xact_lock(170394,20261125);
CREATE TEMP TABLE apd_grant_targets (user_id uuid PRIMARY KEY) ON COMMIT DROP;
-- INSERT INTO apd_grant_targets(user_id) VALUES (...),(...),(...),(...);
LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.user_subscriptions IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.subscription_plans IN SHARE MODE;
DO $guard$
BEGIN
 IF (SELECT count(*) FROM apd_grant_targets)<>4 THEN RAISE EXCEPTION 'Exactly four independently verified accounts required'; END IF;
 IF (SELECT count(*) FROM apd_grant_targets t JOIN public.users u ON u.id=t.user_id WHERE u.activo IS TRUE)<>4 THEN RAISE EXCEPTION 'Inactive or missing account'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.subscription_plans WHERE code='COMPLETO' AND is_active AND price_ars=2000 AND max_distritos=5 AND max_cargos=10) THEN RAISE EXCEPTION 'Complete catalog mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_subscriptions s JOIN apd_grant_targets t USING(user_id) WHERE s.mercadopago_preapproval_id IS NOT NULL AND upper(s.status) NOT IN ('CANCELLED','CANCELED','REJECTED','EXPIRED','INACTIVE')) THEN RAISE EXCEPTION 'Recurring contract requires separate review'; END IF;
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.user_subscriptions'::regclass AND NOT tgisinternal) THEN RAISE EXCEPTION 'Unexpected subscription trigger'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_subscriptions s JOIN apd_grant_targets t USING(user_id) WHERE source='manual_complete_indefinite' AND (plan_code<>'COMPLETO' OR status<>'ACTIVE' OR current_period_ends_at IS NOT NULL OR trial_ends_at IS NOT NULL OR mercadopago_preapproval_id IS NOT NULL OR started_at>now())) THEN RAISE EXCEPTION 'Conflicting prior grant'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_subscriptions s JOIN apd_grant_targets t USING(user_id) WHERE source='manual_complete_indefinite' GROUP BY s.user_id HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate prior grant'; END IF;
 -- Ensure every still-entitled legacy Insigne owner is included, before changing the bot policy.
 IF EXISTS(SELECT 1 FROM public.user_subscriptions s JOIN public.users u ON u.id=s.user_id WHERE u.activo AND s.plan_code='INSIGNE' AND s.status='ACTIVE' AND (s.current_period_ends_at>now() OR (s.source='manual_admin_grant' AND s.current_period_ends_at IS NULL)) AND NOT EXISTS(SELECT 1 FROM apd_grant_targets t WHERE t.user_id=s.user_id)) THEN RAISE EXCEPTION 'Unreconciled active legacy owner'; END IF;
END $guard$;
INSERT INTO public.user_subscriptions(id,user_id,plan_code,status,source,started_at,trial_ends_at,current_period_ends_at,mercadopago_preapproval_id,created_at,updated_at)
SELECT gen_random_uuid(),t.user_id,'COMPLETO','ACTIVE','manual_complete_indefinite',now(),NULL,NULL,NULL,now(),now()
FROM apd_grant_targets t WHERE NOT EXISTS(SELECT 1 FROM public.user_subscriptions s WHERE s.user_id=t.user_id AND s.source='manual_complete_indefinite');
DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.user_subscriptions s JOIN apd_grant_targets t USING(user_id) WHERE s.plan_code='COMPLETO' AND s.status='ACTIVE' AND s.source='manual_complete_indefinite' AND s.trial_ends_at IS NULL AND s.current_period_ends_at IS NULL AND s.mercadopago_preapproval_id IS NULL AND s.started_at<=now())<>4 THEN RAISE EXCEPTION 'Grant verification failed'; END IF;
END $verify$;
-- Safety default: dry-run only. Change to COMMIT in separately authorized release
-- with a verified backup and runtime smoke test. Do not run against production yet.
ROLLBACK;
