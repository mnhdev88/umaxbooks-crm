import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { attendanceDate, readAttendanceSettings } from '@/lib/attendance'
import {
  attendanceToCSV, buildAttendanceReport, loadPeople, resolveAttendanceRange,
} from '@/lib/attendance-report'

// Attendance live board + timesheet.
//   GET ?from=YYYY-MM-DD&to=YYYY-MM-DD[&user=<id>][&format=csv]
// Scope (same as the RLS on attendance_sessions):
//   admin          → everyone attendance applies to
//   sales_manager  → themselves + people whose manager_id is them
//   anyone else    → themselves only
// Reads go through the service client after the scope is fixed here.

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: me } = await supabase.from('profiles').select('id, full_name, role').eq('id', user.id).single()
  if (!me || me.role === 'client') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const service  = createServiceClient()
  const settings = await readAttendanceSettings(service)

  let profiles: { id: string; full_name: string | null; role: string | null }[]
  if (me.role === 'admin') {
    const { data } = await service.from('profiles').select('id, full_name, role').neq('role', 'client')
    profiles = data ?? []
  } else if (me.role === 'sales_manager') {
    const { data } = await service.from('profiles').select('id, full_name, role').eq('manager_id', user.id)
    profiles = [me, ...(data ?? []).filter(p => p.id !== me.id)]
  } else {
    profiles = [me]
  }

  const sp = req.nextUrl.searchParams
  let people = await loadPeople(service, settings, profiles)
  const only = sp.get('user')
  if (only) people = people.filter(p => p.id === only)

  const today = attendanceDate(new Date(), settings)
  const range = resolveAttendanceRange(sp.get('from'), sp.get('to'), today)

  try {
    const report = await buildAttendanceReport(service, settings, people, range)
    if (sp.get('format') === 'csv') {
      const who = only && people[0] ? `_${people[0].full_name.replace(/[^a-z0-9]+/gi, '-')}` : ''
      return new Response('﻿' + attendanceToCSV(report), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="attendance_${range.from}_${range.to}${who}.csv"`,
          'Cache-Control': 'no-store',
        },
      })
    }
    return NextResponse.json({
      report,
      scope: me.role === 'admin' ? 'all' : me.role === 'sales_manager' ? 'team' : 'self',
      me: me.id,
    })
  } catch (e) {
    console.error('Attendance report error:', e)
    return NextResponse.json({ error: 'Could not load attendance.' }, { status: 500 })
  }
}
