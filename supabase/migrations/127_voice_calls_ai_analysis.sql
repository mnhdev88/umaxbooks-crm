-- Post-call AI suggestion (Gemini listens to the Twilio recording).
-- Kept apart from the agent's own wrap-up columns (interested, notes, ...) so the
-- AI never overwrites what a human filed: it only suggests.

ALTER TABLE voice_calls
  ADD COLUMN IF NOT EXISTS ai_status      text,
  ADD COLUMN IF NOT EXISTS ai_analysis    jsonb,
  ADD COLUMN IF NOT EXISTS ai_error       text,
  ADD COLUMN IF NOT EXISTS ai_analyzed_at timestamptz;

ALTER TABLE voice_calls DROP CONSTRAINT IF EXISTS voice_calls_ai_status_check;
ALTER TABLE voice_calls
  ADD CONSTRAINT voice_calls_ai_status_check
  CHECK (ai_status IS NULL OR ai_status IN ('pending','done','skipped','failed'));

COMMENT ON COLUMN voice_calls.ai_status   IS 'Gemini post-call analysis: pending | done | skipped (not a real conversation) | failed.';
COMMENT ON COLUMN voice_calls.ai_analysis IS '{conversation, summary, interest, interest_reason, next_step, next_step_detail, callback_time, objections[], services_discussed[]}';
