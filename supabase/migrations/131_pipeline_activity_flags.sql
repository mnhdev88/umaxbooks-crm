-- Pipeline badges: which Contacted leads have had an email sent / a call logged.
--
-- The board used to ask this in batches of 100 lead ids, ~59 requests per load
-- (see lib/activity-flags.ts). This answers it in one.
--
-- Returns a single jsonb value rather than rows so PostgREST's 1000-row cap can't
-- truncate it. SECURITY INVOKER: RLS on leads and activity_logs still decides what
-- each user sees, exactly as it did for the batched query.
--
-- Keep the action names in step with EMAIL_ACTIONS / CALL_ACTION in
-- lib/activity-flags.ts.

CREATE OR REPLACE FUNCTION public.pipeline_activity_flags()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'email', coalesce(jsonb_agg(f.lead_id) FILTER (WHERE f.emailed), '[]'::jsonb),
    'call',  coalesce(jsonb_agg(f.lead_id) FILTER (WHERE f.called),  '[]'::jsonb)
  )
  FROM (
    SELECT a.lead_id,
           bool_or(a.action <> 'Call Logged') AS emailed,
           bool_or(a.action =  'Call Logged') AS called
    FROM public.leads l
    JOIN public.activity_logs a ON a.lead_id = l.id
    WHERE l.status = 'Contacted'
      AND a.action IN ('Email Sent to Client', 'Auto Follow-up Email Sent', 'Email Sent from Gmail', 'Call Logged')
    GROUP BY a.lead_id
  ) f;
$$;

REVOKE ALL ON FUNCTION public.pipeline_activity_flags() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pipeline_activity_flags() TO authenticated;
