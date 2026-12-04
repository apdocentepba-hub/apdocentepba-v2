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


-- The disposable cluster must allow its bootstrap superuser to reconnect
-- locally to this database. Create the extension before opening the sessions.
CREATE EXTENSION dblink;
SELECT dblink_connect('winner', format('dbname=%L port=%s', current_database(), current_setting('port')));
SELECT dblink_connect('contender', format('dbname=%L port=%s', current_database(), current_setting('port')));
SELECT dblink_exec('winner', 'SET ROLE service_role');
SELECT dblink_exec('contender', 'SET ROLE service_role');
SELECT dblink_exec('contender', 'SET statement_timeout = ''15s''');

DO $test$
DECLARE
 issued jsonb;
 first_result jsonb;
 second_result jsonb;
 winner_pid int;
 contender_pid int;
 deadline timestamptz;
BEGIN
 SELECT result INTO STRICT issued FROM dblink('winner',
  $$SELECT public.apd_telegram_issue_link('11111111-1111-4111-8111-111111111111', repeat('b',64))$$
 ) AS t(result jsonb);
 IF issued->>'ok' IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'Concurrent test setup could not issue a challenge';
 END IF;

 SELECT pid INTO STRICT winner_pid FROM dblink('winner','SELECT pg_backend_pid()') AS t(pid int);
 SELECT pid INTO STRICT contender_pid FROM dblink('contender','SELECT pg_backend_pid()') AS t(pid int);
 PERFORM dblink_exec('winner','BEGIN');
 SELECT result INTO STRICT first_result FROM dblink('winner',
  $$SELECT public.apd_telegram_consume_link(repeat('b',64),'456')$$
 ) AS t(result jsonb);
 IF first_result->>'ok' IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'First connection could not consume the challenge';
 END IF;
 IF dblink_send_query('contender',
  $$SELECT public.apd_telegram_consume_link(repeat('b',64),'456')$$
 ) <> 1 THEN
  RAISE EXCEPTION 'Could not start concurrent consume';
 END IF;

 deadline := clock_timestamp() + interval '5 seconds';
 WHILE NOT winner_pid = ANY(pg_blocking_pids(contender_pid)) LOOP
  IF clock_timestamp() >= deadline THEN
   RAISE EXCEPTION 'Second connection did not wait on the first transaction';
  END IF;
  PERFORM pg_sleep(0.02);
 END LOOP;

 PERFORM dblink_exec('winner','COMMIT');
 SELECT result INTO STRICT second_result FROM dblink_get_result('contender') AS t(result jsonb);
 IF second_result->>'ok' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Concurrent connection consumed the same challenge';
 END IF;
EXCEPTION WHEN OTHERS THEN
 PERFORM dblink_disconnect('winner');
 PERFORM dblink_disconnect('contender');
 RAISE;
END $test$;
SELECT dblink_disconnect('winner');
SELECT dblink_disconnect('contender');
