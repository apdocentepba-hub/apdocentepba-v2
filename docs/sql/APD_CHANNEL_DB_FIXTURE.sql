\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.users(id uuid PRIMARY KEY);
CREATE TABLE public.user_module_schedule(user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,modules text[] NOT NULL DEFAULT '{}',revision integer NOT NULL CHECK(revision>0),updated_at timestamptz NOT NULL DEFAULT now(),CHECK(cardinality(modules)<=77 AND array_position(modules,NULL::text) IS NULL));
ALTER TABLE public.user_module_schedule ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_module_schedule FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.user_module_schedule TO service_role;
INSERT INTO public.users VALUES('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
INSERT INTO public.user_module_schedule(user_id,modules,revision) VALUES('11111111-1111-4111-8111-111111111111',ARRAY['M1-1','T0-2'],1),('22222222-2222-4222-8222-222222222222',ARRAY['M2-2'],3);
