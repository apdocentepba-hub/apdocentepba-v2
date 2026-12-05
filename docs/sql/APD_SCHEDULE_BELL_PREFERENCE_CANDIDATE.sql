-- CANDIDATE ONLY. Apply after explicit approval, test and runtime readiness.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
CREATE TABLE public.user_schedule_alert_preferences (
 user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('email','telegram','whatsapp')),
 PRIMARY KEY (user_id,channel),
 enabled boolean NOT NULL DEFAULT false,
 revision integer NOT NULL CHECK (revision>=1),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_schedule_alert_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_schedule_alert_preferences FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.user_schedule_alert_preferences TO service_role;
-- No row means disabled. No backfill and no change to existing schedules.
ROLLBACK;
