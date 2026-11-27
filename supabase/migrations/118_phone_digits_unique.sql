-- Duplicate leads slipped past idx_leads_phone_unique because it compares the
-- phone exactly as typed: "(208) 522-7004", "2085227004" and "+1 208-522-7004"
-- all counted as different numbers. (22 such duplicates were merged on 2026-11-28;
-- see lead_merge_20261128.)
--
-- 1. phone_key(): digits only, with the US/Canada leading "1" dropped from an
--    11-digit number, so every format of the same number gives the same key.
-- 2. A unique index on that key, so the database blocks the same number twice.
-- 3. lead_phone_conflict(): which other lead already has any of these numbers
--    (primary or alt phones), for the lead form / bulk import to name it.

CREATE OR REPLACE FUNCTION public.phone_key(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN length(d) = 11 AND left(d, 1) = '1' THEN substr(d, 2)
    ELSE nullif(d, '')
  END
  FROM (SELECT regexp_replace(coalesce(p, ''), '\D', '', 'g') AS d) s
$$;

-- Short junk values (under 7 digits) are left alone rather than blocking saves.
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_phone_key_unique
  ON public.leads (public.phone_key(phone))
  WHERE length(public.phone_key(phone)) >= 7;

CREATE OR REPLACE FUNCTION public.lead_phone_conflict(p_phones text[], p_exclude uuid DEFAULT NULL)
RETURNS TABLE (id uuid, lead_number integer, company_name text, phone text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH keys AS (
    SELECT DISTINCT public.phone_key(x) AS k, x AS raw
    FROM unnest(p_phones) AS x
    WHERE length(public.phone_key(x)) >= 7
  )
  SELECT l.id, l.lead_number, l.company_name, k.raw
  FROM keys k
  JOIN leads l ON (
       public.phone_key(l.phone) = k.k
    OR EXISTS (
         SELECT 1
         FROM jsonb_array_elements(
                CASE WHEN jsonb_typeof(l.alt_phones) = 'array' THEN l.alt_phones ELSE '[]'::jsonb END
              ) AS a(v)
         WHERE public.phone_key(a.v ->> 'value') = k.k
       )
  )
  WHERE (p_exclude IS NULL OR l.id <> p_exclude)
    AND get_my_role() IN ('admin', 'agent', 'sales_agent', 'sales_manager')
  ORDER BY l.created_at
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.lead_phone_conflict(text[], uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lead_phone_conflict(text[], uuid) TO authenticated;
