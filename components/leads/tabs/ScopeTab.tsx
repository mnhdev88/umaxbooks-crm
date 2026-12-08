'use client'

import { useEffect, useMemo, useState } from 'react'
import { Lead } from '@/types'
import { ClipboardList, Download, Eye, FileText, ListChecks, Loader2, Pencil, Plus, RotateCcw, Save, X } from 'lucide-react'
import {
  buildScopeHtml, downloadScopePdf, SCOPE_DEFAULTS, DEFAULT_BUILD_ITEMS, sanitizeBuildItems,
  type BuildItem, type ScopeDoc,
} from '@/lib/scope-pdf'
import {
  CONTRACT_PACKAGES, FALLBACK_PACKAGE_DEFAULTS, sanitizeScopeItems, type PackageDefaults,
} from '@/lib/contract-plan'
import { ScopeItemsEditor } from '@/components/contracts/ScopeItemsEditor'
import { ScopeTemplateEditor } from '@/components/scope/ScopeTemplateEditor'
import {
  SCOPE_TEMPLATE_DEFAULT, cloneScopeTemplate, sanitizeScopeTemplate, type ScopeTemplate,
} from '@/lib/scope-template'
import { formatDate } from '@/lib/utils'

interface Props {
  lead: Lead
}

const todayIso = () => new Date().toISOString().slice(0, 10)

const EMPTY: ScopeDoc = {
  business_name: '', contact_person: '', address: '', city: '', state: '', zip_code: '',
  phone: '', client_email: '', domain: '', preview_url: '', account_manager: '',
  keyword_count:  String(SCOPE_DEFAULTS.keyword_count),
  golive_window:  SCOPE_DEFAULTS.golive_window,
  price_home:     String(SCOPE_DEFAULTS.price_home),
  price_per_page: String(SCOPE_DEFAULTS.price_per_page),
  price_cpanel:   String(SCOPE_DEFAULTS.price_cpanel),
  doc_date: '', notes: '',
  package: '', project_name: '', start_date: '', delivery_timeline: '',
  build_items: DEFAULT_BUILD_ITEMS.map(r => ({ ...r })), scope_items: [],
}

/** API row (nulls, numerics) → form state (strings). Rows saved before the
 *  Novelio layout have no keyword/go-live values, so they get defaults. A null
 *  price is a deliberate blank ("no price"), so it stays blank. */
function toDoc(row: Record<string, unknown> | null | undefined): ScopeDoc {
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  const n = (v: unknown, def: number) => {
    const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
    return String(Number.isFinite(x) ? x : def)
  }
  const price = (v: unknown) => {
    const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
    return Number.isFinite(x) ? String(x) : ''
  }
  const build = sanitizeBuildItems(row?.build_items)
  return {
    business_name: s(row?.business_name), contact_person: s(row?.contact_person),
    address: s(row?.address), city: s(row?.city), state: s(row?.state), zip_code: s(row?.zip_code),
    phone: s(row?.phone), client_email: s(row?.client_email),
    domain:          s(row?.domain),
    preview_url:     s(row?.preview_url),
    account_manager: s(row?.account_manager),
    keyword_count:   n(row?.keyword_count,  SCOPE_DEFAULTS.keyword_count),
    golive_window:   s(row?.golive_window) || SCOPE_DEFAULTS.golive_window,
    price_home:      price(row?.price_home),
    price_per_page:  price(row?.price_per_page),
    price_cpanel:    price(row?.price_cpanel),
    doc_date:        s(row?.doc_date) || todayIso(),
    notes:           s(row?.notes),
    package:           s(row?.package),
    project_name:      s(row?.project_name),
    start_date:        s(row?.start_date),
    delivery_timeline: s(row?.delivery_timeline),
    build_items:       build.length ? build : DEFAULT_BUILD_ITEMS.map(r => ({ ...r })),
    scope_items:       sanitizeScopeItems(row?.scope_items),
  }
}

