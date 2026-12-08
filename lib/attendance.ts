// Attendance: clock in/out and breaks for staff (sales agents, sales managers,
// developers, SEO agents).
//
// Rules (agreed 2026-12-08):
//   - 5 PM–8 AM IST is the working *window*. Each person works a fixed number of
//     hours inside it (default 9, breaks excluded).
//   - The attendance day is the IST date the shift starts on, so a night shift
//     that crosses midnight stays one day. Saturday and Sunday are weekly offs.
//   - Breaks have admin-set types and limits; going over warns and is recorded,
//     it never blocks. Calls are blocked while on break.
//
// Settings live in app_settings.attendance_settings (JSON text); anything
// missing falls back to ATTENDANCE_DEFAULTS.

import type { SupabaseClient } from '@supabase/supabase-js'
import { localToUTC } from '@/lib/timezone'

export interface BreakType {
  key:       string
  label:     string
  /** Breaks of this type allowed per attendance day. */
  max_count: number
  /** Minutes allowed per break. */
  minutes:   number
}

export interface AttendanceSettings {
  /** Roles that clock in. Everyone else never sees the attendance controls. */
  roles:          string[]
  tz:             string
  /** HH:MM, local to tz. The window may cross midnight (end < start). */
  window_start:   string
  window_end:     string
  required_hours: number
  /** Scheduled start for anyone without their own; late after this + grace. */
  default_start:  string
  grace_minutes:  number
  /** No heartbeat for this long while clocked in counts as idle. */
  idle_minutes:   number
  /** 0 = Sunday … 6 = Saturday, of the attendance day. */
  weekly_off:     number[]
  break_types:    BreakType[]
}

export const ATTENDANCE_SETTINGS_KEY = 'attendance_settings'

export const ATTENDANCE_DEFAULTS: AttendanceSettings = {
  roles:          ['sales_agent', 'sales_manager', 'developer', 'seo_agent'],
  tz:             'Asia/Kolkata',
  window_start:   '17:00',
  window_end:     '08:00',
  required_hours: 9,
  default_start:  '17:00',
  grace_minutes:  10,
  idle_minutes:   15,
  weekly_off:     [6, 0],
  break_types: [
    { key: 'lunch',    label: 'Lunch',    max_count: 1, minutes: 30 },
    { key: 'short',    label: 'Short',    max_count: 2, minutes: 15 },
    { key: 'personal', label: 'Personal', max_count: 1, minutes: 10 },
  ],
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/

function hhmm(v: unknown, def: string): string {
  return typeof v === 'string' && HHMM.test(v) ? v : def
}

function num(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) && n >= min && n <= max ? n : def
}

export function sanitizeBreakTypes(v: unknown): BreakType[] | null {
  if (!Array.isArray(v)) return null
  const out: BreakType[] = []
  const seen = new Set<string>()
  for (const e of v) {
    if (!e || typeof e !== 'object') continue
    const r = e as Record<string, unknown>
    const label = typeof r.label === 'string' ? r.label.trim().slice(0, 40) : ''
    if (!label) continue
    let key = typeof r.key === 'string' && /^[a-z0-9_]{1,30}$/.test(r.key)
      ? r.key
      : label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'break'
    while (seen.has(key)) key = `${key}_`.slice(0, 30)
    seen.add(key)
    out.push({
      key, label,
      max_count: Math.round(num(r.max_count, 1, 0, 20)),
      minutes:   Math.round(num(r.minutes, 15, 1, 240)),
    })
    if (out.length === 10) break
  }
  return out
}

/** Accepts an object or JSON text; returns complete settings. */
export function sanitizeAttendanceSettings(value: unknown): AttendanceSettings {
  let raw: unknown = value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { raw = null }
  }
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  const D = ATTENDANCE_DEFAULTS
  const tz = typeof r.tz === 'string' && isValidTz(r.tz) ? r.tz : D.tz
  return {
    roles: Array.isArray(r.roles)
      ? r.roles.filter((x): x is string => typeof x === 'string' && /^[a-z_]{1,30}$/.test(x) && x !== 'client')
      : [...D.roles],
    tz,
    window_start:   hhmm(r.window_start, D.window_start),
    window_end:     hhmm(r.window_end, D.window_end),
    required_hours: num(r.required_hours, D.required_hours, 1, 16),
    default_start:  hhmm(r.default_start, D.default_start),
    grace_minutes:  Math.round(num(r.grace_minutes, D.grace_minutes, 0, 120)),
    idle_minutes:   Math.round(num(r.idle_minutes, D.idle_minutes, 5, 240)),
    weekly_off: Array.isArray(r.weekly_off)
      ? [...new Set(r.weekly_off.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6))]
      : [...D.weekly_off],
    break_types: sanitizeBreakTypes(r.break_types) ?? D.break_types.map(b => ({ ...b })),
  }
}

