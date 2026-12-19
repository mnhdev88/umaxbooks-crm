import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { SCOPE_DEFAULTS, DEFAULT_BUILD_ITEMS, sanitizeBuildItems } from '@/lib/scope-pdf'
import { sanitizeScopeItems, CONTRACT_PACKAGES } from '@/lib/contract-plan'
import { sanitizeScopeTemplate } from '@/lib/scope-template'

// Same roles as the Contract tab / contracts API.
const CAN_EDIT = ['admin', 'sales_agent', 'sales_manager']

const TEXT_FIELDS = [
  'business_name', 'contact_person', 'address', 'city', 'state', 'zip_code',
  'phone', 'client_email', 'domain', 'preview_url', 'account_manager', 'golive_window',
  'package', 'project_name', 'delivery_timeline',
] as const

const PRICE_FIELDS = ['price_home', 'price_per_page', 'price_cpanel'] as const

const MAX_TEXT  = 300
const MAX_NOTES = 4000

const todayIso = () => new Date().toISOString().slice(0, 10)

/**
 * Role check plus lead visibility. The lead is read with the caller's own
 * (RLS) client, so a rep can only reach the scope of a lead they can open.
 */
async function authorize(leadId: string) {
  const supabase = await createClient()
  const user = await getCurrentUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!CAN_EDIT.includes(profile?.role ?? '')) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  const { data: lead } = await supabase
    .from('leads')
    .select('id, company_name, name, address, city, state, zip_code, phone, email, website_url, assigned_agent_id')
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

  // Nothing saved yet: pre-fill from the lead, its latest demo (the preview
  // link), its assigned agent (the account manager) and, when one was sent,
  // its latest contract (package, project, dates and the package's lines).
  const [{ data: demo }, { data: agent }, { data: contract }] = await Promise.all([
    service
      .from('demos')
      .select('temp_url')
      .eq('lead_id', id)
      .not('temp_url', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    lead.assigned_agent_id
      ? service.from('profiles').select('full_name').eq('id', lead.assigned_agent_id).maybeSingle()
      : Promise.resolve({ data: null }),
    service
      .from('contracts')
      .select('business_name, contact_person, address, city, state, zip_code, phone, client_email, package, project_name, start_date, delivery_timeline, scope_items')
      .eq('lead_id', id)
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  const c = contract as Record<string, unknown> | null
  const cs = (k: string) => (typeof c?.[k] === 'string' && (c[k] as string).trim() ? (c[k] as string) : '')

  return NextResponse.json({
    saved: false,
    source: c ? 'contract' : 'lead',
    scope: {
      business_name:   cs('business_name')  || lead.company_name || '',
      contact_person:  cs('contact_person') || lead.name || '',
      address:         cs('address')        || lead.address || '',
      city:            cs('city')           || lead.city || '',
      state:           cs('state')          || lead.state || '',
      zip_code:        cs('zip_code')       || lead.zip_code || '',
      phone:           cs('phone')          || lead.phone || '',
      client_email:    cs('client_email')   || lead.email || '',
      // A retired package name would fail validation on save.
      package:           CONTRACT_PACKAGES.includes(cs('package')) ? cs('package') : '',
      project_name:      cs('project_name'),
      start_date:        cs('start_date') || null,
      delivery_timeline: cs('delivery_timeline'),
      scope_items:       c ? sanitizeScopeItems(c.scope_items) : [],
      build_items:       [...DEFAULT_BUILD_ITEMS],
      domain:          (lead.website_url || '').replace(/^https?:\/\//, '').replace(/\/$/, ''),
      preview_url:     demo?.temp_url || '',
      account_manager: (agent as { full_name?: string | null } | null)?.full_name || '',
      keyword_count:   SCOPE_DEFAULTS.keyword_count,
      golive_window:   SCOPE_DEFAULTS.golive_window,
      price_home:      SCOPE_DEFAULTS.price_home,
      price_per_page:  SCOPE_DEFAULTS.price_per_page,
      price_cpanel:    SCOPE_DEFAULTS.price_cpanel,
      doc_date:        todayIso(),
      notes:           '',
      template:        null,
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

  if (row.preview_url && !/^https?:\/\//i.test(row.preview_url as string)) {
    row.preview_url = `https://${row.preview_url}`
  }

  const kw = Number(body.keyword_count)
  if (!Number.isInteger(kw) || kw < 1 || kw > 100) {
    return NextResponse.json({ error: 'Keywords must be a whole number from 1 to 100' }, { status: 400 })
  }
  row.keyword_count = kw

  // Blank = no price (left out of the document); 0 is a real price.
  for (const k of PRICE_FIELDS) {
    const v = body[k]
    if (v == null || (typeof v === 'string' && v.trim() === '')) { row[k] = null; continue }
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
      return NextResponse.json({ error: 'Prices must be 0 or more. Leave a price blank to leave it out.' }, { status: 400 })
    }
    row[k] = Math.round(n * 100) / 100
  }

  row.doc_date = typeof body.doc_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.doc_date)
    ? body.doc_date
    : todayIso()
  if (row.package && !CONTRACT_PACKAGES.includes(row.package as string)) {
    return NextResponse.json({ error: 'Unknown package' }, { status: 400 })
  }
  row.start_date = typeof body.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.start_date)
    ? body.start_date
    : null
  row.scope_items = sanitizeScopeItems(body.scope_items)
  const build = sanitizeBuildItems(body.build_items)
  if (build.length === 0) {
    return NextResponse.json({ error: 'Add at least one row to “What we build for you”' }, { status: 400 })
  }
  row.build_items = build

  row.notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim().slice(0, MAX_NOTES) : null

  // The document's standard text, customised for this lead only. null (or
  // absent) means the lead follows the master template in Settings.
  row.template = body.template && typeof body.template === 'object' && !Array.isArray(body.template)
    ? sanitizeScopeTemplate(body.template)
    : null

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
