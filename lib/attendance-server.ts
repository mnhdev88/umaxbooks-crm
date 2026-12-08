// Server side of attendance: status, clock in/out, breaks and the idle ping.
// Always called with the service client, after the route has authenticated the
// user. See lib/attendance.ts for the rules and supabase/migrations/129_attendance.sql.

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  attendanceDate, inWindow, personRules, readAttendanceSettings, scheduledStart, weekday,
  type AttendanceSettings, type BreakType, type PersonRules, type UserOverride,
} from '@/lib/attendance'

export interface SessionRow {
  id: string
  user_id: string
  work_date: string
  clock_in: string
  clock_out: string | null
  outside_window: boolean
  last_ping_at: string
  idle_seconds: number
  idle_count: number
  auto_closed: boolean
  scheduled_start: string | null
  late_minutes: number | null
}

export interface BreakRow {
  id: string
  session_id: string
  user_id: string
  work_date: string
  break_type: string
  break_label: string
  allowed_minutes: number
  over_count: boolean
  started_at: string
  ended_at: string | null
}

export interface AttendanceStatus {
  enabled:          boolean
  /** Server time, so the browser can correct for a wrong local clock. */
  now:              string
  work_date:        string
  session:          Pick<SessionRow, 'id' | 'clock_in' | 'work_date' | 'outside_window'> | null
  open_break:       Pick<BreakRow, 'id' | 'break_type' | 'break_label' | 'allowed_minutes' | 'started_at' | 'over_count'> | null
  /** Worked today (all sessions of work_date), breaks excluded, up to `now`. */
  worked_seconds:   number
  break_seconds:    number
  idle_seconds:     number
  breaks_used:      Record<string, number>
  break_types:      BreakType[]
  required_hours:   number
  weekly_off:       boolean
  in_window:        boolean
  /** Minutes late on the day's first clock-in (0 = on time); null if not stamped. */
  late_minutes:     number | null
  scheduled_start:  string | null
  start_time:       string
  clocked_out_today: boolean
}

const ms = (iso: string) => new Date(iso).getTime()

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart))
}

/** The person's own override row, if any. */
export async function readOverride(service: SupabaseClient, userId: string): Promise<UserOverride | null> {
  const { data } = await service.from('attendance_user_settings').select('*').eq('user_id', userId).maybeSingle()
  if (!data) return null
  return { ...(data as UserOverride), required_hours: data.required_hours === null ? null : Number(data.required_hours) }
}

export async function rulesFor(
  service: SupabaseClient, userId: string, role: string | null | undefined, s: AttendanceSettings,
): Promise<PersonRules> {
  return personRules(s, role, await readOverride(service, userId))
}

/** Open break for a user, or null. Used by the call routes to block calls on break. */
export async function openBreakFor(service: SupabaseClient, userId: string): Promise<BreakRow | null> {
  const { data } = await service
    .from('attendance_breaks').select('*').eq('user_id', userId).is('ended_at', null).maybeSingle()
  return (data as BreakRow | null) ?? null
}

export async function getAttendanceStatus(
  service: SupabaseClient, userId: string, role: string | null | undefined, settings?: AttendanceSettings,
): Promise<AttendanceStatus> {
  const s = settings ?? await readAttendanceSettings(service)
  const rules = await rulesFor(service, userId, role, s)
  const now = new Date()
  const nowMs = now.getTime()

  const { data: open } = await service
    .from('attendance_sessions').select('*').eq('user_id', userId).is('clock_out', null).maybeSingle()
  const session = open as SessionRow | null
  const workDate = session?.work_date ?? attendanceDate(now, s)

  const [{ data: sessData }, { data: brData }] = await Promise.all([
    service.from('attendance_sessions').select('*').eq('user_id', userId).eq('work_date', workDate),
    service.from('attendance_breaks').select('*').eq('user_id', userId).eq('work_date', workDate),
  ])
  const sessions = (sessData ?? []) as SessionRow[]
  const breaks   = (brData ?? []) as BreakRow[]

  let total = 0
  let idle = 0
  for (const x of sessions) {
    total += Math.max(0, (x.clock_out ? ms(x.clock_out) : nowMs) - ms(x.clock_in))
    idle += x.idle_seconds
  }
  let onBreak = 0
  const used: Record<string, number> = {}
  for (const b of breaks) {
    onBreak += Math.max(0, (b.ended_at ? ms(b.ended_at) : nowMs) - ms(b.started_at))
    used[b.break_type] = (used[b.break_type] ?? 0) + 1
  }
  const openBreak = breaks.find(b => !b.ended_at) ?? null
  const first = [...sessions].sort((a, b) => ms(a.clock_in) - ms(b.clock_in))[0]

  return {
    enabled:  rules.enabled,
    now:      now.toISOString(),
    work_date: workDate,
    session:  session ? { id: session.id, clock_in: session.clock_in, work_date: session.work_date, outside_window: session.outside_window } : null,
    open_break: openBreak ? {
      id: openBreak.id, break_type: openBreak.break_type, break_label: openBreak.break_label,
      allowed_minutes: openBreak.allowed_minutes, started_at: openBreak.started_at, over_count: openBreak.over_count,
    } : null,
    worked_seconds: Math.round(Math.max(0, total - onBreak) / 1000),
    break_seconds:  Math.round(onBreak / 1000),
    idle_seconds:   idle,
    breaks_used:    used,
    break_types:    s.break_types,
    required_hours: rules.required_hours,
    weekly_off:     rules.weekly_off.includes(weekday(workDate)),
    in_window:      inWindow(now, s),
    late_minutes:   first?.late_minutes ?? null,
    scheduled_start: first?.scheduled_start ?? null,
    start_time:     rules.start_time,
    clocked_out_today: !session && sessions.length > 0,
  }
}