function isValidTz(tz: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true } catch { return false }
}

/** Reads the settings with any Supabase client (service client on the server). */
export async function readAttendanceSettings(client: SupabaseClient): Promise<AttendanceSettings> {
  const { data } = await client.from('app_settings').select('value').eq('key', ATTENDANCE_SETTINGS_KEY).maybeSingle()
  return sanitizeAttendanceSettings(data?.value ?? null)
}

// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------

const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }

/** Local date (YYYY-MM-DD) and minutes since local midnight of `at` in `tz`. */
export function localParts(at: Date, tz: string): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at)
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/**
 * The attendance day a moment belongs to. For a window that crosses midnight
 * (17:00–08:00), anything before the midpoint of the off-hours gap (12:30)
 * belongs to the shift that started the previous evening.
 */
export function attendanceDate(at: Date, s: Pick<AttendanceSettings, 'tz' | 'window_start' | 'window_end'>): string {
  const { date, minutes } = localParts(at, s.tz)
  const start = toMin(s.window_start)
  const end   = toMin(s.window_end)
  if (end >= start) return date                 // same-day window, e.g. 09:00–18:00
  const cutoff = end + (start - end) / 2
  return minutes < cutoff ? addDays(date, -1) : date
}

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD date. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

/** Whether `at` falls inside the working window. */
export function inWindow(at: Date, s: Pick<AttendanceSettings, 'tz' | 'window_start' | 'window_end'>): boolean {
  const { minutes } = localParts(at, s.tz)
  const start = toMin(s.window_start)
  const end   = toMin(s.window_end)
  return end >= start ? minutes >= start && minutes < end : minutes >= start || minutes < end
}

/** "1h 05m" / "12m" / "45s". */
export function fmtDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m) return `${m}m`
  return `${s % 60}s`
}

/** "12:05" countdown/up clock. */
export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Per-person overrides (attendance_user_settings). null = company default.
// ---------------------------------------------------------------------------

export interface UserOverride {
  user_id:        string
  /** true/false forces attendance on/off; null follows the role list. */
  enabled:        boolean | null
  start_time:     string | null
  required_hours: number | null
  weekly_off:     number[] | null
}

/** Roles shown in Settings (who can be ticked to clock in). */
export const ATTENDANCE_ROLE_OPTIONS: { role: string; label: string }[] = [
  { role: 'sales_agent',   label: 'Sales agent' },
  { role: 'sales_manager', label: 'Sales manager' },
  { role: 'developer',     label: 'Developer' },
  { role: 'seo_agent',     label: 'SEO agent' },
  { role: 'agent',         label: 'Agent' },
  { role: 'admin',         label: 'Admin' },
]

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** Cleans one override row from a request; returns null when the id is bad. */
export function sanitizeOverride(v: unknown): UserOverride | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  if (typeof r.user_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(r.user_id)) return null
  const hours = r.required_hours === null || r.required_hours === '' || r.required_hours === undefined
    ? null : Number(r.required_hours)
  return {
    user_id:        r.user_id,
    enabled:        typeof r.enabled === 'boolean' ? r.enabled : null,
    start_time:     typeof r.start_time === 'string' && HHMM.test(r.start_time) ? r.start_time : null,
    required_hours: hours !== null && Number.isFinite(hours) && hours >= 1 && hours <= 16 ? Math.round(hours * 4) / 4 : null,
    weekly_off:     Array.isArray(r.weekly_off)
      ? [...new Set(r.weekly_off.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6))].sort()
      : null,
  }
}

export interface PersonRules {
  enabled:        boolean
  start_time:     string
  required_hours: number
  weekly_off:     number[]
}

/** Company settings + the person's role and override → the rules that apply to them. */
export function personRules(s: AttendanceSettings, role: string | null | undefined, o?: Partial<UserOverride> | null): PersonRules {
  return {
    enabled:        typeof o?.enabled === 'boolean' ? o.enabled : !!role && s.roles.includes(role),
    start_time:     o?.start_time || s.default_start,
    required_hours: typeof o?.required_hours === 'number' ? Number(o.required_hours) : s.required_hours,
    weekly_off:     Array.isArray(o?.weekly_off) ? o.weekly_off : s.weekly_off,
  }
}

/**
 * The moment a person's shift is scheduled to start on an attendance day. A
 * start time after midnight in a window that crosses midnight (e.g. 01:00 in
 * 17:00–08:00) falls on the next calendar day.
 */
export function scheduledStart(workDate: string, startTime: string, s: Pick<AttendanceSettings, 'tz' | 'window_start' | 'window_end'>): Date {
  const crosses = toMin(s.window_end) < toMin(s.window_start)
  const date = crosses && toMin(startTime) < toMin(s.window_start) ? addDays(workDate, 1) : workDate
  return new Date(localToUTC(`${date}T${startTime}`, s.tz))
}
