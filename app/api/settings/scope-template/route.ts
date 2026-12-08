import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { SCOPE_TEMPLATE_DEFAULT, sanitizeScopeTemplate } from '@/lib/scope-template'

// Master text of the Scope of Work document (app_settings.scope_template).
// Every lead's Scope of Work uses it unless the rep customised the text for
// that lead (lead_scopes.template).
//
// GET is open to any signed-in user because reps render the document. Writes
// are admin-only and go through the service client (app_settings has no client
// write policy). POST with { reset: true } goes back to the built-in text.

const KEY = 'scope_template'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const service = createServiceClient()
  const { data } = await service.from('app_settings').select('value').eq('key', KEY).maybeSingle()

  return NextResponse.json({
    template:  data?.value ? sanitizeScopeTemplate(data.value) : SCOPE_TEMPLATE_DEFAULT,
    customised: !!data?.value,
  })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const service = createServiceClient()

  if (body?.reset === true) {
    const { error } = await service.from('app_settings').delete().eq('key', KEY)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ template: SCOPE_TEMPLATE_DEFAULT, customised: false })
  }

  if (!body?.template || typeof body.template !== 'object' || Array.isArray(body.template)) {
    return NextResponse.json({ error: 'Expected a template object.' }, { status: 400 })
  }

  const template = sanitizeScopeTemplate(body.template)
  const { error } = await service
    .from('app_settings')
    // app_settings.value is TEXT, so the object is stored as a JSON string.
    .upsert({ key: KEY, value: JSON.stringify(template) }, { onConflict: 'key' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ template, customised: true })
}