/**
 * Idle accounting for an open session: the time since the last ping, minus any
 * break time inside it, counts as idle when it is longer than the setting.
 * The update is conditional on last_ping_at so two tabs pinging at once can't
 * count the same gap twice.
 */
export async function applyPing(
  service: SupabaseClient, session: SessionRow, settings: AttendanceSettings, at = new Date(),
): Promise<void> {
  const from = ms(session.last_ping_at)
  const to   = at.getTime()
  if (to <= from) return

  const { data: brData } = await service
    .from('attendance_breaks').select('started_at, ended_at').eq('session_id', session.id)
  let gap = to - from
  for (const b of (brData ?? []) as Pick<BreakRow, 'started_at' | 'ended_at'>[]) {
    gap -= overlap(from, to, ms(b.started_at), b.ended_at ? ms(b.ended_at) : to)
  }
  const isIdle = gap > settings.idle_minutes * 60_000

  await service
    .from('attendance_sessions')
    .update({
      last_ping_at: at.toISOString(),
      updated_at:   at.toISOString(),
      ...(isIdle ? { idle_seconds: session.idle_seconds + Math.round(gap / 1000), idle_count: session.idle_count + 1 } : {}),
    })
    .eq('id', session.id)
    .eq('last_ping_at', session.last_ping_at)
}

export type AttendanceAction = 'clock_in' | 'clock_out' | 'break_start' | 'break_end' | 'ping'

export class AttendanceError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

/** Runs one action. Returns a warning to show the user, if any. */
export async function runAttendanceAction(
  service: SupabaseClient, userId: string, role: string | null | undefined,
  action: AttendanceAction, opts: { breakType?: string }, settings: AttendanceSettings,
): Promise<{ warning?: string }> {
  const rules = await rulesFor(service, userId, role, settings)
  if (!rules.enabled) throw new AttendanceError('Attendance is not enabled for you.', 403)
  const now = new Date()
  const nowIso = now.toISOString()

  const { data: open } = await service
    .from('attendance_sessions').select('*').eq('user_id', userId).is('clock_out', null).maybeSingle()
  const session = open as SessionRow | null

  switch (action) {
    case 'clock_in': {
      if (session) return {}
      const outside  = !inWindow(now, settings)
      const workDate = attendanceDate(now, settings)

      // Late marking, on the day's first clock-in only (and not on a weekly off).
      const { count: earlier } = await service
        .from('attendance_sessions').select('id', { count: 'exact', head: true })
        .eq('user_id', userId).eq('work_date', workDate)
      let late: { scheduled_start: string; late_minutes: number } | null = null
      if (!earlier && !rules.weekly_off.includes(weekday(workDate))) {
        const sched = scheduledStart(workDate, rules.start_time, settings)
        const after = Math.floor((now.getTime() - sched.getTime()) / 60_000)
        late = { scheduled_start: sched.toISOString(), late_minutes: after > settings.grace_minutes ? after : 0 }
      }

      const { error } = await service.from('attendance_sessions').insert({
        user_id: userId, work_date: workDate, clock_in: nowIso,
        last_ping_at: nowIso, outside_window: outside, ...(late ?? {}),
      })
      // 23505: another tab clocked in at the same moment; that's fine.
      if (error && error.code !== '23505') throw new AttendanceError(error.message, 500)
      const warnings = [
        late?.late_minutes ? `You are ${fmtLate(late.late_minutes)} late (start time ${rules.start_time}).` : '',
        outside ? 'You clocked in outside the working window. It has been recorded.' : '',
      ].filter(Boolean)
      return warnings.length ? { warning: warnings.join(' ') } : {}
    }

    case 'clock_out': {
      if (!session) return {}
      await service.from('attendance_breaks').update({ ended_at: nowIso }).eq('user_id', userId).is('ended_at', null)
      await applyPing(service, session, settings, now)
      const { error } = await service
        .from('attendance_sessions').update({ clock_out: nowIso, updated_at: nowIso })
        .eq('id', session.id).is('clock_out', null)
      if (error) throw new AttendanceError(error.message, 500)
      return {}
    }

    case 'break_start': {
      if (!session) throw new AttendanceError('Clock in before taking a break.')
      const type = settings.break_types.find(b => b.key === opts.breakType)
      if (!type) throw new AttendanceError('Unknown break type.')
      const { count } = await service
        .from('attendance_breaks').select('id', { count: 'exact', head: true })
        .eq('user_id', userId).eq('work_date', session.work_date).eq('break_type', type.key)
      const over = (count ?? 0) >= type.max_count
      const { error } = await service.from('attendance_breaks').insert({
        session_id: session.id, user_id: userId, work_date: session.work_date,
        break_type: type.key, break_label: type.label, allowed_minutes: type.minutes,
        over_count: over, started_at: nowIso,
      })
      if (error?.code === '23505') throw new AttendanceError('You are already on a break.')
      if (error) throw new AttendanceError(error.message, 500)
      return over
        ? { warning: `You have used all ${type.max_count} ${type.label.toLowerCase()} break${type.max_count === 1 ? '' : 's'} for today. This one is recorded as extra.` }
        : {}
    }

    case 'break_end': {
      const { error } = await service
        .from('attendance_breaks').update({ ended_at: nowIso }).eq('user_id', userId).is('ended_at', null)
      if (error) throw new AttendanceError(error.message, 500)
      return {}
    }

    case 'ping': {
      if (session) await applyPing(service, session, settings, now)
      return {}
    }
  }
}

function fmtLate(min: number): string {
  const h = Math.floor(min / 60)
  return h ? `${h}h ${min % 60}m` : `${min} min`
}
