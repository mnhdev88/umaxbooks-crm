-- 123_lead_scopes_novelio.sql
--
-- Scope of Work now follows the Novelio "Website Scope of Work" document
-- (live first, pay when happy): fixed text plus a few per-lead values.
--
-- The old service-agreement fields (package, project_name, start_date,
-- delivery_timeline, scope_items) are no longer used by the app but are left in
-- place so nothing already saved is lost.

ALTER TABLE lead_scopes
  ADD COLUMN IF NOT EXISTS domain          text,
  ADD COLUMN IF NOT EXISTS preview_url     text,
  ADD COLUMN IF NOT EXISTS account_manager text,
  ADD COLUMN IF NOT EXISTS keyword_count   integer,
  ADD COLUMN IF NOT EXISTS golive_window   text,
  ADD COLUMN IF NOT EXISTS price_home      numeric(10,2),
  ADD COLUMN IF NOT EXISTS price_per_page  numeric(10,2),
  ADD COLUMN IF NOT EXISTS price_cpanel    numeric(10,2),
  ADD COLUMN IF NOT EXISTS doc_date        date;
