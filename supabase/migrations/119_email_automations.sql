-- 119_email_automations.sql
-- Admin-defined email automations: "send template T to leads matching A, on schedule S".
-- Managed in Settings → Email → Email Automations; run by /api/cron/email-automations.
--
-- Schedule kinds (trigger_type):
--   relative  N days after the lead was created / entered a status, optionally
--             repeating every M days (anchor, anchor_status, delay_days, repeat_every_days)
--   weekly    on the chosen ISO weekdays, 1 = Mon … 7 = Sun (weekdays)
--   monthly   on day-of-month D; short months use their last day (month_day)
--   one_time  on a single calendar date (send_date)
-- send_time is wall-clock time in EACH LEAD'S OWN time zone (leads.timezone, from ZIP);
-- leads without one use app_settings.business_timezone.
--
-- Everything stays behind the global kill switch (095, automated_email_enabled).
--
-- Service-role only: RLS on, no policies. Read/written by /api/settings/email-automations
-- (admin-gated) and the cron, both through the service client.

-- ── When did the lead enter its current status? ─────────────────────────────
-- Needed for "N days after status becomes X". Added without a default first so existing
-- rows are not all stamped with now(); the default then applies to new inserts only.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS status_changed_at timestamptz;
ALTER TABLE leads ALTER COLUMN status_changed_at SET DEFAULT now();

CREATE OR REPLACE FUNCTION set_lead_status_changed_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_changed_at := now();
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER trg_lead_status_changed_at
  BEFORE UPDATE OF status ON leads
  FOR EACH ROW EXECUTE FUNCTION set_lead_status_changed_at();

-- Backfill from the activity log. Leads still in 'New' have been since creation.
-- Anything else with no log entry stays NULL (unknown) and is not picked up by a
-- status-based automation until its status next changes.
-- leads_updated_at is paused so the backfill doesn't make every lead look recently edited.
ALTER TABLE leads DISABLE TRIGGER leads_updated_at;

UPDATE leads l
SET status_changed_at = a.changed_at
FROM (
  SELECT lead_id, max(created_at) AS changed_at
  FROM activity_logs
  WHERE action = 'Status Changed'
  GROUP BY lead_id
) a
WHERE l.id = a.lead_id AND l.status_changed_at IS NULL;

UPDATE leads SET status_changed_at = created_at
WHERE status_changed_at IS NULL AND status = 'New';

ALTER TABLE leads ENABLE TRIGGER leads_updated_at;

-- ── Automations ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS email_automations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL,
  -- RESTRICT: a template in use can't be deleted out from under a live automation.
  template_id        uuid NOT NULL REFERENCES email_templates(id) ON DELETE RESTRICT,
  enabled            boolean NOT NULL DEFAULT false,
  trigger_type       text NOT NULL CHECK (trigger_type IN ('relative', 'weekly', 'monthly', 'one_time')),

  anchor             text CHECK (anchor IN ('created', 'status_changed')),
  anchor_status      text,
  delay_days         int CHECK (delay_days BETWEEN 0 AND 365),
  repeat_every_days  int CHECK (repeat_every_days BETWEEN 1 AND 365),
  weekdays           smallint[],
  month_day          smallint CHECK (month_day BETWEEN 1 AND 31),
  send_date          date,
  send_time          time NOT NULL DEFAULT '10:00',

  -- Audience: lead statuses to include. NULL/empty = every open status. Closed statuses
  -- (Live, Completed, Lost, Disqualified), unsubscribed leads and leads without an email
  -- are always excluded by the engine.
  statuses           text[],
  max_sends_per_lead int CHECK (max_sends_per_lead >= 1),
  stop_on_reply      boolean NOT NULL DEFAULT true,
  notify_agent       boolean NOT NULL DEFAULT false,

  created_by         uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT email_automations_shape CHECK (
       (trigger_type = 'relative' AND anchor IS NOT NULL AND delay_days IS NOT NULL
          AND (anchor = 'created' OR anchor_status IS NOT NULL))
    OR (trigger_type = 'weekly'   AND cardinality(weekdays) > 0)
    OR (trigger_type = 'monthly'  AND month_day IS NOT NULL)
    OR (trigger_type = 'one_time' AND send_date IS NOT NULL)
  )
);
ALTER TABLE email_automations ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_email_automations_template ON email_automations(template_id);

-- ── Per-lead send ledger ─────────────────────────────────────────────────────
-- One row per (automation, lead, lead-local date). The primary key is the claim: the
-- cron inserts 'sending' before it sends, so overlapping runs can never double-send.
-- A failed row is not retried the same day; a relative rule simply comes due again tomorrow.
CREATE TABLE IF NOT EXISTS email_automation_sends (
  automation_id uuid NOT NULL REFERENCES email_automations(id) ON DELETE CASCADE,
  lead_id       uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  occurrence    text NOT NULL,            -- lead-local date, YYYY-MM-DD
  status        text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'failed')),
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (automation_id, lead_id, occurrence)
);
ALTER TABLE email_automation_sends ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_email_automation_sends_lead ON email_automation_sends(lead_id, created_at);

-- ── Convert the old hard-coded 5-day drip (followup-check) into a rule ─────────────
-- Seeded DISABLED: the old cron picked an arbitrary template, so an admin should choose
-- the right one and switch it on. Leads it already emailed are carried over so the
-- 5-day spacing continues rather than restarting.
WITH seeded AS (
  INSERT INTO email_automations
    (name, template_id, enabled, trigger_type, anchor, delay_days, repeat_every_days,
     send_time, stop_on_reply, notify_agent)
  SELECT '5-day follow-up', t.id, false, 'relative', 'created', 5, 5,
         '10:00', true, true
  FROM email_templates t
  WHERE NOT EXISTS (SELECT 1 FROM email_automations WHERE name = '5-day follow-up')
  ORDER BY t.created_at
  LIMIT 1
  RETURNING id
)
INSERT INTO email_automation_sends (automation_id, lead_id, occurrence, status, created_at)
SELECT s.id, l.id,
       to_char(l.last_followup_sent_at AT TIME ZONE coalesce(l.timezone, 'America/New_York'), 'YYYY-MM-DD'),
       'sent', l.last_followup_sent_at
FROM seeded s
JOIN leads l ON l.last_followup_sent_at IS NOT NULL
ON CONFLICT DO NOTHING;
