import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { AUTOMATION_PROVIDER_TYPES, CLOSED_STATUSES, type EmailAutomation } from '@/lib/email-automations'

// Admin-only CRUD for email automations (migration 119). The tables have RLS on and
// no policies, so every read/write goes through the service client after the role check.

async function requireAdmin() {
  const supabase = await createClient()
  const user = await getCurrentUser()
  if (!user) return { user: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return { user: null, error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { user, error: null }
}

const intOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.parseInt(String(v), 10))

/** Validate a form body into a row. Returns an error message on bad input. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- untrusted JSON body, validated field by field
function toRow(b: any): { row?: Record<string, unknown>; error?: string } {
  const name = String(b?.name ?? '').trim()
  if (!name) return { error: 'Give the automation a name.' }
  if (!b?.template_id) return { error: 'Pick an email template.' }

  const type = b.trigger_type
  if (!['relative', 'weekly', 'monthly', 'one_time'].includes(type)) return { error: 'Pick when it should send.' }

  const send_time = String(b.send_time ?? '')
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(send_time)) return { error: 'Pick a send time.' }

  const row: Record<string, unknown> = {
    name,
    template_id: b.template_id,
    provider_id: b.provider_id || null,
    trigger_type: type,
    send_time,
    anchor: null, anchor_status: null, delay_days: null, repeat_every_days: null,
    weekdays: null, month_day: null, send_date: null,
    statuses: Array.isArray(b.statuses) && b.statuses.length
      ? b.statuses.filter((s: unknown) => typeof s === 'string' && !CLOSED_STATUSES.includes(s))
      : null,
    max_sends_per_lead: intOrNull(b.max_sends_per_lead),
    stop_on_reply: b.stop_on_reply !== false,
    notify_agent: !!b.notify_agent,
    updated_at: new Date().toISOString(),
  }
  if (row.max_sends_per_lead !== null && !((row.max_sends_per_lead as number) >= 1)) {
    return { error: 'Max emails per lead must be 1 or more (or blank for no limit).' }
  }

  if (type === 'relative') {
    if (!['created', 'status_changed'].includes(b.anchor)) return { error: 'Pick what the delay counts from.' }
    const delay = intOrNull(b.delay_days)
    if (delay === null || !(delay >= 0 && delay <= 365)) return { error: 'Days after must be between 0 and 365.' }
    const repeat = intOrNull(b.repeat_every_days)
    if (repeat !== null && !(repeat >= 1 && repeat <= 365)) return { error: 'Repeat interval must be 1–365 days.' }
    if (b.anchor === 'status_changed' && !b.anchor_status) return { error: 'Pick the status.' }
    Object.assign(row, {
      anchor: b.anchor,
      anchor_status: b.anchor === 'status_changed' ? b.anchor_status : null,
      delay_days: delay,
      repeat_every_days: repeat,
    })
  } else if (type === 'weekly') {
    const days = (Array.isArray(b.weekdays) ? b.weekdays : []).map(Number).filter((n: number) => n >= 1 && n <= 7)
    if (!days.length) return { error: 'Pick at least one weekday.' }
    row.weekdays = [...new Set(days)].sort()
  } else if (type === 'monthly') {
    const day = intOrNull(b.month_day)
    if (day === null || !(day >= 1 && day <= 31)) return { error: 'Day of month must be 1–31.' }
    row.month_day = day
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.send_date ?? ''))) return { error: 'Pick the send date.' }
    row.send_date = b.send_date
  }
  return { row }
}

export async function GET() {
  const { error } = await requireAdmin()
  if (error) return error
  const service = createServiceClient()

  const [{ data: automations, error: dbError }, { data: templates }, { data: resend }] = await Promise.all([
    service.from('email_automations').select('*').order('created_at'),
    service.from('email_templates').select('id, name').order('created_at'),
    // Never select credentials here: this goes to the browser.
    service.from('email_providers')
      .select('id, name, provider, from_email, is_active')
      .in('provider', AUTOMATION_PROVIDER_TYPES)
      .order('created_at'),
  ])
  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })

  // Per-rule numbers for the list: how many leads the audience matches today, and
  // how many emails it has sent so far.
  const closed = `(${CLOSED_STATUSES.map(s => `"${s}"`).join(',')})`
  const stats = await Promise.all((automations || []).map(async (a: EmailAutomation) => {
    let q = service
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .not('email', 'is', null)
      .neq('email', '')
      .not('email_unsubscribed', 'is', true)
      .not('status', 'in', closed)
    if (a.trigger_type === 'relative' && a.anchor === 'status_changed') q = q.eq('status', a.anchor_status)
    else if (a.statuses?.length) q = q.in('status', a.statuses)

    const [{ count: audience }, { count: sentCount }, { data: last }] = await Promise.all([
      q,
      service.from('email_automation_sends').select('lead_id', { count: 'exact', head: true })
        .eq('automation_id', a.id).eq('status', 'sent'),
      service.from('email_automation_sends').select('created_at')
        .eq('automation_id', a.id).eq('status', 'sent')
        .order('created_at', { ascending: false }).limit(1),
    ])
    return { id: a.id, audience: audience ?? 0, sent: sentCount ?? 0, last_sent_at: last?.[0]?.created_at ?? null }
  }))

  return NextResponse.json({
    automations: automations || [],
    templates: templates || [],
    stats,
    providers: resend || [],
    hasResend: !!resend?.some(p => p.provider === 'resend' && p.is_active),
  })
}

/** The chosen sending server must exist, be active, and not need a signed-in agent. */
async function checkProvider(providerId: unknown): Promise<string | null> {
  if (!providerId) return null
  const { data } = await createServiceClient()
    .from('email_providers').select('provider, is_active').eq('id', String(providerId)).maybeSingle()
  if (!data) return 'That email provider no longer exists.'
  if (!data.is_active) return 'That email provider is turned off. Pick another or reactivate it.'
  if (!AUTOMATION_PROVIDER_TYPES.includes(data.provider)) return 'Automations cannot send through that provider.'
  return null
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireAdmin()
  if (error) return error
  const { row, error: bad } = toRow(await req.json().catch(() => null))
  if (bad) return NextResponse.json({ error: bad }, { status: 400 })
  const providerError = await checkProvider(row!.provider_id)
  if (providerError) return NextResponse.json({ error: providerError }, { status: 400 })

  const { data, error: dbError } = await createServiceClient()
    .from('email_automations')
    .insert({ ...row, enabled: false, created_by: user!.id })
    .select()
    .single()
  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json({ automation: data })
}

/** Body: { id, enabled } to toggle, or { id, ...form } to edit. */
export async function PATCH(req: NextRequest) {
  const { error } = await requireAdmin()
  if (error) return error
  const body = await req.json().catch(() => null)
  if (!body?.id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })

  let patch: Record<string, unknown>
  if (Object.keys(body).length === 2 && typeof body.enabled === 'boolean') {
    patch = { enabled: body.enabled, updated_at: new Date().toISOString() }
  } else {
    const { row, error: bad } = toRow(body)
    if (bad) return NextResponse.json({ error: bad }, { status: 400 })
    const providerError = await checkProvider(row!.provider_id)
    if (providerError) return NextResponse.json({ error: providerError }, { status: 400 })
    patch = row!
  }

  const { data, error: dbError } = await createServiceClient()
    .from('email_automations')
    .update(patch)
    .eq('id', body.id)
    .select()
    .single()
  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json({ automation: data })
}

export async function DELETE(req: NextRequest) {
  const { error } = await requireAdmin()
  if (error) return error
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })

  const { error: dbError } = await createServiceClient().from('email_automations').delete().eq('id', id)
  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
