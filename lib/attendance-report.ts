// Attendance step 3: live board + timesheet (+ CSV).
//
// Builds one row per person per attendance day from attendance_sessions /
// attendance_breaks, applying each person's rules (lib/attendance.ts
// personRules). Days with no clock-in are filled in as Absent / Weekly off /
// Not in yet, so the timesheet shows gaps, not just the days people worked.
//
// Who can see whom is decided by the caller (app/api/attendance/report):
// admins everyone, sales managers their team (manager_id), others themselves.

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  attendanceDate, personRules, scheduledStart, weekday, WEEKDAYS,
  type AttendanceSettings, type PersonRules, type UserOverride,
} from '@/lib/attendance'
import type { BreakRow, SessionRow } from '@/lib/attendance-server'

export interface AttendancePerson {
  id:        string
  full_name: string
  role:      string
  rules:     PersonRules
}

export type DayStatus =
  | 'present'      // clocked in, day finished, hours met
  | 'short'        // clocked in, day finished, under required hours
  | 'in_progress'  // today, still clocked in
  | 'clocked_out'  // today, clocked out (may still come back)
  | 'not_in'       // today, not clocked in yet
  | 'absent'       // past working day, never clocked in
  | 'weekly_off'   // weekly off, never clocked in

export interface DayRow {
  user_id:        string
  work_date:      string
  status:         DayStatus
  /** First clock-in / last clock-out of the day (ISO). */
  first_in:       string | null
  last_out:       string | null
  sessions:       number
  worked_seconds: number
  break_seconds:  number
  breaks:         number
  /** Breaks over the day's allowance of their type, or longer than allowed. */
  over_breaks:    number
  idle_seconds:   number
  idle_count:     number
  late_minutes:   number
  required_hours: number
  weekly_off:     boolean
  auto_closed:    boolean
  outside_window: boolean
}

export type LiveState = 'working' | 'on_break' | 'clocked_out' | 'not_in' | 'weekly_off'

export interface LiveRow {
  user_id:        string
  state:          LiveState
  /** Clock-in of the open session, or start of the open break. */
  since:          string | null
  break_label:    string | null
  break_allowed:  number | null
  last_ping_at:   string | null
  worked_seconds: number
  required_hours: number
  late_minutes:   number
  /** Not in yet and past start time + grace. */
  overdue:        boolean
  scheduled_start: string | null
}

export interface PersonTotals {
  user_id:        string
  days_present:   number
  days_absent:    number
  days_late:      number
  days_short:     number
  worked_seconds: number
  break_seconds:  number
  idle_seconds:   number
  over_breaks:    number
}

export interface AttendanceReport {
  tz:       string
  today:    string
  now:      string
  from:     string
  to:       string
  people:   AttendancePerson[]
  days:     DayRow[]
  totals:   PersonTotals[]
  live:     LiveRow[]
}

const ms = (iso: string) => new Date(iso).getTime()

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const MAX_RANGE_DAYS = 93
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Valid, ordered, capped range; defaults to the last 7 attendance days. */
export function resolveAttendanceRange(from: string | null | undefined, to: string | null | undefined, today: string) {
  let t = to && DATE.test(to) ? to : today
  let f = from && DATE.test(from) ? from : addDays(t, -6)
  if (f > t) [f, t] = [t, f]
  if (addDays(f, MAX_RANGE_DAYS - 1) < t) f = addDays(t, -(MAX_RANGE_DAYS - 1))
  return { from: f, to: t }
}

/** Supabase returns at most 1000 rows a request; page through. */
async function fetchAll<T>(build: (lo: number, hi: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  const PAGE = 1000
  for (let lo = 0; ; lo += PAGE) {
    const { data, error } = await build(lo, lo + PAGE - 1)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < PAGE) break
  }
  return out
}

/** People (already scoped by the caller) with their effective rules; only those attendance applies to. */
export async function loadPeople(
  service: SupabaseClient, settings: AttendanceSettings,
  profiles: { id: string; full_name: string | null; role: string | null }[],
): Promise<AttendancePerson[]> {
  if (!profiles.length) return []
  const { data } = await service
    .from('attendance_user_settings')
    .select('user_id, enabled, start_time, required_hours, weekly_off')
    .in('user_id', profiles.map(p => p.id))
  const byId = new Map<string, UserOverride>()
  for (const r of (data ?? []) as UserOverride[]) {
    byId.set(r.user_id, { ...r, required_hours: r.required_hours === null ? null : Number(r.required_hours) })
  }
  return profiles
    .filter(p => p.role !== 'client')
    .map(p => ({
      id: p.id, full_name: p.full_name || 'Unnamed', role: p.role ?? '',
      rules: personRules(settings, p.role, byId.get(p.id)),
    }))
    .filter(p => p.rules.enabled)
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
}

