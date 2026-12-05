-- CANDIDATE ONLY. Existing module writes invalidate clocks by advancing revision.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
ALTER TABLE public.user_module_schedule
 ADD COLUMN clock_intervals jsonb NOT NULL DEFAULT '[]'::jsonb,
 ADD COLUMN clock_revision integer,
 ADD CONSTRAINT apd_clock_revision_bound CHECK(clock_revision IS NULL OR (clock_revision>=1 AND clock_revision<=revision)),
 ADD CONSTRAINT apd_clock_intervals_shape CHECK(jsonb_typeof(clock_intervals)='array' AND jsonb_array_length(clock_intervals)<=77);
-- Existing rows remain unknown; no invented times and no alteration of privileges.
ROLLBACK;
