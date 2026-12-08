'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle, ClipboardList, Eye, Pencil, RotateCcw } from 'lucide-react'
import {
  SCOPE_TEMPLATE_DEFAULT, cloneScopeTemplate, sanitizeScopeTemplate, type ScopeTemplate,
} from '@/lib/scope-template'
import { buildScopeHtml, DEFAULT_BUILD_ITEMS, SCOPE_DEFAULTS, type ScopeDoc } from '@/lib/scope-pdf'
import { ScopeTemplateEditor } from '@/components/scope/ScopeTemplateEditor'

// Sample lead values for the preview, so placeholders show filled in.
const SAMPLE: ScopeDoc = {
  business_name: 'Sample Plumbing Co.', contact_person: 'Alex Smith', address: '12 Main St',
  city: 'Newark', state: 'NJ', zip_code: '07102', phone: '(555) 010-2030', client_email: 'alex@example.com',
  domain: 'sampleplumbing.com', preview_url: 'https://preview.example.com/sample', account_manager: 'Jordan Lee',
  keyword_count: String(SCOPE_DEFAULTS.keyword_count), golive_window: SCOPE_DEFAULTS.golive_window,
  price_home: String(SCOPE_DEFAULTS.price_home), price_per_page: String(SCOPE_DEFAULTS.price_per_page),
  price_cpanel: String(SCOPE_DEFAULTS.price_cpanel), doc_date: '', notes: '',
  package: '', project_name: '', start_date: '', delivery_timeline: '',
  build_items: DEFAULT_BUILD_ITEMS.map(r => ({ ...r })), scope_items: [],
}

// Master text of the Scope of Work (app_settings.scope_template). Every lead's
// document uses it unless the rep customised the text for that lead.
export function ScopeTemplateSetting() {
  const [tpl, setTpl]         = useState<ScopeTemplate>(() => cloneScopeTemplate(SCOPE_TEMPLATE_DEFAULT))
  const [savedJson, setSaved] = useState('')
  const [loaded, setLoaded]   = useState(false)
  const [saving, setSaving]   = useState(false)
  const [mode, setMode]       = useState<'edit' | 'preview'>('edit')
  const [result, setResult]   = useState<{ ok: boolean; msg: string } | null>(null)

  useEffect(() => {
    fetch('/api/settings/scope-template')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const t = sanitizeScopeTemplate(d?.template ?? SCOPE_TEMPLATE_DEFAULT)
        setTpl(t)
        setSaved(JSON.stringify(t))
      })
      .catch(() => { /* keep the built-in text */ })
      .finally(() => setLoaded(true))
  }, [])

  const dirty = loaded && JSON.stringify(tpl) !== savedJson
  const html  = useMemo(() => (mode === 'preview' ? buildScopeHtml(SAMPLE, sanitizeScopeTemplate(tpl)) : ''), [mode, tpl])

  function edit(t: ScopeTemplate) {
    setTpl(t)
    setResult(null)
  }

  async function post(body: object, okMsg: string) {
    setSaving(true)
    setResult(null)
    try {
      const res  = await fetch('/api/settings/scope-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to save.')
      const t = sanitizeScopeTemplate(data.template)
      setTpl(t)
      setSaved(JSON.stringify(t))
      setResult({ ok: true, msg: okMsg })
    } catch (e) {
      setResult({ ok: false, msg: e instanceof Error ? e.message : 'Failed to save.' })
    }
    setSaving(false)
  }

  return (
    <div className="bg-surface-2 border border-white/10 rounded-xl p-6">
      <div className="flex items-center gap-2 mb-1">
        <ClipboardList className="w-4 h-4 text-orange-400" />
        <h2 className="text-slate-100 font-semibold text-lg">Scope of Work Template</h2>
        <div className="ml-auto flex rounded-lg border border-white/10 overflow-hidden text-xs font-medium">
          {(['edit', 'preview'] as const).map(m => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`flex items-center gap-1.5 px-3 py-1.5 transition-colors ${mode === m ? 'bg-white/10 text-slate-100' : 'text-slate-400 hover:text-slate-200'}`}
            >
              {m === 'edit' ? <Pencil size={12} /> : <Eye size={12} />}
              {m === 'edit' ? 'Edit' : 'Preview'}
            </button>
          ))}
        </div>
      </div>
      <p className="text-slate-400 text-sm mb-5">
        The standard text of the Scope of Work document (lead → More → Scope of Work). Every
        lead uses it, except leads where a rep customised the text for that client only.
      </p>

      {mode === 'preview' ? (
        <div className="rounded-xl bg-[#f1f3fa] p-3 sm:p-6 overflow-x-auto">
          {/* Built by buildScopeHtml, which escapes every value. Sample client details. */}
          <div className="min-w-[600px]" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      ) : (
        <ScopeTemplateEditor value={tpl} onChange={edit} variant="settings" disabled={!loaded || saving} />
      )}

      <div className="flex items-center gap-3 flex-wrap mt-4">
        <button
          onClick={() => post({ template: tpl }, 'Saved. Leads that follow the template now use this text.')}
          disabled={saving || !loaded || !dirty}
          className="bg-orange-500 hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Replace the template with the built-in standard text? Leads with their own customised text are not affected.')) {
              post({ reset: true }, 'Back to the built-in standard text.')
            }
          }}
          disabled={saving || !loaded}
          className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-orange-400 disabled:opacity-40 transition-colors"
        >
          <RotateCcw size={13} /> Reset to built-in text
        </button>
        {dirty && !result && <span className="text-xs text-amber-400">Unsaved changes</span>}
        {result && (
          <span className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border ${result.ok ? 'text-green-400 bg-green-400/10 border-green-400/20' : 'text-red-400 bg-red-400/10 border-red-400/20'}`}>
            {result.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            {result.msg}
          </span>
        )}
      </div>
    </div>
  )
}
