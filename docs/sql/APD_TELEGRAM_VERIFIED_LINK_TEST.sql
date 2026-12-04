-- Run from a fresh local PostgreSQL 17 cluster against database apd_telegram_lab.
-- psql -X -d apd_telegram_lab -f docs/sql/APD_TELEGRAM_VERIFIED_LINK_TEST.sql
\set ON_ERROR_STOP on
DO $test$
BEGIN
 IF current_database() <> 'apd_telegram_lab'
    OR inet_server_addr() IS NOT NULL AND inet_server_addr() NOT IN ('127.0.0.1', '::1')
    OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999 THEN
  RAISE EXCEPTION 'Expected local PostgreSQL 17 and disposable database apd_telegram_lab';
 END IF;
END $test$;
BEGIN;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE TABLE public.users(id uuid PRIMARY KEY, activo boolean NOT NULL);
INSERT INTO public.users VALUES
 ('11111111-1111-4111-8111-111111111111', true),
 ('22222222-2222-4222-8222-222222222222', false);
GRANT SELECT, UPDATE ON public.users TO service_role;
COMMIT;
\ir APD_TELEGRAM_VERIFIED_LINK_CANDIDATE.sql
BEGIN;
DO $test$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF has_function_privilege(role_name,'public.apd_telegram_issue_link(uuid,text)','EXECUTE')
     OR has_function_privilege(role_name,'public.apd_telegram_consume_link(text,text)','EXECUTE')
     OR has_table_privilege(role_name,'public.apd_telegram_link_challenges','SELECT, INSERT, UPDATE, DELETE')
     OR has_table_privilege(role_name,'public.apd_telegram_verified_links','SELECT, INSERT, UPDATE, DELETE') THEN
   RAISE EXCEPTION 'Unexpected messaging privileges for %', role_name;
  END IF;
 END LOOP;
END $test$;
SET LOCAL ROLE service_role;
DO $test$
DECLARE
 active_id constant uuid := '11111111-1111-4111-8111-111111111111';
 inactive_id constant uuid := '22222222-2222-4222-8222-222222222222';
 digest constant text := repeat('a',64);
BEGIN
 IF (public.apd_telegram_issue_link(inactive_id,digest)->>'ok') IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Issued a challenge for an inactive account';
 END IF;
 IF (public.apd_telegram_issue_link(active_id,digest)->>'ok') IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'Service role could not issue a challenge';
 END IF;
 IF (public.apd_telegram_consume_link(digest,'123')->>'user_id') IS DISTINCT FROM active_id::text THEN
  RAISE EXCEPTION 'Verified link did not return its account';
 END IF;
 IF (public.apd_telegram_consume_link(digest,'123')->>'ok') IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Consumed the same challenge twice';
 END IF;
END $test$;
ROLLBACK;

