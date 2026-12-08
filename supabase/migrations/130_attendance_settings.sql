-- 130_attendance_settings.sql
--
-- Attendance, step 2: per-person rules and late marking.
--
-- attendance_user_settings: optional per-person overrides of the company rules
--   (app_settings.attendance_settings). Every column NULL = company default.
--   enabled true/false forces attendance on/off regardless of role.
--   Edited by admins in Settings → Team via /api/settings/attendance/people
--   (service client); no write policies.
--
-- attendance_sessions.scheduled_start / late_minutes: stamped on the first
--   clock-in of an attendance day, so later setting changes don't rewrite
--   history. late_minutes = minutes after scheduled start (0 = on time or
--   within the grace period). NULL on later sessions of the same day and on
--   weekly offs.

CREATE TABLE IF NOT EXISTS attendance_user_settings (
  user_id        uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  enabled        boolean,
  start_time     text CHECK (start_time IS NULL OR start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  required_hours numeric(4,2) CHECK (required_hours IS NULL OR required_hours BETWEEN 1 AND 16),
  weekly_off     smallint[],
  updated_by     uuid REFERENCES profiles(id),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE attendance_user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Attendance user settings: own" ON attendance_user_settings
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Attendance user settings: admins" ON attendance_user_settings
  FOR SELECT USING (get_my_role() = 'admin');
CREATE POLICY "Attendance user settings: managers see their team" ON attendance_user_settings
  FOR SELECT USING (get_my_role() = 'sales_manager' AND manages_agent(user_id));

ALTER TABLE attendance_sessions
  ADD COLUMN IF NOT EXISTS scheduled_start timestamptz,
  ADD COLUMN IF NOT EXISTS late_minutes    integer;
