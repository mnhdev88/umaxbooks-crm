-- 128_lead_scopes_template.sql
--
-- The Scope of Work's standard text (intro, growth list, how it works,
-- commitments, content, hosting, payment wording, after launch, company
-- details) is now editable:
--   - master copy: app_settings.scope_template (JSON text, admins, Settings → General)
--   - per lead:    lead_scopes.template below. NULL = follow the master copy;
--                  a value is the full text the rep customised for this lead.

ALTER TABLE lead_scopes
  ADD COLUMN IF NOT EXISTS template jsonb;

COMMENT ON COLUMN lead_scopes.template IS
  'Scope of Work text customised for this lead (lib/scope-template.ts ScopeTemplate). NULL = use app_settings.scope_template.';
