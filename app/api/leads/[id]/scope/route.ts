import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { sanitizeScopeItems, DEFAULT_SCOPE_ITEMS, CONTRACT_PACKAGES } from '@/lib/contract-plan'

// Same roles as the Contract tab / contracts API.
const CAN_EDIT = ['admin', 'sales_agent', 'sales_manager']

const TEXT_FIELDS = [
  'business_name', 'contact_person', 'address', 'city', 'state', 'zip_code',
  'phone', 'client_email', 'package', 'project_name', 'delivery_timeline',
] as const

const MAX_TEXT  = 300
const MAX_NOTES = 4000

/**
 * Role check plus lead visibility. The lead is read with the caller's own
 * (RLS) client, so a rep can only reach the scope of a lead they can open.
 */
async function authorize(leadId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!CAN_EDIT.includes(profile?.role ?? '')) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  const { data: lead } = await supabase
    .from('leads')
    .select('id, company_name, name, address, city, state, zip_code, phone, email, website_url')
    .eq('id', leadId)
    .maybeSingle()
  if (!lead) return { error: NextResponse.json({ error: 'Lead not found' }, { status: 404 }) }

  return { user, lead }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await authorize(id)
  if ('error' in auth) return auth.error
  const { lead } = auth

  const service = createServiceClient()
  const { data: saved, error } = await service
    .from('lead_scopes')
    .select('*')
    .eq('lead_id', id)
    .maybeSingle()

  if (error) {
    console.error('Lead scope fetch error:', error.message)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (saved) return NextResponse.json({ scope: saved, saved: true })

  // Nothing saved yet: start from the latest contract if one was sent (it holds
  // what was already agreed), otherwise from the lead itself.
  const { data: contract } = await service
    .from('contracts')
    .select('business_name, contact_person, address, city, state, zip_code, phone, client_email, package, project_name, start_date, delivery_timeline, scope_items')
    .eq('lead_id', id)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (contract) {
    const items = sanitizeScopeItems(contract.scope_items)
    return NextResponse.json({
      saved: false,
      source: 'contract',
      scope: {
        ...contract,
        // A retired package name would fail validation on save.
        package:     CONTRACT_PACKAGES.includes(contract.package ?? '') ? contract.package : '',
        scope_items: items.length ? items : [...DEFAULT_SCOPE_ITEMS],
        notes:       '',
      },
    })
  }

  return NextResponse.json({
    saved: false,
    source: 'lead',
    scope: {
      business_name:     lead.company_name || '',
      contact_person:    lead.name || '',
      address:           lead.address || '',
      city:              lead.city || '',
      state:             lead.state || '',
      zip_code:          lead.zip_code || '',
      phone:             lead.phone || '',
      client_email:      lead.email || '',
      package:           '',
      project_name:      (lead.website_url || '').replace(/^https?:\/\//, '').replace(/\/$/, ''),
      start_date:        null,
      delivery_timeline: '',
      scope_items:       [...DEFAULT_SCOPE_ITEMS],
      notes:             '',
    },
  })
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await authorize(id)
  if ('error' in auth) return auth.error

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const row: Record<string, unknown> = {
    lead_id:    id,
    updated_by: auth.user.id,
    updated_at: new Date().toISOString(),
  }
  for (const k of TEXT_FIELDS) {
    const v = body[k]
    row[k] = typeof v === 'string' && v.trim() ? v.trim().slice(0, MAX_TEXT) : null
  }
  if (row.package && !CONTRACT_PACKAGES.includes(row.package as string)) {
    return NextResponse.json({ error: 'Unknown package' }, { status: 400 })
  }
  row.start_date = typeof body.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.start_date)
    ? body.start_date
    : null
  row.notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim().slice(0, MAX_NOTES) : null

  const items = sanitizeScopeItems(body.scope_items)
  if (items.length === 0) {
    return NextResponse.json({ error: 'Add at least one line to the scope of work' }, { status: 400 })
  }
  row.scope_items = items

  const service = createServiceClient()
  const { data, error } = await service
    .from('lead_scopes')
    .upsert(row, { onConflict: 'lead_id' })
    .select('*')
    .single()

  if (error) {
    console.error('Lead scope save error:', error.message)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ scope: data, saved: true })
}
