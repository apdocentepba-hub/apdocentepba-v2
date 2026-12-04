-- Campaign preview only. No mutations or account identifiers.
BEGIN READ ONLY;
WITH flags AS (
 SELECT u.id,u.activo,
 EXISTS(SELECT 1 FROM public.user_subscriptions s WHERE s.user_id=u.id AND upper(s.plan_code) <> 'FREE' AND upper(s.status) IN ('ACTIVE','AUTHORIZED','APPROVED','TRIALING','BETA','PAUSED','PENDING') AND ((CASE WHEN upper(s.plan_code) IN ('TRIAL_7D','TRIAL_14D') OR upper(s.status)='TRIALING' THEN s.trial_ends_at ELSE s.current_period_ends_at END)>now() OR (s.plan_code='INSIGNE' AND s.source='manual_admin_grant' AND s.status='ACTIVE' AND s.current_period_ends_at IS NULL) OR upper(s.status)='BETA')) AS protected,
 EXISTS(SELECT 1 FROM public.user_subscriptions s WHERE s.user_id=u.id AND upper(s.plan_code)='TRIAL_14D') OR EXISTS(SELECT 1 FROM public.apd_complete_trial_claims c WHERE c.user_id=u.id) AS prior_14d,
 EXISTS(SELECT 1 FROM public.user_subscriptions s WHERE s.user_id=u.id AND nullif(trim(s.mercadopago_preapproval_id),'') IS NOT NULL AND upper(s.status) NOT IN ('CANCELLED','CANCELED','REJECTED','EXPIRED','INACTIVE')) AS recurring,
 EXISTS(SELECT 1 FROM public.user_subscriptions s WHERE s.user_id=u.id AND upper(s.plan_code) NOT IN ('FREE','TRIAL_7D','TRIAL_14D','BASIC','PLUS','PREMIUM','PRO','INSIGNE','SIGNATURE','PLUS_ANUAL','PREMIUM_ANUAL','PRO_ANUAL','INSIGNE_ANUAL','SIGNATURE_ANUAL','BASIC_ANUAL')) AS unknown_plan,
 EXISTS(SELECT 1 FROM public.user_subscriptions s WHERE s.user_id=u.id AND upper(s.status) IN ('ACTIVE','AUTHORIZED','APPROVED','TRIALING','BETA','PAUSED','PENDING') AND upper(s.plan_code)<>'FREE' AND (s.started_at>now() OR ((CASE WHEN upper(s.plan_code) IN ('TRIAL_7D','TRIAL_14D') OR upper(s.status)='TRIALING' THEN s.trial_ends_at ELSE s.current_period_ends_at END) IS NULL AND NOT(s.plan_code='INSIGNE' AND s.source='manual_admin_grant' AND s.status='ACTIVE' AND s.current_period_ends_at IS NULL)))) AS ambiguous
 FROM public.users u
), classified AS (
 SELECT CASE WHEN activo IS NOT TRUE THEN 'inactive_account' WHEN protected THEN 'protected_subscription' WHEN recurring THEN 'recurring_reference_review' WHEN unknown_plan OR ambiguous THEN 'unverified_entitlement_review' WHEN prior_14d THEN 'previous_14d_review' ELSE 'eligible_one_time_campaign' END AS category FROM flags
)
SELECT category,count(*) AS users FROM classified GROUP BY category ORDER BY category;
COMMIT;
