-- 129_attendance.sql
--
-- Attendance, step 1: clock in/out and breaks (see lib/attendance.ts for the rules).
--
-- attendance_sessions: one row per clock-in. A person may clock out and back in
--   on the same attendance day; the day's totals add the sessions up.
--   work_date is the IST date the shift starts on (a 5 PM–8 AM night shift is
--   one day). last_ping_at / idle_* come from the browser's 60s attendance ping:
--   a gap longer than the idle setting (outside breaks) is counted as idle.
-- attendance_breaks: one row per break, with the type's allowance copied in so
--   later setting changes don't rewrite history. over_count = started after the
--   day's allowance of that type was used up (allowed, but recorded).
--
-- Written only by /api/attendance/* through the service client (no write
-- policies). Read: own rows; admins all; sales managers their team
-- (manages_agent, same as leads).

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  work_date      date NOT NULL,
  clock_in       timestamptz NOT NULL DEFAULT now(),
  clock_out      timestamptz,
  outside_window boolean NOT NULL DEFAULT false,
  last_ping_at   timestamptz NOT NULL DEFAULT now(),
  idle_seconds   integer NOT NULL DEFAULT 0,
  idle_count     integer NOT NULL DEFAULT 0,
  auto_closed    boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_sessions_order CHECK (clock_out IS NULL OR clock_out >= clock_in)
);

-- At most one open session per person; also stops a double-click clocking in twice.
CREATE UNIQUE INDEX IF NOT EXISTS attendance_sessions_one_open
  ON attendance_sessions (user_id) WHERE clock_out IS NULL;
CREATE INDEX IF NOT EXISTS attendance_sessions_user_date ON attendance_sessions (user_id, work_date);
CREATE INDEX IF NOT EXISTS attendance_sessions_date      ON attendance_sessions (work_date);

CREATE TABLE IF NOT EXISTS attendance_breaks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      uuid NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  work_date       date NOT NULL,
  break_type      text NOT NULL,
  break_label     text NOT NULL,
  allowed_minutes integer NOT NULL,
  over_count      boolean NOT NULL DEFAULT false,
  started_at      timestamptz NOT NULL DEFAULT now(),
  ended_at        timestamptz,
  CONSTRAINT attendance_breaks_order CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS attendance_breaks_one_open
  ON attendance_breaks (user_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS attendance_breaks_user_date ON attendance_breaks (user_id, work_date);
CREATE INDEX IF NOT EXISTS attendance_breaks_session   ON attendance_breaks (session_id);

ALTER TABLE attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_breaks   ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Attendance sessions: own" ON attendance_sessions
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Attendance sessions: admins" ON attendance_sessions
  FOR SELECT USING (get_my_role() = 'admin');
CREATE POLICY "Attendance sessions: managers see their team" ON attendance_sessions
  FOR SELECT USING (get_my_role() = 'sales_manager' AND manages_agent(user_id));

CREATE POLICY "Attendance breaks: own" ON attendance_breaks
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Attendance breaks: admins" ON attendance_breaks
  FOR SELECT USING (get_my_role() = 'admin');
CREATE POLICY "Attendance breaks: managers see their team" ON attendance_breaks
  FOR SELECT USING (get_my_role() = 'sales_manager' AND manages_agent(user_id));
