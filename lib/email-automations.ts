// Shared, dependency-free logic for email automations (migration 119).
// Imported by the cron engine AND the Settings UI, so it must stay free of server-only
// imports.

export type TriggerType = 'relative' | 'weekly' | 'monthly' | 'one_time'
export type Anchor = 'created' | 'status_changed'

export interface EmailAutomation {
  id: string
  name: string
  template_id: string
  /** Sending server; null = the default (active Resend provider). */
  provider_id: string | null
  enabled: boolean
  trigger_type: TriggerType
  anchor: Anchor | null
  anchor_status: string | null
  delay_days: number | null
  repeat_every_days: number | null
  weekdays: number[] | null
  month_day: number | null
  send_date: string | null        // YYYY-MM-DD
  send_time: string               // HH:MM or HH:MM:SS
  statuses: string[] | null
  max_sends_per_lead: number | null
  stop_on_reply: boolean
  notify_agent: boolean
}

/**
 * Provider types an automation may send through. google_workspace sends AS the
 * signed-in agent from their own mailbox, and an automation has no signed-in agent.
 */
export const AUTOMATION_PROVIDER_TYPES = ['resend', 'sendgrid', 'aws_ses', 'custom', 'gmail']

export const PROVIDER_TYPE_LABELS: Record<string, string> = {
  resend: 'Resend', sendgrid: 'SendGrid', aws_ses: 'AWS SES', custom: 'SMTP', gmail: 'Gmail SMTP',
}

/** Never emailed by an automation, whatever its audience says. */
export const CLOSED_STATUSES = ['Live', 'Completed', 'Lost', 'Disqualified']

/**
 * How long after send_time a lead can still receive the email that day. A cron outage
 * or a big backlog catches up inside this window; past it, the lead waits for the next
 * occurrence instead of getting mail in the evening or at night.
 */
export const SEND_WINDOW_MINUTES = 180

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] // ISO 1..7

export interface LocalNow {
  date: string     // YYYY-MM-DD
  minutes: number  // minutes since local midnight
  weekday: number  // ISO 1..7
  day: number      // day of month
  daysInMonth: number
}

const fmtCache = new Map<string, Intl.DateTimeFormat>()

/** Wall-clock parts of `now` in time zone `tz`. */
export function localNow(now: Date, tz: string): LocalNow {
  let fmt = fmtCache.get(tz)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
    })
    fmtCache.set(tz, fmt)
  }
  const p = Object.fromEntries(fmt.formatToParts(now).map(x => [x.type, x.value]))
  const y = Number(p.year), m = Number(p.month), d = Number(p.day)
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: (Number(p.hour) % 24) * 60 + Number(p.minute),
    weekday,
    day: d,
    daysInMonth: new Date(Date.UTC(y, m, 0)).getUTCDate(),
  }
}

/** "HH:MM[:SS]" → minutes since midnight. */
export function timeToMinutes(t: string): number {
  const [h, m] = (t || '00:00').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** YYYY-MM-DD + n days (pure calendar maths, no time zone involved). */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Is `now` inside this rule's send window, on a day the rule fires, in time zone `tz`? */
export function inSendWindow(rule: EmailAutomation, local: LocalNow): boolean {
  const start = timeToMinutes(rule.send_time)
  const end = Math.min(start + SEND_WINDOW_MINUTES, 24 * 60)
  if (local.minutes < start || local.minutes >= end) return false

  switch (rule.trigger_type) {
    case 'weekly':   return (rule.weekdays || []).includes(local.weekday)
    case 'monthly':  return local.day === Math.min(rule.month_day || 1, local.daysInMonth)
    case 'one_time': return local.date === rule.send_date
    case 'relative': return true // the due date is per lead — see relativeDueDate()
  }
}

/**
 * The lead-local date the next relative send is due, or null when the sequence is done.
 * `anchorDate` is the lead-local date of creation / entering the status; `lastSentDate`
 * the lead-local date of this rule's latest successful send since that anchor.
 */
export function relativeDueDate(
  rule: EmailAutomation,
  anchorDate: string,
  sentCount: number,
  lastSentDate: string | null,
): string | null {
  if (sentCount === 0 || !lastSentDate) return addDays(anchorDate, rule.delay_days ?? 0)
  if (!rule.repeat_every_days) return null
  return addDays(lastSentDate, rule.repeat_every_days)
}

// ── Human-readable summaries for the Settings UI ─────────────────────────────

export function formatTime(t: string): string {
  const mins = timeToMinutes(t)
  const h = Math.floor(mins / 60), m = mins % 60
  const suffix = h >= 12 ? 'PM' : 'AM'
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

export function describeSchedule(rule: EmailAutomation): string {
  const at = `at ${formatTime(rule.send_time)} lead's local time`
  switch (rule.trigger_type) {
    case 'relative': {
      const what = rule.anchor === 'status_changed'
        ? `the lead moves to “${rule.anchor_status}”`
        : 'the lead is created'
      const d = rule.delay_days ?? 0
      const first = d === 0 ? `Same day ${what}` : `${d} day${d === 1 ? '' : 's'} after ${what}`
      const rep = rule.repeat_every_days ? `, then every ${rule.repeat_every_days} day${rule.repeat_every_days === 1 ? '' : 's'}` : ''
      return `${first}${rep}, ${at}`
    }
    case 'weekly': {
      const days = [...(rule.weekdays || [])].sort().map(n => WEEKDAY_LABELS[n - 1])
      return `Every ${days.join(', ')} ${at}`
    }
    case 'monthly':
      return `Monthly on the ${ordinal(rule.month_day || 1)}${(rule.month_day || 0) > 28 ? ' (or last day)' : ''} ${at}`
    case 'one_time':
      return `Once on ${rule.send_date} ${at}`
  }
}
