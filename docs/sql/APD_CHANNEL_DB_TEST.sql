\set ON_ERROR_STOP on
DO $test$
DECLARE t text; r text;
BEGIN
 FOREACH t IN ARRAY ARRAY['user_module_schedule','user_schedule_alert_preferences','apd_telegram_auto_delivery'] LOOP
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=('public.'||t)::regclass) THEN RAISE EXCEPTION 'RLS missing'; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_table_privilege(r,'public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN RAISE EXCEPTION 'Public access'; END IF;
  END LOOP;
  IF NOT has_table_privilege('service_role','public.'||t,'SELECT') OR NOT has_table_privilege('service_role','public.'||t,'INSERT') OR NOT has_table_privilege('service_role','public.'||t,'UPDATE') THEN RAISE EXCEPTION 'Backend grant missing'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM public.user_module_schedule WHERE clock_intervals='[]'::jsonb AND clock_revision IS NULL)<>2 THEN RAISE EXCEPTION 'Legacy rows changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_schedule_alert_preferences) OR EXISTS(SELECT 1 FROM public.apd_telegram_auto_delivery) THEN RAISE EXCEPTION 'Unexpected backfill'; END IF;
END $test$;
SET ROLE service_role;
DO $test$
DECLARE n integer; uid uuid:='11111111-1111-4111-8111-111111111111';
BEGIN
 INSERT INTO public.user_schedule_alert_preferences(user_id,channel,enabled,revision) VALUES(uid,'email',true,1),(uid,'telegram',false,1),(uid,'whatsapp',true,1);
 UPDATE public.user_schedule_alert_preferences SET enabled=false,revision=2 WHERE user_id=uid AND channel='whatsapp' AND revision=1;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'CAS failed'; END IF;
 UPDATE public.user_schedule_alert_preferences SET enabled=true,revision=2 WHERE user_id=uid AND channel='whatsapp' AND revision=1;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Stale CAS accepted'; END IF;
 IF (SELECT count(*) FROM public.user_schedule_alert_preferences WHERE user_id=uid AND enabled)=1 IS NOT TRUE THEN RAISE EXCEPTION 'Channel isolation failed'; END IF;
 BEGIN INSERT INTO public.user_schedule_alert_preferences(user_id,channel,revision) VALUES(uid,'other',1); RAISE EXCEPTION 'Invalid channel accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.user_schedule_alert_preferences(user_id,channel,revision) VALUES(uid,'email',1); RAISE EXCEPTION 'Duplicate channel accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 UPDATE public.user_module_schedule SET clock_intervals='[{"module":"M1-1","start":"07:20","end":"08:20"}]'::jsonb,clock_revision=2,revision=2 WHERE user_id=uid AND revision=1;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Clock CAS failed'; END IF;
 UPDATE public.user_module_schedule SET modules=ARRAY['M1-1','M2-1'],revision=3 WHERE user_id=uid AND revision=2;
 IF NOT EXISTS(SELECT 1 FROM public.user_module_schedule WHERE user_id=uid AND revision=3 AND clock_revision=2) THEN RAISE EXCEPTION 'Stale clock not detectable'; END IF;
 BEGIN UPDATE public.user_module_schedule SET clock_revision=4 WHERE user_id=uid; RAISE EXCEPTION 'Future clock revision accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN UPDATE public.user_module_schedule SET clock_intervals='{}'::jsonb WHERE user_id=uid; RAISE EXCEPTION 'Invalid clock array accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.apd_telegram_auto_delivery(user_id,offer_key) VALUES(uid,'D_123');
 INSERT INTO public.apd_telegram_auto_delivery(user_id,offer_key) VALUES(uid,'D_123') ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Duplicate claim accepted'; END IF;
 BEGIN UPDATE public.apd_telegram_auto_delivery SET status='sent' WHERE user_id=uid AND offer_key='D_123'; RAISE EXCEPTION 'Invalid terminal state accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE public.apd_telegram_auto_delivery SET status='uncertain',finished_at=now() WHERE user_id=uid AND offer_key='D_123' AND status='reserved';
 UPDATE public.apd_telegram_auto_delivery SET status='sent',finished_at=now() WHERE user_id=uid AND offer_key='D_123' AND status='reserved';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Terminal state overwritten'; END IF;
END $test$;
RESET ROLE;
SELECT 'APD_DB_SCHEMA_AND_CAS_PASS' AS result;