/** The lead's own copy of the template text, or null to follow the master. */
function toTemplate(v: unknown): ScopeTemplate | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? sanitizeScopeTemplate(v) : null
}

/** What "saved" is compared against to detect unsaved changes. */
function snapshot(d: ScopeDoc, t: ScopeTemplate | null): string {
  return JSON.stringify({ d, t })
}

export function ScopeTab({ lead }: Props) {
  const [doc, setDoc]             = useState<ScopeDoc>(EMPTY)
  const [savedJson, setSavedJson] = useState<string | null>(null)   // null = never saved
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [prefilled, setPrefilled] = useState<'contract' | 'lead' | null>(null)
  const [pkgDefaults, setPkgDefaults] = useState<PackageDefaults>(FALLBACK_PACKAGE_DEFAULTS)
  const [scopeTouched, setScopeTouched] = useState(false)
  const [loading, setLoading]     = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving]       = useState(false)
  const [pdfBusy, setPdfBusy]     = useState(false)
  const [error, setError]         = useState('')
  const [notice, setNotice]       = useState('')
  const [mode, setMode]           = useState<'edit' | 'preview'>('edit')
  // Standard text: the master template (Settings), or this lead's own copy.
  const [masterTpl, setMasterTpl] = useState<ScopeTemplate>(SCOPE_TEMPLATE_DEFAULT)
  const [customTpl, setCustomTpl] = useState<ScopeTemplate | null>(null)

  async function load() {
    setLoading(true)
    setLoadError('')
    try {
      const res  = await fetch(`/api/leads/${lead.id}/scope`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not load the scope of work')
      const d = toDoc(json.scope)
      const ct = toTemplate(json.scope?.template)
      setDoc(d)
      setCustomTpl(ct)
      if (json.saved) {
        setSavedJson(snapshot(d, ct))
        setUpdatedAt(json.scope.updated_at ?? null)
        setPrefilled(null)
        setScopeTouched(true)   // a saved list is deliberate; don't overwrite on package change
      } else {
        setSavedJson(null)
        setUpdatedAt(null)
        setPrefilled(json.source === 'contract' ? 'contract' : 'lead')
        setScopeTouched(json.source === 'contract')
      }
    } catch (e) {
      setLoadError(errMsg(e) || 'Could not load the scope of work')
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [lead.id])

  // Admin-configured scope lines per package (Settings → Contract Packages)
  // and the master Scope of Work text (Settings → Scope of Work Template).
  useEffect(() => {
    let cancelled = false
    fetch('/api/settings/contract-packages')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled && d?.defaults) setPkgDefaults(d.defaults) })
      .catch(() => { /* built-in defaults */ })
    fetch('/api/settings/scope-template')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled && d?.template) setMasterTpl(sanitizeScopeTemplate(d.template)) })
      .catch(() => { /* built-in text */ })
    return () => { cancelled = true }
  }, [])

  const tpl   = customTpl ?? masterTpl
  const dirty = savedJson === null || snapshot(doc, customTpl) !== savedJson
  const html  = useMemo(() => (mode === 'preview' ? buildScopeHtml(doc, sanitizeScopeTemplate(tpl)) : ''), [mode, doc, tpl])

  const set = (k: keyof ScopeDoc) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => setDoc(d => ({ ...d, [k]: e.target.value }))

  function onPackageChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const pkg = e.target.value
    const def = pkgDefaults[pkg]?.scope ?? []
    setDoc(d => ({
      ...d,
      package: pkg,
      // Follow the package until the rep has edited the list themselves.
      scope_items: scopeTouched ? d.scope_items : [...def],
    }))
  }

  function editScope(items: string[]) {
    setDoc(d => ({ ...d, scope_items: items }))
    setScopeTouched(true)
  }

  function resetScope() {
    setDoc(d => ({ ...d, scope_items: [...(pkgDefaults[d.package]?.scope ?? [])] }))
    setScopeTouched(false)
  }

  function setBuild(items: BuildItem[]) {
    setDoc(d => ({ ...d, build_items: items }))
  }

  async function save() {
    setError('')
    setNotice('')
    const kw = Number(doc.keyword_count)
    if (!Number.isInteger(kw) || kw < 1 || kw > 100) {
      return setError('Local keywords must be a whole number from 1 to 100.')
    }
    for (const k of ['price_home', 'price_per_page', 'price_cpanel'] as const) {
      if (doc[k].trim() === '') continue   // blank = no price, left out of the document
      const n = Number(doc[k])
      if (!Number.isFinite(n) || n < 0) {
        return setError('Prices must be 0 or more. Leave a price blank to leave it out.')
      }
    }
    if (sanitizeBuildItems(doc.build_items).length === 0) {
      return setError('Add at least one row to “What we build for you”.')
    }
    setSaving(true)
    try {
      const res  = await fetch(`/api/leads/${lead.id}/scope`, {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ ...doc, template: customTpl }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not save')
      const d = toDoc(json.scope)
      const ct = toTemplate(json.scope?.template)
      setDoc(d)
      setCustomTpl(ct)
      setSavedJson(snapshot(d, ct))
      setUpdatedAt(json.scope.updated_at ?? null)
      setPrefilled(null)
      setNotice('Saved.')
    } catch (e) {
      setError(errMsg(e) || 'Could not save')
    }
    setSaving(false)
  }

  async function downloadPdf() {
    setError('')
    setNotice('')
    setPdfBusy(true)
    try {
      await downloadScopePdf(doc, sanitizeScopeTemplate(tpl))
    } catch (e) {
      setError(errMsg(e) || 'Could not create the PDF')
    }
    setPdfBusy(false)
  }

  if (loading) return <p className="text-slate-500 text-sm">Loading…</p>

  if (loadError) {
    return (
      <div className="text-center py-12">
        <ClipboardList className="w-10 h-10 text-red-500/40 mx-auto mb-3" />
        <p className="text-red-400 text-sm mb-1">{loadError}</p>
        <button onClick={load} className="text-orange-400 hover:text-orange-300 text-sm font-medium transition-colors">
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="text-sm font-semibold text-slate-200 mr-1">Scope of Work</h3>
        {savedJson === null ? (
          <span className="text-[11px] text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded-full">
            Not saved yet
          </span>
        ) : dirty ? (
          <span className="text-[11px] text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded-full">
            Unsaved changes
          </span>
        ) : updatedAt ? (
          <span className="text-[11px] text-slate-500">Saved {formatDate(updatedAt)}</span>
        ) : null}

        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <div className="flex rounded-lg border border-slate-700 overflow-hidden text-xs font-medium">
            {(['edit', 'preview'] as const).map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`flex items-center gap-1.5 px-3 py-1.5 transition-colors ${
                  mode === m ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m === 'edit' ? <Pencil size={12} /> : <Eye size={12} />}
                {m === 'edit' ? 'Edit' : 'Preview'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 disabled:hover:bg-orange-500 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save
          </button>
          <button
            type="button"
            onClick={downloadPdf}
            disabled={pdfBusy}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 text-xs font-semibold rounded-lg transition-colors"
          >
            {pdfBusy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} Download PDF
          </button>
        </div>
      </div>

      {prefilled && (
        <p className="text-xs text-slate-500">
          {prefilled === 'contract'
            ? 'Pre-filled from the latest contract, the lead’s demo link and its assigned agent. Check the details and save.'
            : 'Pre-filled from the lead, its latest demo link and its assigned agent. Check the details and save.'}
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-4 py-2.5">{error}</p>
      )}
      {notice && !error && (
        <p className="text-sm text-green-400 bg-green-400/10 border border-green-400/20 rounded-lg px-4 py-2.5">{notice}</p>
      )}

      {mode === 'preview' ? (
        <div className="rounded-xl bg-[#f1f3fa] p-3 sm:p-6 overflow-x-auto">
          {/* Built by buildScopeHtml, which escapes every user value. */}
          <div className="min-w-[600px]" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      ) : (
        <div className="space-y-6">
          <section>
            <SectionTitle>1 · Your details</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Business Name"  value={doc.business_name}  onChange={set('business_name')} />
              <Field label="Contact Person" value={doc.contact_person} onChange={set('contact_person')} />
              <Field label="Address"        value={doc.address}        onChange={set('address')} className="sm:col-span-2" />
              <Field label="City"           value={doc.city}           onChange={set('city')} />
              <Field label="State"          value={doc.state}          onChange={set('state')} placeholder="e.g. NJ" />
              <Field label="ZIP Code"       value={doc.zip_code}       onChange={set('zip_code')} />
              <Field label="Phone"          value={doc.phone}          onChange={set('phone')} />
              <Field label="Email"          value={doc.client_email}   onChange={set('client_email')} type="email" />
              <Field label="Domain (web address)" value={doc.domain}   onChange={set('domain')} placeholder="Blank shows “existing or new domain”" />
            </div>
            <p className="text-[11px] text-slate-600 mt-2">Hosting and SSL (free for 1 year) are listed automatically.</p>
          </section>

          <section>
            <SectionTitle>Service details</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel>Package</FieldLabel>
                <select
                  value={doc.package}
                  onChange={onPackageChange}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-orange-500"
                >
                  <option value="">— No package —</option>
                  {CONTRACT_PACKAGES.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <Field label="Project / Website Name" value={doc.project_name}      onChange={set('project_name')} placeholder="e.g. mybusiness.com" className="sm:col-span-2" />
              <Field label="Start Date"             value={doc.start_date}        onChange={set('start_date')} type="date" />
              <Field label="Delivery Timeline"      value={doc.delivery_timeline} onChange={set('delivery_timeline')} placeholder="e.g. 14 days" />
            </div>
            <p className="text-[11px] text-slate-600 mt-2">Filled values show in section 1 of the document; blank ones are left out.</p>
          </section>

          <section>
            <SectionTitle>2 · What we build for you</SectionTitle>
            <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-4">
              <BuildItemsEditor items={doc.build_items} onChange={setBuild} />

              <div className="border-t border-slate-700 pt-4 space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <ListChecks size={14} className="text-orange-400" />
                  <p className="text-xs font-semibold text-slate-300">
                    Included in your package{doc.package ? `: ${doc.package}` : ''}
                  </p>
                  {doc.package && (
                    <button
                      type="button"
                      onClick={resetScope}
                      className="ml-auto flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-orange-400 transition-colors"
                    >
                      <RotateCcw size={11} /> Reset to package default
                    </button>
                  )}
                </div>
                <ScopeItemsEditor items={doc.scope_items} onChange={editScope} variant="modal" />
                <p className="text-[11px] text-slate-600">Listed under the table. Leave empty to show only the rows above.</p>
              </div>
            </div>
          </section>

          <section>
            <SectionTitle>Document details</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Date"            value={doc.doc_date}        onChange={set('doc_date')} type="date" />
              <Field label="Account Manager" value={doc.account_manager} onChange={set('account_manager')} placeholder="Shown under “A real person to call”" />
              <Field label="Preview Link"    value={doc.preview_url}     onChange={set('preview_url')} placeholder="https://…" className="sm:col-span-2" />
              <Field label="Local Keywords (at least)" value={doc.keyword_count} onChange={set('keyword_count')} type="number" min={1} max={100} step={1} />
              <Field label="Go-live Window"  value={doc.golive_window}   onChange={set('golive_window')} placeholder="e.g. 24–48 hours" />
            </div>
          </section>

          <section>
            <SectionTitle>7 · Payment (one-time prices, USD)</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Home Page"            value={doc.price_home}     onChange={set('price_home')}     type="number" min={0} step={0.01} />
              <Field label="Each Additional Page" value={doc.price_per_page} onChange={set('price_per_page')} type="number" min={0} step={0.01} />
              <Field label="cPanel Access"        value={doc.price_cpanel}   onChange={set('price_cpanel')}   type="number" min={0} step={0.01} />
            </div>
            <p className="text-[11px] text-slate-600 mt-2">
              Leave a price blank to leave that line out of the document. With all three blank, no price table is shown.
            </p>
          </section>

          <section>
            <SectionTitle>Specific to this website (optional)</SectionTitle>
            <textarea
              value={doc.notes}
              onChange={set('notes')}
              rows={4}
              maxLength={4000}
              placeholder="Extra pages, features or anything specific to this client. Shown under “What we build for you”."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-orange-500 placeholder-slate-600 resize-y"
            />
          </section>

          <section>
            <SectionTitle>Template text</SectionTitle>
            <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <FileText size={14} className="text-orange-400" />
                {customTpl ? (
                  <>
                    <p className="text-xs font-semibold text-slate-300">Customised for this lead</p>
                    <span className="text-[11px] text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded-full">
                      Template changes won’t apply here
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomTpl(null)}
                      className="ml-auto flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-orange-400 transition-colors"
                    >
                      <RotateCcw size={11} /> Reset to template
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-slate-300">Using the standard template</p>
                    <button
                      type="button"
                      onClick={() => setCustomTpl(cloneScopeTemplate(masterTpl))}
                      className="ml-auto flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors"
                    >
                      <Pencil size={12} /> Edit text for this lead
                    </button>
                  </>
                )}
              </div>
              {customTpl ? (
                <ScopeTemplateEditor value={customTpl} onChange={setCustomTpl} variant="modal" />
              ) : (
                <p className="text-[11px] text-slate-500">
                  The intro, growth-partner list, how it works, commitments, content, hosting &amp; SSL,
                  payment wording, after launch, sign-off and company details come from the Scope of Work
                  template (Settings → General). Edit them here to change the text for this client only.
                  Use Preview to see it exactly as the PDF.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function BuildItemsEditor({ items, onChange }: { items: BuildItem[]; onChange: (items: BuildItem[]) => void }) {
  const input = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-orange-500 placeholder-slate-600'
  const update = (i: number, k: keyof BuildItem, v: string) =>
    onChange(items.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <p className="text-xs font-semibold text-slate-300">Service / what it means for you</p>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_BUILD_ITEMS.map(r => ({ ...r })))}
          className="ml-auto flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-orange-400 transition-colors"
        >
          <RotateCcw size={11} /> Reset to standard rows
        </button>
      </div>
      {items.map((r, i) => (
        <div key={i} className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2 items-start">
          <input value={r.service} onChange={e => update(i, 'service', e.target.value)} placeholder="Service" maxLength={120} className={input} aria-label={`Service ${i + 1}`} />
          <input value={r.detail}  onChange={e => update(i, 'detail',  e.target.value)} placeholder="What it means for the client" maxLength={300} className={input} aria-label={`Description ${i + 1}`} />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="justify-self-end p-2 text-slate-500 hover:text-red-400 transition-colors"
            aria-label={`Remove row ${i + 1}`}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      {items.length < 30 && (
        <button
          type="button"
          onClick={() => onChange([...items, { service: '', detail: '' }])}
          className="flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors"
        >
          <Plus size={13} /> Add row
        </button>
      )}
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3 pb-2 border-b border-slate-800">
      {children}
    </p>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="text-[11px] text-slate-400 font-medium uppercase tracking-wide block mb-1.5">{children}</label>
}

function Field({
  label, value, onChange, type = 'text', placeholder = '', className = '', min, max, step,
}: {
  label: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  type?: string
  placeholder?: string
  className?: string
  min?: number
  max?: number
  step?: number
}) {
  return (
    <div className={className}>
      <FieldLabel>{label}</FieldLabel>
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-orange-500 placeholder-slate-600"
      />
    </div>
  )
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : ''
}
