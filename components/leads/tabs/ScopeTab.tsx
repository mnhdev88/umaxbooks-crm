'use client'

import { useEffect, useMemo, useState } from 'react'
import { Lead } from '@/types'
import { ClipboardList, Download, Eye, Loader2, Pencil, RotateCcw, Save, ListChecks } from 'lucide-react'
import {
  CONTRACT_PACKAGES, FALLBACK_PACKAGE_DEFAULTS, DEFAULT_SCOPE_ITEMS,
  sanitizeScopeItems, type PackageDefaults,
} from '@/lib/contract-plan'
import { ScopeItemsEditor } from '@/components/contracts/ScopeItemsEditor'
import { buildScopeHtml, downloadScopePdf, type ScopeDoc } from '@/lib/scope-pdf'
import { formatDate } from '@/lib/utils'

interface Props {
  lead: Lead
}

const EMPTY: ScopeDoc = {
  business_name: '', contact_person: '', address: '', city: '', state: '', zip_code: '',
  phone: '', client_email: '', package: '', project_name: '', start_date: '',
  delivery_timeline: '', scope_items: [...DEFAULT_SCOPE_ITEMS], notes: '',
}

/** API row (nulls, jsonb) → form state (strings, string[]). */
function toDoc(row: Record<string, unknown> | null | undefined): ScopeDoc {
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  const items = sanitizeScopeItems(row?.scope_items)
  return {
    business_name: s(row?.business_name), contact_person: s(row?.contact_person),
    address: s(row?.address), city: s(row?.city), state: s(row?.state), zip_code: s(row?.zip_code),
    phone: s(row?.phone), client_email: s(row?.client_email), package: s(row?.package),
    project_name: s(row?.project_name), start_date: s(row?.start_date),
    delivery_timeline: s(row?.delivery_timeline),
    scope_items: items.length ? items : [...DEFAULT_SCOPE_ITEMS],
    notes: s(row?.notes),
  }
}

