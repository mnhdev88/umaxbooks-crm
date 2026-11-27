-- 120_email_automation_provider.sql
-- Per-automation sending server (Settings → Email → Email Automations → "Send through").
-- NULL = the default: the active Resend provider (bulk stays on Resend).
-- ON DELETE SET NULL: deleting a provider falls the automation back to the default
-- rather than breaking it. A provider that is only DEACTIVATED is not silently swapped:
-- the cron skips that automation until it is reactivated or changed.
ALTER TABLE email_automations
  ADD COLUMN IF NOT EXISTS provider_id uuid REFERENCES email_providers(id) ON DELETE SET NULL;
