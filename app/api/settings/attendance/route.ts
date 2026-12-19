import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import {
  ATTENDANCE_DEFAULTS, ATTENDANCE_ROLE_OPTIONS, ATTENDANCE_SETTINGS_KEY,
  readAttendanceSettings, sanitizeAttendanceSettings, sanitizeBreakTypes,
} from '@/lib/attendance'

// Company-wide attendance rules (app_settings.attendance_settings), edited by
// admins in Settings → Team. POST { reset: true } goes back to the defaults.

async function requireAdmin() {
  const supabase = await createClient()
  const user = await getCurrentUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { user }
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/

export async function GET() {
  const auth = await requireAdmin()
  if ('error' in auth) return auth.error
  return NextResponse.json({ settings: await readAttendanceSettings(createServiceClient()) })
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin()
  if ('error' in auth) return auth.error

  const body = await req.json().catch(() => null)
  const service = createServiceClient()

  if (body?.reset === true) {
    const { error } = await service.from('app_settings').delete().eq('key', ATTENDANCE_SETTINGS_KEY)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ settings: ATTENDANCE_DEFAULTS })
  }

  const r = body?.settings
  if (!r || typeof r !== 'object' || Array.isArray(r)) {
    return NextResponse.json({ error: 'Expected a settings object.' }, { status: 400 })
  }

  // Tell the admin what's wrong rather than silently using a default.
  const bad = (msg: string) => NextResponse.json({ error: msg }, { status: 400 })
  for (const [k, label] of [['window_start', 'Window start'], ['window_end', 'Window end'], ['default_start', 'Default start time']] as const) {
    if (typeof r[k] !== 'string' || !HHMM.test(r[k])) return bad(`${label} must be a time like 17:00.`)
  }
  if (r.window_start === r.window_end) return bad('The window start and end cannot be the same.')
  const hours = Number(r.required_hours)
  if (!Number.isFinite(hours) || hours < 1 || hours > 16) return bad('Required hours must be between 1 and 16.')
  const grace = Number(r.grace_minutes)
  if (!Number.isInteger(grace) || grace < 0 || grace > 120) return bad('Late grace must be 0–120 minutes.')
  const idle = Number(r.idle_minutes)
  if (!Number.isInteger(idle) || idle < 5 || idle > 240) return bad('Idle threshold must be 5–240 minutes.')
  if (typeof r.tz !== 'string') return bad('Pick a timezone.')
  try { new Intl.DateTimeFormat('en-US', { timeZone: r.tz }) } catch { return bad('Unknown timezone.') }
  const known = ATTENDANCE_ROLE_OPTIONS.map(o => o.role)
  if (!Array.isArray(r.roles) || r.roles.some((x: unknown) => typeof x !== 'string' || !known.includes(x))) {
    return bad('Unknown role in the list.')
  }
  const breaks = sanitizeBreakTypes(r.break_types)
  if (!breaks) return bad('Break types are missing.')
  if (Array.isArray(r.break_types) && breaks.length !== r.break_types.length) {
    return bad('Every break type needs a name.')
  }

  const settings = sanitizeAttendanceSettings({ ...r, required_hours: hours, grace_minutes: grace, idle_minutes: idle })
  const { error } = await service
    .from('app_settings')
    .upsert({ key: ATTENDANCE_SETTINGS_KEY, value: JSON.stringify(settings) }, { onConflict: 'key' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ settings })
}