export function ScopeTab({ lead }: Props) {
  const [doc, setDoc]           = useState<ScopeDoc>(EMPTY)
  const [savedJson, setSavedJson] = useState<string | null>(null)   // null = never saved
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [source, setSource]     = useState<'contract' | 'lead' | null>(null)
  const [loading, setLoading]   = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving]     = useState(false)
  const [pdfBusy, setPdfBusy]   = useState(false)
  const [error, setError]       = useState('')
  const [notice, setNotice]     = useState('')
  const [mode, setMode]         = useState<'edit' | 'preview'>('edit')
  const [pkgDefaults, setPkgDefaults] = useState<PackageDefaults>(FALLBACK_PACKAGE_DEFAULTS)
  const [scopeTouched, setScopeTouched] = useState(false)

  async function load() {
    setLoading(true)
    setLoadError('')
    try {
      const res  = await fetch(`/api/leads/${lead.id}/scope`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not load the scope of work')
      const d = toDoc(json.scope)
      setDoc(d)
      if (json.saved) {
        setSavedJson(JSON.stringify(d))
        setUpdatedAt(json.scope.updated_at ?? null)
        setSource(null)
        setScopeTouched(true)   // a saved list is deliberate; don't overwrite on package change
      } else {
        setSavedJson(null)
        setUpdatedAt(null)
        setSource(json.source ?? 'lead')
        setScopeTouched(json.source === 'contract')
      }
    } catch (e) {
      setLoadError(errMsg(e) || 'Could not load the scope of work')
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [lead.id])

  // Admin-configured scope lines per package (Settings → Contract Packages).
  useEffect(() => {
    let cancelled = false
    fetch('/api/settings/contract-packages')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled && d?.defaults) setPkgDefaults(d.defaults) })
      .catch(() => { /* built-in defaults */ })
    return () => { cancelled = true }
  }, [])

  const dirty = savedJson === null || JSON.stringify(doc) !== savedJson
  const html  = useMemo(() => (mode === 'preview' ? buildScopeHtml(doc) : ''), [mode, doc])

  const set = (k: keyof ScopeDoc) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => setDoc(d => ({ ...d, [k]: e.target.value }))

  const packageScope = pkgDefaults[doc.package]?.scope?.length
    ? pkgDefaults[doc.package].scope
    : DEFAULT_SCOPE_ITEMS

  function onPackageChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const pkg = e.target.value
    const def = pkgDefaults[pkg]?.scope
    setDoc(d => ({
      ...d,
      package: pkg,
      // Follow the package until the rep has edited the list themselves.
      scope_items: !scopeTouched && def?.length ? [...def] : d.scope_items,
    }))
  }

  function editScope(items: string[]) {
    setDoc(d => ({ ...d, scope_items: items }))
    setScopeTouched(true)
  }

  function resetScope() {
    setDoc(d => ({ ...d, scope_items: [...packageScope] }))
    setScopeTouched(false)
  }

  async function save() {
    setError('')
    setNotice('')
    if (sanitizeScopeItems(doc.scope_items).length === 0) {
      return setError('Add at least one line to the scope of work.')
    }
    setSaving(true)
    try {
      const res  = await fetch(`/api/leads/${lead.id}/scope`, {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(doc),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not save')
      const d = toDoc(json.scope)
      setDoc(d)
      setSavedJson(JSON.stringify(d))
      setUpdatedAt(json.scope.updated_at ?? null)
      setSource(null)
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
      await downloadScopePdf(doc)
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

      {source && (
        <p className="text-xs text-slate-500">
          {source === 'contract'
            ? 'Pre-filled from the latest contract sent to this lead. Review it and save.'
            : 'Pre-filled from the lead details. Choose a package, adjust the scope, and save.'}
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
            <SectionTitle>1 · Client Information</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Business Name"  value={doc.business_name}  onChange={set('business_name')} />
              <Field label="Contact Person" value={doc.contact_person} onChange={set('contact_person')} />
              <Field label="Address"        value={doc.address}        onChange={set('address')} className="sm:col-span-2" />
              <Field label="City"           value={doc.city}           onChange={set('city')} />
              <Field label="State"          value={doc.state}          onChange={set('state')} placeholder="e.g. NJ" />
              <Field label="ZIP Code"       value={doc.zip_code}       onChange={set('zip_code')} />
              <Field label="Phone"          value={doc.phone}          onChange={set('phone')} />
              <Field label="Email"          value={doc.client_email}   onChange={set('client_email')} type="email" className="sm:col-span-2" />
            </div>
          </section>

          <section>
            <SectionTitle>2 · Service Details</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <FieldLabel>Package</FieldLabel>
                <select
                  value={doc.package}
                  onChange={onPackageChange}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-orange-500"
                >
                  <option value="">— Select a package —</option>
                  {CONTRACT_PACKAGES.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <Field label="Project / Website Name" value={doc.project_name}      onChange={set('project_name')} placeholder="e.g. mybusiness.com" className="sm:col-span-2" />
              <Field label="Start Date"             value={doc.start_date}        onChange={set('start_date')} type="date" />
              <Field label="Delivery Timeline"      value={doc.delivery_timeline} onChange={set('delivery_timeline')} placeholder="e.g. 14 days" />
            </div>
            <p className="text-[11px] text-slate-600 mt-2">Hosting and SSL (1 year each) are listed on the document automatically.</p>
          </section>

          <section>
            <SectionTitle>3 · Scope of Services</SectionTitle>
            <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <ListChecks size={14} className="text-orange-400" />
                <p className="text-xs font-semibold text-slate-300">What this package includes</p>
                <button
                  type="button"
                  onClick={resetScope}
                  className="ml-auto flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-orange-400 transition-colors"
                >
                  <RotateCcw size={11} /> Reset to package default
                </button>
              </div>
              <ScopeItemsEditor items={doc.scope_items} onChange={editScope} variant="modal" />
              <div>
                <FieldLabel>Notes &amp; Special Requirements</FieldLabel>
                <textarea
                  value={doc.notes}
                  onChange={set('notes')}
                  rows={4}
                  maxLength={4000}
                  placeholder="Pages, features, integrations, anything specific to this client…"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-orange-500 placeholder-slate-600 resize-y"
                />
              </div>
            </div>
          </section>

          <p className="text-[11px] text-slate-600">
            The document also includes the standard refund, hosting &amp; SSL renewal, additional work and
            client responsibility terms. Use Preview to see it exactly as the PDF.
          </p>
        </div>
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
  label, value, onChange, type = 'text', placeholder = '', className = '',
}: {
  label: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  type?: string
  placeholder?: string
  className?: string
}) {
  return (
    <div className={className}>
      <FieldLabel>{label}</FieldLabel>
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-orange-500 placeholder-slate-600"
      />
    </div>
  )
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : ''
}
