-- 124_lead_scopes_build_items.sql
--
-- Section 2 "What we build for you" rows are editable per lead:
-- [{"service": "Contact form", "detail": "Customer enquiries come straight to your email"}, ...]
-- Empty means the standard Novelio rows. The package's own lines stay in
-- scope_items and are listed underneath as "Included in your package".

ALTER TABLE lead_scopes
  ADD COLUMN IF NOT EXISTS build_items jsonb NOT NULL DEFAULT '[]'::jsonb;