export async function buildAttendanceReport(
  service: SupabaseClient, settings: AttendanceSettings, people: AttendancePerson[],
  range: { from: string; to: string }, now = new Date(),
): Promise<AttendanceReport> {
  const today = attendanceDate(now, settings)
  const nowMs = now.getTime()
  const ids = people.map(p => p.id)
  // Always include today so the live board has data whatever range is picked.
  const qFrom = range.from < today ? range.from : today
  const qTo   = range.to > today ? range.to : today

  const [sessions, breaks] = ids.length
    ? await Promise.all([
        fetchAll<SessionRow>((lo, hi) => service.from('attendance_sessions').select('*')
          .in('user_id', ids).gte('work_date', qFrom).lte('work_date', qTo)
          .order('clock_in').range(lo, hi)),
        fetchAll<BreakRow>((lo, hi) => service.from('attendance_breaks').select('*')
          .in('user_id', ids).gte('work_date', qFrom).lte('work_date', qTo)
          .order('started_at').range(lo, hi)),
      ])
    : [[], []]

  const key = (u: string, d: string) => `${u}|${d}`
  const sessBy = new Map<string, SessionRow[]>()
  for (const s of sessions) { const k = key(s.user_id, s.work_date); (sessBy.get(k) ?? sessBy.set(k, []).get(k)!).push(s) }
  const brBy = new Map<string, BreakRow[]>()
  for (const b of breaks) { const k = key(b.user_id, b.work_date); (brBy.get(k) ?? brBy.set(k, []).get(k)!).push(b) }

  function dayRow(p: AttendancePerson, date: string): DayRow | null {
    const ss = sessBy.get(key(p.id, date)) ?? []
    const bs = brBy.get(key(p.id, date)) ?? []
    const off = p.rules.weekly_off.includes(weekday(date))
    if (!ss.length) {
      if (date > today) return null
      return {
        user_id: p.id, work_date: date,
        status: off ? 'weekly_off' : date === today ? 'not_in' : 'absent',
        first_in: null, last_out: null, sessions: 0, worked_seconds: 0, break_seconds: 0, breaks: 0,
        over_breaks: 0, idle_seconds: 0, idle_count: 0, late_minutes: 0,
        required_hours: p.rules.required_hours, weekly_off: off, auto_closed: false, outside_window: false,
      }
    }
    let total = 0, idle = 0, idleCount = 0
    let open = false, auto = false, outside = false
    let lastOut: string | null = null
    for (const s of ss) {
      total += Math.max(0, (s.clock_out ? ms(s.clock_out) : nowMs) - ms(s.clock_in))
      idle += s.idle_seconds
      idleCount += s.idle_count
      if (!s.clock_out) open = true
      else if (!lastOut || s.clock_out > lastOut) lastOut = s.clock_out
      auto ||= s.auto_closed
      outside ||= s.outside_window
    }
    let onBreak = 0, over = 0
    for (const b of bs) {
      const dur = Math.max(0, (b.ended_at ? ms(b.ended_at) : nowMs) - ms(b.started_at))
      onBreak += dur
      if (b.over_count || dur > b.allowed_minutes * 60_000) over++
    }
    const worked = Math.round(Math.max(0, total - onBreak) / 1000)
    const first = ss[0]
    return {
      user_id: p.id, work_date: date,
      status: open ? 'in_progress'
        : date >= today ? 'clocked_out'
        : worked < p.rules.required_hours * 3600 ? 'short' : 'present',
      first_in: first.clock_in,
      last_out: open ? null : lastOut,
      sessions: ss.length,
      worked_seconds: worked,
      break_seconds: Math.round(onBreak / 1000),
      breaks: bs.length,
      over_breaks: over,
      idle_seconds: idle,
      idle_count: idleCount,
      late_minutes: first.late_minutes ?? 0,
      required_hours: p.rules.required_hours,
      weekly_off: off,
      auto_closed: auto,
      outside_window: outside,
    }
  }

  const days: DayRow[] = []
  const totals: PersonTotals[] = []
  for (const p of people) {
    const t: PersonTotals = {
      user_id: p.id, days_present: 0, days_absent: 0, days_late: 0, days_short: 0,
      worked_seconds: 0, break_seconds: 0, idle_seconds: 0, over_breaks: 0,
    }
    for (let d = range.to; d >= range.from; d = addDays(d, -1)) {
      const r = dayRow(p, d)
      if (!r) continue
      days.push(r)
      if (r.sessions) t.days_present++
      if (r.status === 'absent') t.days_absent++
      if (r.late_minutes > 0) t.days_late++
      if (r.status === 'short') t.days_short++
      t.worked_seconds += r.worked_seconds
      t.break_seconds  += r.break_seconds
      t.idle_seconds   += r.idle_seconds
      t.over_breaks    += r.over_breaks
    }
    totals.push(t)
  }

  const live: LiveRow[] = people.map(p => {
    const ss = sessBy.get(key(p.id, today)) ?? []
    // An open session from an earlier day (forgotten clock-out) still counts as working.
    const openSess = sessions.find(s => s.user_id === p.id && !s.clock_out) ?? null
    const openBreak = breaks.find(b => b.user_id === p.id && !b.ended_at) ?? null
    const row = dayRow(p, openSess?.work_date ?? today)
    const off = p.rules.weekly_off.includes(weekday(today))
    const sched = scheduledStart(today, p.rules.start_time, settings)
    const state: LiveState = openSess
      ? openBreak ? 'on_break' : 'working'
      : ss.length ? 'clocked_out' : off ? 'weekly_off' : 'not_in'
    return {
      user_id: p.id,
      state,
      since: openBreak?.started_at ?? openSess?.clock_in ?? null,
      break_label: openBreak?.break_label ?? null,
      break_allowed: openBreak?.allowed_minutes ?? null,
      last_ping_at: openSess?.last_ping_at ?? null,
      worked_seconds: row?.worked_seconds ?? 0,
      required_hours: p.rules.required_hours,
      late_minutes: row?.late_minutes ?? 0,
      overdue: state === 'not_in' && nowMs > sched.getTime() + settings.grace_minutes * 60_000,
      scheduled_start: sched.toISOString(),
    }
  })

  return { tz: settings.tz, today, now: now.toISOString(), from: range.from, to: range.to, people, days, totals, live }
}

