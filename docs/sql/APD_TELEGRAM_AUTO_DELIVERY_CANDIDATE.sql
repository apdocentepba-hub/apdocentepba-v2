-- CANDIDATE ONLY. Review and apply with the Worker release; no messages or rows created.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
CREATE TABLE public.apd_telegram_auto_delivery (
 user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 offer_key text NOT NULL CHECK(offer_key ~ '^D_[0-9]{1,24}$'),
 status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','sent','suppressed','uncertain')),
 reserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 finished_at timestamptz,
 PRIMARY KEY(user_id,offer_key),
 CHECK((status='reserved' AND finished_at IS NULL) OR (status<>'reserved' AND finished_at IS NOT NULL))
);
ALTER TABLE public.apd_telegram_auto_delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apd_telegram_auto_delivery FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.apd_telegram_auto_delivery TO service_role;
-- Reserved/uncertain entries deliberately cannot be reclaimed automatically.
ROLLBACK;
