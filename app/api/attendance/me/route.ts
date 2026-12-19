import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { readAttendanceSettings } from '@/lib/attendance'
import {
  AttendanceError, getAttendanceStatus, runAttendanceAction, type AttendanceAction,
} from '@/lib/attendance-server'

// The signed-in user's own attendance.
//   GET  → current status (clocked in?, on break?, today's totals, break allowances)
//   POST { action: 'clock_in' | 'clock_out' | 'break_start' | 'break_end' | 'ping', breakType? }
//        → { status, warning? }
// Writes go through the service client; the user can only ever act on their own row.

const ACTIONS: AttendanceAction[] = ['clock_in', 'clock_out', 'break_start', 'break_end', 'ping']

async function me() {
  const supabase = await createClient()
  const user = await getCurrentUser()
  if (!user) return null
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  return { id: user.id, role: (profile?.role as string | undefined) ?? null }
}

export async function GET() {
  const u = await me()
  if (!u) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const service = createServiceClient()
  const status = await getAttendanceStatus(service, u.id, u.role)
  return NextResponse.json({ status })
}

export async function POST(req: NextRequest) {
  const u = await me()
  if (!u) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const action = body?.action as AttendanceAction
  if (!ACTIONS.includes(action)) return NextResponse.json({ error: 'Unknown action' }, { status: 400 })

  const service  = createServiceClient()
  const settings = await readAttendanceSettings(service)
  try {
    const { warning } = await runAttendanceAction(
      service, u.id, u.role, action,
      { breakType: typeof body?.breakType === 'string' ? body.breakType : undefined },
      settings,
    )
    const status = await getAttendanceStatus(service, u.id, u.role, settings)
    return NextResponse.json({ status, warning })
  } catch (e) {
    if (e instanceof AttendanceError) return NextResponse.json({ error: e.message }, { status: e.status })
    console.error('Attendance action error:', e)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