// ---------------------------------------------------------------------------
// Display + CSV
// ---------------------------------------------------------------------------

export const STATUS_LABEL: Record<DayStatus, string> = {
  present:     'Present',
  short:       'Short hours',
  in_progress: 'Working',
  clocked_out: 'Clocked out',
  not_in:      'Not in yet',
  absent:      'Absent',
  weekly_off:  'Weekly off',
}

export function fmtTime(iso: string | null, tz: string): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
}

const hrs = (sec: number) => (sec / 3600).toFixed(2)

function csvCell(v: string | number): string {
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function attendanceToCSV(r: AttendanceReport): string {
  const name = new Map(r.people.map(p => [p.id, p]))
  const head = [
    'Name', 'Role', 'Date', 'Day', 'Status', 'First in', 'Last out', 'Worked (h)', 'Required (h)',
    'Break (min)', 'Breaks', 'Over-limit breaks', 'Idle (min)', 'Late (min)', 'Auto closed', 'Outside window',
  ]
  const lines = [head.join(',')]
  const rows = [...r.days].sort((a, b) =>
    (name.get(a.user_id)?.full_name ?? '').localeCompare(name.get(b.user_id)?.full_name ?? '') || a.work_date.localeCompare(b.work_date))
  for (const d of rows) {
    const p = name.get(d.user_id)
    lines.push([
      p?.full_name ?? '', p?.role ?? '', d.work_date, WEEKDAYS[weekday(d.work_date)], STATUS_LABEL[d.status],
      fmtTime(d.first_in, r.tz), fmtTime(d.last_out, r.tz),
      d.sessions ? hrs(d.worked_seconds) : '', d.required_hours,
      d.sessions ? Math.round(d.break_seconds / 60) : '', d.breaks || '', d.over_breaks || '',
      d.sessions ? Math.round(d.idle_seconds / 60) : '', d.late_minutes || '',
      d.auto_closed ? 'Yes' : '', d.outside_window ? 'Yes' : '',
    ].map(csvCell).join(','))
  }
  return lines.join('\r\n') + '\r\n'
}
