import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { sanitizeOverride, type UserOverride } from '@/lib/attendance'

// Per-person attendance overrides (attendance_user_settings), admins only.
//   GET  → { overrides: UserOverride[] }
//   POST { overrides: UserOverride[] } → saves those rows. A row with every
//        field empty is stored as all-NULL, i.e. "use the company defaults".

async function requireAdmin() {
  const supabase = await createClient()
  const user = await getCurrentUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { user }
}

function normalize(rows: Record<string, unknown>[]): UserOverride[] {
  return rows.map(r => ({
    user_id:        r.user_id as string,
    enabled:        typeof r.enabled === 'boolean' ? r.enabled : null,
    start_time:     (r.start_time as string | null) ?? null,
    required_hours: r.required_hours === null || r.required_hours === undefined ? null : Number(r.required_hours),
    weekly_off:     Array.isArray(r.weekly_off) ? (r.weekly_off as number[]) : null,
  }))
}

export async function GET() {
  const auth = await requireAdmin()
  if ('error' in auth) return auth.error
  const { data, error } = await createServiceClient()
    .from('attendance_user_settings')
    .select('user_id, enabled, start_time, required_hours, weekly_off')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ overrides: normalize(data ?? []) })
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin()
  if ('error' in auth) return auth.error

  const body = await req.json().catch(() => null)
  if (!Array.isArray(body?.overrides) || body.overrides.length > 500) {
    return NextResponse.json({ error: 'Expected a list of overrides.' }, { status: 400 })
  }
  const rows: UserOverride[] = []
  for (const raw of body.overrides) {
    const o = sanitizeOverride(raw)
    if (!o) return NextResponse.json({ error: 'Invalid person in the list.' }, { status: 400 })
    rows.push(o)
  }
  if (!rows.length) return NextResponse.json({ overrides: [] })

  const service = createServiceClient()
  // Only staff profiles: never let a client account be enrolled.
  const { data: people } = await service.from('profiles').select('id, role').in('id', rows.map(r => r.user_id))
  const ok = new Set((people ?? []).filter(p => p.role !== 'client').map(p => p.id))
  if (rows.some(r => !ok.has(r.user_id))) {
    return NextResponse.json({ error: 'Unknown or non-staff person in the list.' }, { status: 400 })
  }

  const now = new Date().toISOString()
  const { error } = await service
    .from('attendance_user_settings')
    .upsert(rows.map(r => ({ ...r, updated_by: auth.user.id, updated_at: now })), { onConflict: 'user_id' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const { data } = await service
    .from('attendance_user_settings').select('user_id, enabled, start_time, required_hours, weekly_off')
  return NextResponse.json({ overrides: normalize(data ?? []) })
}
