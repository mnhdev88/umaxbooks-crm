'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Lead, Profile } from '@/types'
import { cn, formatDate, ensureHttps } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { LeadForm } from './LeadForm'
import {
  Search, Plus, Upload, ExternalLink, X, ChevronLeft, ChevronRight,
  Eye, Edit2, Download, AlertCircle, Filter, ChevronDown, Check, Phone, UserCheck, Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import * as XLSX from 'xlsx'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CallWindowBadge } from './CallWindowBadge'
import { DialButton } from '@/components/dialer/DialButton'
import { assignableAgents } from '@/lib/leads/assignable'
import { US_TIMEZONES } from '@/lib/timezone'
import { phoneKey } from '@/lib/country-codes'

// ── Template download helpers ─────────────────────────────────────────────────
function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

function downloadXlsx(filename: string, rows: string[][]) {
  const ws = XLSX.utils.aoa_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Leads')
  XLSX.writeFile(wb, filename)
}

// ── Import activity ───────────────────────────────────────────────────────────
interface ImportedLeadRow { lead_id: string; user_id: string; action: string; details: string }

/**
 * Record who uploaded an imported batch, in two layers: a row per lead so its
 * Activity tab shows where it came from, plus one summary row (no lead_id) so the
 * team feed reads "Imported 248 leads from gmb-list.csv" rather than 248 lines.
 *
 * The action is 'Lead Imported', NOT 'Lead Created': the report aggregates and KPI
 * scorecard count that string, so reusing it would let one CSV upload outscore a
 * month of hand prospecting. Returns an error message rather than throwing — the
 * leads are already committed by this point, so failing to log must not fail the
 * import.
 */
async function logImportActivity(
  supabase: SupabaseClient,
  perLead: ImportedLeadRow[],
  summary: { userId: string; fileName: string; ok: number; dup: number; err: number },
): Promise<string | null> {
  const { userId, fileName, ok, dup, err } = summary
  const skipped = [
    dup ? `${dup} duplicate${dup === 1 ? '' : 's'}` : null,
    err ? `${err} error${err === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(', ')

  // Chunked, so a 1,000-row import costs a few round-trips instead of doubling the
  // one-insert-per-row the lead loop already pays.
  for (let i = 0; i < perLead.length; i += 500) {
    const { error } = await supabase.from('activity_logs').insert(perLead.slice(i, i + 500))
    if (error) return error.message
  }

  // Kept out of the batches above: PostgREST writes a batch as one statement, so
  // bundling this would let a summary failure (a DB still missing migration 089,
  // which drops lead_id's NOT NULL) discard every per-lead row with it.
  const { error } = await supabase.from('activity_logs').insert({
    lead_id: null,
    user_id: userId,
    action: 'Leads Imported',
    details: `Imported ${ok} lead${ok === 1 ? '' : 's'} from ${fileName}`
      + (skipped ? ` — ${skipped} skipped` : ''),
  })
  return error ? error.message : null
}

function handleTemplateDownload(template: string) {
  if (template === 'GMB Template (.csv)') {
    downloadCsv('gmb-template.csv', [
      ['company_name','name','phone','email','website_url','address','city','country','gmb_review_rating','number_of_reviews','gmb_url','gmb_category'],
      ['Rick\'s Cleaners','John Smith','+1 512-291-1588','info@rickscleaners.com','rickscleaners.com','8400 Brodie Ln, Austin TX','Austin','US','4.6','396','https://maps.google.com/?cid=123','Dry Cleaning'],
    ])
  } else if (template === 'Cold Call Template (.csv)') {
    downloadCsv('cold-call-template.csv', [
      ['company_name','name','phone','email','website_url','address','city','country','source'],
      ['Acme Corp','Jane Doe','+1 555-000-1234','jane@acme.com','acme.com','123 Main St','New York','US','Cold Call'],
    ])
  } else if (template === 'Full Template (.xlsx)') {
    downloadXlsx('full-template.xlsx', [
      ['company_name','name','phone','phone_2','email','email_2','website_url','social_url','whatsapp_number','address','city','state','zip_code','country','source','gmb_review_rating','number_of_reviews','gmb_url','gmb_category','priority','notes'],
      ['Example Business','Contact Name','+1 555-000-0000','+1 555-000-0002','email@example.com','second@example.com','example.com','https://instagram.com/example','+1 555-000-0001','123 Main St','Austin','TX','78704','US','GMB','4.5','120','https://maps.google.com/?cid=123','Restaurant','Normal','Sample note'],
    ])
  }
}

// ── Source styling ─────────────────────────────────────────────────
const SRC: Record<string, { label: string; cls: string }> = {
  'GMB':          { label: 'GMB',           cls: 'bg-green-900/40 text-green-400 border border-green-800/40' },
  'Facebook':     { label: 'Facebook / IG', cls: 'bg-blue-900/40 text-blue-400 border border-blue-800/40' },
  'LinkedIn':     { label: 'LinkedIn',      cls: 'bg-sky-900/40 text-sky-400 border border-sky-800/40' },
  'WhatsApp':     { label: 'WhatsApp',      cls: 'bg-emerald-900/40 text-emerald-400 border border-emerald-800/40' },
  'Referral':     { label: 'Referral',      cls: 'bg-purple-900/40 text-purple-400 border border-purple-800/40' },
  'Cold Call':    { label: 'Cold Call',     cls: 'bg-amber-900/40 text-amber-400 border border-amber-800/40' },
  'Website Form': { label: 'Website',       cls: 'bg-pink-900/40 text-pink-400 border border-pink-800/40' },
  'Other':        { label: 'Other',         cls: 'bg-slate-700/60 text-slate-400 border border-slate-600/40' },
}

const STATUS_CLS: Record<string, string> = {
  'New':            'bg-indigo-900/40 text-indigo-300 border border-indigo-800/40',
  'Contacted':      'bg-amber-900/40 text-amber-300 border border-amber-800/40',
  'Audit Ready':    'bg-blue-900/40 text-blue-300 border border-blue-800/40',
  'Callback Booked': 'bg-cyan-900/40 text-cyan-300 border border-cyan-800/40',
  'Demo Scheduled': 'bg-purple-900/40 text-purple-300 border border-purple-800/40',
  'Demo Done':      'bg-orange-900/40 text-orange-300 border border-orange-800/40',
  'Closed Won':     'bg-green-900/40 text-green-300 border border-green-800/40',
  'Revision':       'bg-pink-900/40 text-pink-300 border border-pink-800/40',
  'Live':           'bg-teal-900/40 text-teal-300 border border-teal-800/40',
  'Completed':      'bg-emerald-900/40 text-emerald-300 border border-emerald-800/40',
  'Lost':           'bg-red-900/40 text-red-300 border border-red-800/40',
  'Disqualified':   'bg-slate-700/40 text-slate-400 border border-slate-600/40',
}

// Ordered list of statuses for the inline quick-edit dropdown (matches the filter).
const STATUSES = [
  'New', 'Contacted', 'Audit Ready', 'Callback Booked', 'Demo Scheduled', 'Demo Done',
  'Closed Won', 'Revision', 'Live', 'Completed', 'Lost', 'Disqualified',
]

const PRIORITY_CLS: Record<string, string> = {
  'Urgent': 'text-red-400',
  'High':   'text-amber-400',
  'Medium': 'text-yellow-400',
  'Normal': 'text-slate-500',
  'Low':    'text-slate-600',
}

// Imported sheets spell priority however they like ('high', 'P1', 'urgent!!').
// The DB check constraint only accepts the five canonical values, so anything
// we can't confidently map falls back to 'Normal' rather than failing the row.
const PRIORITY_ALIASES: Record<string, string> = {
  urgent: 'Urgent', critical: 'Urgent', asap: 'Urgent', p0: 'Urgent', '1': 'Urgent',
  high: 'High', hot: 'High', p1: 'High', '2': 'High',
  medium: 'Medium', med: 'Medium', mid: 'Medium', warm: 'Medium', p2: 'Medium', '3': 'Medium',
  normal: 'Normal', standard: 'Normal', default: 'Normal', none: 'Normal', p3: 'Normal', '4': 'Normal',
  low: 'Low', cold: 'Low', p4: 'Low', '5': 'Low',
}

function normalizePriority(raw: unknown): string {
  if (typeof raw !== 'string') return 'Normal'
  const key = raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
  return PRIORITY_ALIASES[key] || 'Normal'
}

function StarRating({ rating }: { rating?: number }) {
  if (!rating) return <span className="text-slate-600 text-xs">No GMB</span>
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-yellow-400 text-xs tracking-tight">
        {'★'.repeat(Math.min(Math.floor(rating), 5))}{'☆'.repeat(Math.max(0, 5 - Math.floor(rating)))}
      </span>
      <span className="text-slate-400 text-xs">{rating}</span>
    </span>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium', STATUS_CLS[status] || 'bg-slate-700 text-slate-300')}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {status}
    </span>
  )
}

// Inline quick-edit status control for the All Leads table. Click the badge to
// pick a new status — saves instantly (optimistic) and mirrors the Kanban board:
// it logs an activity entry and fires the status-change notification.
function StatusCell({ lead, userId }: { lead: Lead; userId: string }) {
  const [status, setStatus] = useState<string>(lead.status)
  const [open, setOpen]     = useState(false)
  const [saving, setSaving] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // Resync if the row's status changes underneath us (e.g. router.refresh()).
  useEffect(() => { setStatus(lead.status) }, [lead.status])

  // The status column lives inside an overflow-scrolling table, so anchor the
  // menu with fixed positioning to avoid clipping. Close it when the PAGE
  // scrolls — but NOT when scrolling inside the menu itself.
  useEffect(() => {
    if (!open) return
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return
      setOpen(false)
    }
    const onResize = () => setOpen(false)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  function openMenu() {
    const r = btnRef.current?.getBoundingClientRect()
    if (r) {
      const MENU_H = 288 // max-h-72
      // Keep the (scrollable) menu fully inside the viewport.
      let top = r.bottom + 4
      if (top + MENU_H > window.innerHeight - 8) {
        top = Math.max(8, window.innerHeight - MENU_H - 8)
      }
      setCoords({ top, left: r.left })
    }
    setOpen(true)
  }

  async function changeStatus(next: string) {
    setOpen(false)
    if (next === status) return
    const prev = status
    setStatus(next)            // optimistic
    setSaving(true)

    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()
    const { error } = await supabase
      .from('leads')
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq('id', lead.id)

    if (error) {
      setStatus(prev)
      setSaving(false)
      toast.error('Failed to update status. Reverted.')
      return
    }

    await supabase.from('activity_logs').insert({
      lead_id: lead.id,
      user_id: userId,
      action: 'Status Changed',
      details: `Status changed from "${prev}" to "${next}"`,
    })

    if (next === 'Demo Scheduled' || next === 'Revision') {
      fetch('/api/notifications/status-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: lead.id, newStatus: next }),
      }).catch(() => {})
    }

    setSaving(false)
    toast.success(`Status updated to "${next}"`)
  }

  return (
    <>
      <button
        ref={btnRef} type="button" disabled={saving}
        onClick={() => (open ? setOpen(false) : openMenu())}
        aria-haspopup="menu" aria-expanded={open}
        aria-label={`Change status, currently ${status}`}
        className={cn(
          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium transition-opacity hover:opacity-80 disabled:opacity-50 cursor-pointer',
          STATUS_CLS[status] || 'bg-slate-700 text-slate-300'
        )}>
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
        {status}
        <ChevronDown size={11} className="opacity-60" aria-hidden="true" />
      </button>

      {open && coords && (
        <>
          <button type="button" aria-hidden="true" tabIndex={-1}
            className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div ref={menuRef} role="menu" style={{ position: 'fixed', top: coords.top, left: coords.left }}
            className="z-50 w-44 max-h-72 overflow-y-auto bg-slate-900 border border-slate-700 rounded-lg shadow-xl shadow-black/40 py-1">
            {STATUSES.map(s => (
              <button key={s} type="button" role="menuitem" onClick={() => changeStatus(s)}
                className={cn(
                  'flex items-center justify-between w-full text-left px-3 py-1.5 text-xs hover:bg-slate-800 transition-colors',
                  s === status ? 'text-orange-400' : 'text-slate-300'
                )}>
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium', STATUS_CLS[s] || 'bg-slate-700 text-slate-300')}>{s}</span>
                </span>
                {s === status && <Check size={12} className="shrink-0" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}

// Most GMB imports set contact name = company name; only show the company line when it differs.
function sameText(a?: string | null, b?: string | null) {
  const n = (v?: string | null) => (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  return n(a) === n(b)
}

function SourceBadge({ source }: { source?: string }) {
  if (!source) return <span className="text-slate-600 text-xs">—</span>
  const s = SRC[source] || { label: source, cls: 'bg-slate-700 text-slate-400' }
  return <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium', s.cls)}>{s.label}</span>
}

// ── File parsing (CSV + Excel) ─────────────────────────────────────
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const URL_RE   = /^(https?:\/\/|www\.)\S+$/i
const PHONE_RE = /^\+?[\d\s().\-]{7,20}$/
const MAPS_RE   = /google\.[a-z.]+\/maps|maps\.google|maps\.app\.goo\.gl|goo\.gl\/maps|g\.page/i
const SOCIAL_RE = /facebook\.com|instagram\.com|linkedin\.com|twitter\.com|tiktok\.com/i

function isPhone(v: string) {
  return PHONE_RE.test(v) && v.replace(/\D/g, '').length >= 7
}

// A real header row never holds an email, a link or a phone number, so any of
// those in row 1 means the sheet is a bare list that starts with its first lead.
function firstRowIsData(row: any[]) {
  return row.some(c => {
    const v = String(c ?? '').trim()
    return EMAIL_RE.test(v) || URL_RE.test(v) || isPhone(v)
  })
}

// Exports sometimes wrap text cells in literal quotes ("Imagine It Framed").
function cleanCell(c: unknown) {
  return String(c ?? '').trim().replace(/^"(.*)"$/, '$1').trim()
}

// Without column names, the only clue to a column's meaning is what's in it. Only
// map what's unambiguous; anything unsure stays on Skip for the user to choose.
function guessFieldsFromValues(headers: string[], rows: Record<string, string>[]) {
  const auto: Record<string, string> = {}
  const taken = new Set<string>()
  const assign = (h: string, field: string, altField?: string) => {
    const target = !taken.has(field) ? field : altField && !taken.has(altField) ? altField : null
    if (target) taken.add(target)
    auto[h] = target ?? '— Skip —'
  }
  const sample = rows.slice(0, 25)
  headers.forEach(h => {
    const values = sample.map(r => r[h]).filter(Boolean)
    const most = (test: (v: string) => boolean) =>
      values.length > 0 && values.filter(test).length / values.length >= 0.6
    if (most(v => EMAIL_RE.test(v))) assign(h, 'email', 'alt_email')
    else if (most(v => MAPS_RE.test(v))) assign(h, 'gmb_url')
    else if (most(v => SOCIAL_RE.test(v))) assign(h, 'social_url')
    else if (most(v => URL_RE.test(v))) assign(h, 'website_url')
    else if (most(v => /^[0-5](\.\d+)?$/.test(v)) && values.some(v => v.includes('.'))) assign(h, 'gmb_review_rating')
    else if (most(isPhone) && values.some(v => v.replace(/\D/g, '').length >= 10)) assign(h, 'phone', 'alt_phone')
    // Lead lists put the business first: the first mostly-text column is the name.
    else if (most(v => /[a-z]{2}/i.test(v))) assign(h, 'company_name')
    else auto[h] = '— Skip —'
  })
  return auto
}

async function parseFile(file: File, hasHeaderRow?: boolean): Promise<{ headers: string[]; rows: Record<string, string>[]; headerless: boolean }> {
  const { read, utils } = await import('xlsx')
  const buffer = await file.arrayBuffer()
  const workbook = read(buffer, { type: 'array' })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  const raw = utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' })
  const headerless = raw.length > 0 && (hasHeaderRow === undefined ? firstRowIsData(raw[0]) : !hasHeaderRow)
  if (raw.length < (headerless ? 1 : 2)) return { headers: [], rows: [], headerless }
  const dataRows = headerless ? raw : raw.slice(1)
  // Keep the header row positional. A sheet with a blank column (or a stray
  // trailing one) used to have its empty headers filtered out while the data
  // cells stayed put, shifting every later column's values one place left —
  // priority silently received the category, city received the address, etc.
  // So pair each header with its own index first, THEN drop the blanks.
  const rawHeaders = headerless
    ? Array.from({ length: raw.reduce((n, r) => Math.max(n, r.length), 0) }, (_, i) =>
        dataRows.some(r => String(r[i] ?? '').trim()) ? `Column ${i + 1}` : '')
    : (raw[0] as any[]).map(h => String(h ?? '').trim())
  const cols = rawHeaders
    .map((name, index) => ({ name, index }))
    .filter(c => c.name)
  // Duplicate header names would collapse onto one key and lose a column; make
  // them unique so each still maps independently.
  const seen = new Map<string, number>()
  cols.forEach(c => {
    const n = seen.get(c.name) ?? 0
    seen.set(c.name, n + 1)
    if (n) c.name = `${c.name} (${n + 1})`
  })
  const headers = cols.map(c => c.name)
  const rows = dataRows
    .filter((r: any[]) => r.some(c => c !== '' && c != null))
    .map((r: any[]) =>
      cols.reduce((o, c) => ({ ...o, [c.name]: cleanCell(r[c.index]) }), {} as Record<string, string>)
    )
  return { headers, rows, headerless }
}

// The DB only rejects repeat phones/emails, so a re-upload without those columns
// would copy every lead. Company + city catches that; a missing city on either
// side counts as a match, while the same name in another city is a separate branch.
const normLeadPart = (v?: string | null) => (v ?? '').trim().toLowerCase()

function rememberLead(known: Map<string, Set<string>>, company?: string | null, city?: string | null) {
  const key = normLeadPart(company)
  if (!known.has(key)) known.set(key, new Set())
  known.get(key)!.add(normLeadPart(city))
}

function isKnownLead(known: Map<string, Set<string>>, company?: string | null, city?: string | null) {
  const cities = known.get(normLeadPart(company))
  if (!cities) return false
  const c = normLeadPart(city)
  return !c || cities.has('') || cities.has(c)
}

const CRM_FIELDS = [
  'company_name', 'name', 'phone', 'email', 'alt_phone', 'alt_email', 'city', 'state', 'address',
  'zip_code', 'country', 'website_url', 'social_url', 'whatsapp_number',
  'gmb_url', 'gmb_review_rating', 'number_of_reviews', 'gmb_category',
  'source', 'priority', 'notes', '— Skip —',
]

interface Stats { total: number; newCt: number; gmb: number; demo: number; closed: number; social: number }
interface Filters { tab: string; q: string; src: string; status: string; assignee: string; state: string; tz: string }

interface Props {
  leads: Lead[]
  stats: Stats
  states: string[]
  totalCount: number
  page: number
  perPage: number
  filters: Filters
  agents: Profile[]
  profile: Profile
  userId: string
  filterBanner?: string
  sortCallable: boolean
  callWindow: { start: string; end: string }
}

export function LeadsPageClient({
  leads, stats, states, totalCount, page, perPage, filters, agents, profile, userId, filterBanner,
  sortCallable, callWindow,
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [searchInput, setSearchInput]   = useState(filters.q)
  const [selectedIds, setSelectedIds]   = useState<Set<string>>(new Set())
  const [loadingEdit, setLoadingEdit]   = useState(false)

  // Add / Edit modal
  const [showAdd, setShowAdd]         = useState(false)
  const [editLead, setEditLead]       = useState<Lead | null>(null)

  // Bulk import modal
  const [showImport, setShowImport]   = useState(false)
  const [importStep, setImportStep]   = useState(1)
  const [csvFile, setCsvFile]         = useState<File | null>(null)
  const [csvHeaders, setCsvHeaders]   = useState<string[]>([])
  const [csvHeaderless, setCsvHeaderless] = useState(false)
  const [csvRows, setCsvRows]         = useState<Record<string, string>[]>([])
  const [fieldMap, setFieldMap]       = useState<Record<string, string>>({})
  const [importing, setImporting]     = useState(false)
  const [parseError, setParseError]   = useState<string | null>(null)
  const [importResult, setImportResult] = useState<{ ok: number; dup: number; err: number; log: string[] } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Keep the search box in sync when the URL changes elsewhere (e.g. "Clear filter").
  // Only for changes we did NOT make ourselves: when our own debounced search
  // lands, the user has often typed more since, and overwriting the box with
  // the (older, trimmed) URL value would eat those keystrokes.
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pushedQ = useRef(filters.q)
  useEffect(() => {
    if (filters.q === pushedQ.current) return
    pushedQ.current = filters.q
    if (searchTimer.current) clearTimeout(searchTimer.current)
    setSearchInput(filters.q)
  }, [filters.q])

  // ── URL-driven filtering ───────────────────────────────────────
  // The server reads these params and returns the matching page, so filters /
  // search / paging never load the whole table into the browser.
  function setParams(updates: Record<string, string | null>, resetPage = true) {
    const params = new URLSearchParams(searchParams.toString())
    if (resetPage) params.delete('page')
    for (const [k, v] of Object.entries(updates)) {
      if (v) params.set(k, v)
      else params.delete(k)
    }
    const qs = params.toString()
    router.push(qs ? `/leads?${qs}` : '/leads')
  }

  function onSearchChange(v: string) {
    setSearchInput(v)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      const q = v.trim()
      if (q === pushedQ.current) return   // e.g. only a trailing space was added
      pushedQ.current = q
      setParams({ q: q || null })
    }, 350)
  }

  const [showFilters, setShowFilters] = useState(false)
  const activeFilterCount = [filters.src, filters.status, filters.assignee, filters.state, filters.tz, sortCallable].filter(Boolean).length

  const totalPages = Math.max(1, Math.ceil(totalCount / perPage))
  const anyFilter = Boolean(searchInput || filters.src || filters.status || filters.assignee || filters.state || filters.tz || (filters.tab && filters.tab !== 'all'))

  // ── Tabs (counts come from server-side aggregates) ─────────────
  const tabs = [
    { id: 'all',    label: `All Leads (${stats.total})` },
    { id: 'new',    label: `New (${stats.newCt})` },
    { id: 'gmb',    label: `GMB (${stats.gmb})` },
    { id: 'social', label: `Social (${stats.social})` },
    { id: 'other',  label: `Other (${stats.total - stats.gmb - stats.social})` },
  ]

  function goToPage(p: number) {
    setParams({ page: String(Math.min(Math.max(1, p), totalPages)) }, false)
  }

  // ── Bulk select (current page) ─────────────────────────────────
  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? new Set(leads.map(l => l.id)) : new Set())
  }

  // ── Bulk assign ────────────────────────────────────────────────
  // Only admins and sales managers can reassign leads to someone else; a
  // sales_agent's RLS pins assigned_agent_id to themselves so the DB would
  // reject it. The picker is scoped by assignableAgents() (manager → own team),
  // and migration 067's WITH CHECK is the hard backstop if the UI is ever wrong.
  const canAssign = profile.role === 'admin' || profile.role === 'sales_manager'
  const assignable = assignableAgents(agents, profile.role, userId)
  const [assigning, setAssigning] = useState(false)

  async function bulkAssign(agentId: string) {
    if (!agentId || selectedIds.size === 0) return
    const ids = [...selectedIds]
    const agent = agents.find(a => a.id === agentId)
    setAssigning(true)

    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()

    const { error } = await supabase
      .from('leads')
      .update({ assigned_agent_id: agentId, updated_at: new Date().toISOString() })
      .in('id', ids)

    if (error) {
      setAssigning(false)
      toast.error(`Failed to assign leads: ${error.message}`)
      return
    }

    // Lead-level history + a single roll-up notification to the new owner.
    await supabase.from('activity_logs').insert(
      ids.map(id => ({
        lead_id: id, user_id: userId,
        action: 'Lead Reassigned',
        details: `Bulk-assigned to ${agent?.full_name ?? 'agent'}`,
      }))
    )
    if (agentId !== userId) {
      await supabase.from('notifications').insert({
        user_id: agentId,
        title: 'Leads Assigned to You',
        message: `${ids.length} lead${ids.length !== 1 ? 's have' : ' has'} been assigned to you.`,
        type: 'info',
      })
    }

    setAssigning(false)
    setSelectedIds(new Set())
    toast.success(`Assigned ${ids.length} lead${ids.length !== 1 ? 's' : ''} to ${agent?.full_name ?? 'agent'}`)
    router.refresh()
  }

  // ── Bulk status change ─────────────────────────────────────────
  // Open to every role that can edit leads. RLS decides which of the selected
  // rows this user may actually update (agents: their own leads; managers: own
  // team + unassigned; admins: all). Rows RLS filters out are reported as skipped.
  const [pendingStatus, setPendingStatus] = useState('')
  const [statusing, setStatusing] = useState(false)

  async function bulkStatus(next: string) {
    if (!next || selectedIds.size === 0) return
    const selected = leads.filter(l => selectedIds.has(l.id))
    // Leads already in the target status need no change.
    const ids = selected.filter(l => l.status !== next).map(l => l.id)
    const prevById = new Map(selected.map(l => [l.id, l.status]))
    if (ids.length === 0) {
      setPendingStatus('')
      toast.info(`All selected leads are already "${next}"`)
      return
    }
    setStatusing(true)

    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()

    const { data: updated, error } = await supabase
      .from('leads')
      .update({ status: next, updated_at: new Date().toISOString() })
      .in('id', ids)
      .select('id, company_name, name')

    if (error) {
      setStatusing(false)
      toast.error(`Failed to update status: ${error.message}`)
      return
    }

    const done = updated ?? []
    if (done.length > 0) {
      await supabase.from('activity_logs').insert(
        done.map(l => ({
          lead_id: l.id, user_id: userId,
          action: 'Status Changed',
          details: `Status changed from "${prevById.get(l.id)}" to "${next}" (bulk update)`,
        }))
      )

      // One roll-up alert to developers for the statuses they act on, instead
      // of the per-lead notification a single change sends.
      if (next === 'Demo Scheduled' || next === 'Revision') {
        const { data: devs } = await supabase.from('profiles').select('id').eq('role', 'developer')
        if (devs?.length) {
          const names = done.slice(0, 5).map(l => l.company_name || l.name).join(', ')
          const more = done.length > 5 ? ` and ${done.length - 5} more` : ''
          await supabase.from('notifications').insert(
            devs.map(d => ({
              user_id: d.id,
              title: next === 'Demo Scheduled' ? 'Demo Scheduled' : 'Revision Requested',
              message: `${done.length} lead${done.length !== 1 ? 's' : ''} moved to ${next}: ${names}${more}.`,
              type: 'info',
            }))
          )
        }
      }
    }

    const skipped = ids.length - done.length
    setStatusing(false)
    setPendingStatus('')
    setSelectedIds(new Set())
    if (done.length > 0) {
      toast.success(`Updated ${done.length} lead${done.length !== 1 ? 's' : ''} to "${next}"`)
    }
    if (skipped > 0) {
      toast.warning(`${skipped} lead${skipped !== 1 ? 's were' : ' was'} skipped: you can only change leads you're allowed to edit.`)
    }
    router.refresh()
  }

  // Edit needs every column; the list query is narrowed, so fetch the full row.
  async function openEdit(id: string) {
    setLoadingEdit(true)
    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()
    const { data } = await supabase.from('leads').select('*').eq('id', id).single()
    setLoadingEdit(false)
    if (data) setEditLead(data as Lead)
  }

  // ── File upload (CSV / Excel) ──────────────────────────────────
  async function handleCsvFile(file: File, hasHeaderRow?: boolean) {
    setCsvFile(file)
    setParseError(null)
    try {
      const { headers, rows, headerless } = await parseFile(file, hasHeaderRow)
      if (headers.length === 0) {
        setParseError('Could not read file — it needs at least one row of leads.')
        setImportStep(1)
        return
      }
      setCsvHeaders(headers)
      setCsvRows(rows)
      setCsvHeaderless(headerless)
      const auto: Record<string, string> = {}
      headers.forEach(h => {
        const hl = h.toLowerCase().replace(/[\s_\-]+/g, ' ').trim()
        if (
          hl.includes('business') || hl.includes('company') ||
          hl.includes('client') || hl.includes('salon') ||
          hl.includes('store') || hl.includes('shop') ||
          hl.includes('restaurant') || hl.includes('organisation') ||
          hl.includes('organization') || hl === 'title' ||
          hl === 'account' || hl.includes('brand')
        ) auto[h] = 'company_name'
        else if (
          hl === 'name' || hl === 'full name' || hl === 'fullname' ||
          hl.includes('contact') || hl.includes('owner') || hl.includes('person')
        ) auto[h] = 'name'
        else if (hl.includes('phone') || hl.includes('mobile') || hl.includes('tel') || hl.includes('cell')) {
          // "phone 2", "alt phone", "secondary phone"… → extra number, not the primary
          auto[h] = /\b(2|3|4|alt|alternate|second(ary)?|other|additional)\b/.test(hl) ? 'alt_phone' : 'phone'
        }
        else if (hl.includes('email')) {
          auto[h] = /\b(2|3|4|alt|alternate|second(ary)?|other|additional)\b/.test(hl) ? 'alt_email' : 'email'
        }
        else if (hl === 'city' || hl.includes('town') || hl.includes('suburb')) auto[h] = 'city'
        else if (hl === 'state' || hl.includes('province') || hl === 'region') auto[h] = 'state'
        else if (hl.includes('zip') || hl.includes('postal') || hl.includes('postcode')) auto[h] = 'zip_code'
        else if (hl === 'country' || hl.includes('nation')) auto[h] = 'country'
        else if (hl.includes('address')) auto[h] = 'address'
        else if (hl.includes('whatsapp')) auto[h] = 'whatsapp_number'
        else if (hl.includes('facebook') || hl.includes('instagram') || hl.includes('linkedin') || hl.includes('twitter') || hl.includes('social')) auto[h] = 'social_url'
        // Rating / reviews / category before the GMB-link catch-all: headers like
        // "gmb_review_rating" and "gmb_category" contain "gmb" and were all being
        // mapped to the Maps link, so the last one overwrote the real URL.
        else if (hl.includes('rating') || hl === 'stars' || hl === 'score') auto[h] = 'gmb_review_rating'
        else if (hl.includes('review') || hl.includes('reviews')) auto[h] = 'number_of_reviews'
        else if (hl.includes('category') || hl.includes('industry') || hl.includes('niche')) auto[h] = 'gmb_category'
        else if (hl.includes('gmb') || hl.includes('google') || hl.includes('map')) auto[h] = 'gmb_url'
        else if (hl.includes('website') || hl.includes('web') || hl.includes('url') || hl.includes('site')) auto[h] = 'website_url'
        else if (hl.includes('source') || hl.includes('lead from') || hl.includes('channel')) auto[h] = 'source'
        else if (hl.includes('priority')) auto[h] = 'priority'
        else if (hl.includes('note') || hl.includes('comment') || hl.includes('remark')) auto[h] = 'notes'
        else auto[h] = '— Skip —'
      })
      setFieldMap(headerless ? guessFieldsFromValues(headers, rows) : auto)
      setImportStep(2)
    } catch (e: any) {
      setParseError(e.message || 'Failed to read file.')
    }
  }

  async function runImport() {
    setImporting(true)
    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()
    let ok = 0, dup = 0, err = 0
    const log: string[] = []
    const imported: ImportedLeadRow[] = []
    const fileName = csvFile?.name || 'an uploaded file'

    const { slugify } = await import('@/lib/utils')
    const importAssignSelf = profile.role === 'agent' || profile.role === 'sales_agent'

    // Page through existing leads: selects are capped at 1000 rows.
    const known = new Map<string, Set<string>>()
    // Phone keys (digits only — same rule as the DB index in migration 118), so a
    // number already on file in another format is caught as a duplicate too.
    const knownPhones = new Set<string>()
    const addPhone = (v?: string | null) => { const k = phoneKey(v); if (k.length >= 7) knownPhones.add(k) }
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from('leads')
        .select('company_name, city, phone, alt_phones')
        .order('id')
        .range(from, from + 999)
      if (error) {
        toast.error('Could not check for duplicates, so nothing was imported. Please try again.')
        setImporting(false)
        return
      }
      data.forEach(l => {
        rememberLead(known, l.company_name, l.city)
        addPhone(l.phone)
        if (Array.isArray(l.alt_phones)) l.alt_phones.forEach((p: { value?: string }) => addPhone(p?.value))
      })
      if (data.length < 1000) break
    }

    for (let i = 0; i < csvRows.length; i++) {
      const row = csvRows[i]
      const record: Record<string, any> = { source: 'GMB', status: 'New', priority: 'Normal', created_by: userId }
      // An agent's bulk import stays with that agent. Setting it explicitly skips the
      // round-robin trigger (migration 046), which only fires when no agent is set.
      if (importAssignSelf) record.assigned_agent_id = userId
      // Several columns can map to alt_phone / alt_email — collect them all.
      const altPhones: string[] = []
      const altEmails: string[] = []
      Object.entries(fieldMap).forEach(([csvCol, crmField]) => {
        if (crmField === '— Skip —' || !row[csvCol]) return
        if (crmField === 'alt_phone')      altPhones.push(row[csvCol])
        else if (crmField === 'alt_email') altEmails.push(row[csvCol])
        else record[crmField] = row[csvCol]
      })
      if (altPhones.length) record.alt_phones = altPhones.map(v => ({ value: v, label: 'Other' }))
      if (altEmails.length) record.alt_emails = altEmails.map(v => ({ value: v, label: 'Other' }))
      if (!record.company_name) { err++; log.push(`Row ${i + 2}: Missing company name — skipped`); continue }
      const rowPhoneKey = phoneKey(record.phone)
      if (rowPhoneKey.length >= 7 && knownPhones.has(rowPhoneKey)) {
        dup++
        log.push(`Row ${i + 2}: Duplicate — phone ${record.phone} is already on another lead (skipped)`)
        continue
      }
      if (isKnownLead(known, record.company_name, record.city)) {
        dup++
        log.push(`Row ${i + 2}: Duplicate — ${record.company_name}${record.city ? `, ${record.city}` : ''} already exists (skipped)`)
        continue
      }
      if (!record.name) record.name = record.company_name
      // Mint the id here so the activity row can point at the lead without paying an
      // insert-returning round-trip for every row.
      record.id = crypto.randomUUID()
      record.slug = slugify(record.company_name) + '-' + Date.now() + i
      record.gmb_review_rating = record.gmb_review_rating ? parseFloat(record.gmb_review_rating) : null
      record.number_of_reviews = record.number_of_reviews ? parseInt(record.number_of_reviews) : null
      record.priority = normalizePriority(record.priority)
      const { error } = await supabase.from('leads').insert(record)
      if (error) {
        // The DB enforces uniqueness on company/phone/email; treat a constraint
        // hit as a duplicate (the browser no longer holds every lead to pre-check).
        const isDup = error.code === '23505' || /duplicate|unique/i.test(error.message)
        if (isDup) { dup++; log.push(`Row ${i + 2}: Duplicate — ${record.company_name} (skipped)`) }
        else { err++; log.push(`Row ${i + 2}: Error — ${error.message}`) }
      } else {
        ok++
        rememberLead(known, record.company_name, record.city)
        addPhone(record.phone)
        altPhones.forEach(addPhone)
        log.push(`Row ${i + 2}: Imported — ${record.company_name}`)
        imported.push({
          lead_id: record.id,
          user_id: userId,
          action: 'Lead Imported',
          details: `Imported from ${fileName} (row ${i + 2})`,
        })
      }
    }

    if (ok || dup || err) {
      const logError = await logImportActivity(supabase, imported, { userId, fileName, ok, dup, err })
      if (logError) log.push(`Note: leads imported, but the activity log failed — ${logError}`)
    }

    setImportResult({ ok, dup, err, log })
    setImportStep(3)
    setImporting(false)
    router.refresh()
  }

  function resetImport() {
    setCsvFile(null); setCsvHeaders([]); setCsvRows([]); setFieldMap({})
    setImportResult(null); setImportStep(1); setParseError(null)
    setShowImport(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const unmappedContactFields = ['phone', 'email'].filter(f => !Object.values(fieldMap).includes(f))

  const canEdit = profile.role !== 'developer'

  // ── Render ─────────────────────────────────────────────────────
  return (
    <div className="p-3 md:p-6 space-y-4 md:space-y-5">

      {/* Filter banner from Reports drill-down */}
      {filterBanner && (
        <div className="flex items-center gap-3 bg-orange-500/10 border border-orange-500/30 rounded-xl px-4 py-2.5">
          <Filter size={13} className="text-orange-400 shrink-0" />
          <span className="text-sm text-orange-300 font-medium flex-1">{filterBanner}</span>
          <Link href="/leads" className="text-xs text-slate-400 hover:text-slate-200 border border-slate-700 hover:border-slate-500 rounded-lg px-2.5 py-1 transition-colors">
            Clear filter
          </Link>
        </div>
      )}

      {/* Stats row — one swipeable strip on phones, compact 5-up grid on laptop,
          so the actual lead list starts near the top of the screen. */}
      <div className="-mx-3 px-3 flex gap-2 overflow-x-auto scrollbar-hide snap-x md:mx-0 md:px-0 md:grid md:grid-cols-5 md:gap-3 md:overflow-visible">
        {[
          { label: 'Total Leads',       val: stats.total,  sub: '+' + Math.min(stats.total, 6) + ' this week', accent: true },
          { label: 'New (Uncontacted)', val: stats.newCt,  sub: 'Needs follow-up',    color: 'text-indigo-400' },
          { label: 'GMB Source',        val: stats.gmb,    sub: `${stats.total ? Math.round(stats.gmb/stats.total*100) : 0}% of total`, color: 'text-green-400' },
          { label: 'Demo Scheduled',    val: stats.demo,   sub: 'This week',          color: 'text-purple-400' },
          { label: 'Closed Won',        val: stats.closed, sub: 'This month',         color: 'text-emerald-400' },
        ].map(s => (
          <div key={s.label} className={cn(
            'bg-slate-900 border rounded-xl px-3 py-2.5 md:px-4 shrink-0 min-w-[8.5rem] snap-start md:min-w-0',
            s.accent ? 'border-orange-500/30' : 'border-slate-800'
          )}>
            <p className="text-[11px] text-slate-500 uppercase tracking-wider truncate">{s.label}</p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <p className={cn('text-xl font-semibold tracking-tight tabular-nums', s.accent ? 'text-orange-400' : s.color)}>{s.val}</p>
              <p className="text-[11px] text-slate-500 truncate">{s.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1 w-full overflow-x-auto scrollbar-hide md:w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setParams({ tab: t.id === 'all' ? null : t.id })}
            className={cn(
              'px-3 md:px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              filters.tab === t.id
                ? 'bg-slate-700 text-slate-100'
                : 'text-slate-500 hover:text-slate-300'
            )}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[160px] md:min-w-[200px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={searchInput} onChange={e => onSearchChange(e.target.value)}
            placeholder="Search name, company, city, phone…"
            aria-label="Search leads"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2.5 md:py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 focus:border-orange-500"
          />
        </div>
        {/* Phones: filters collapse behind one button (badge = how many are set) */}
        <button
          type="button"
          onClick={() => setShowFilters(v => !v)}
          aria-expanded={showFilters}
          className={cn(
            'md:hidden inline-flex items-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-medium border transition-colors cursor-pointer',
            showFilters || activeFilterCount > 0
              ? 'bg-orange-500/15 border-orange-500/50 text-orange-300'
              : 'bg-slate-900 border-slate-700 text-slate-400'
          )}>
          <Filter size={14} aria-hidden="true" /> Filters
          {activeFilterCount > 0 && (
            <span className="ml-0.5 rounded-full bg-orange-500 text-white text-[11px] font-bold px-1.5 leading-4">{activeFilterCount}</span>
          )}
        </button>
        {canEdit && (
          <Button size="sm" className="md:hidden min-h-11" onClick={() => setShowAdd(true)} aria-label="Add lead">
            <Plus size={15} />
          </Button>
        )}
        {/* md:contents → on laptop these sit inline in the toolbar as before */}
        <div className={cn('w-full grid grid-cols-2 gap-2 md:contents', !showFilters && 'hidden')}>
        {[
          { key: 'src',      val: filters.src,      opts: ['GMB','Facebook','LinkedIn','WhatsApp','Referral','Cold Call','Website Form','Other'], placeholder: 'All Sources' },
          { key: 'status',   val: filters.status,   opts: STATUSES, placeholder: 'All Status' },
          { key: 'assignee', val: filters.assignee, opts: ['unassigned', ...agents.map(a => a.id)], labels: ['Unassigned', ...agents.map(a => a.full_name)], placeholder: 'All Agents' },
          { key: 'state',    val: filters.state,    opts: states as string[], placeholder: 'All States' },
          { key: 'tz',       val: filters.tz,       opts: [...US_TIMEZONES.map(t => t.tz), 'none'], labels: [...US_TIMEZONES.map(t => t.label), 'No Time Zone (ZIP unknown)'], placeholder: 'All Time Zones' },
        ].map((f, i) => (
          <select key={i} value={f.val} onChange={e => setParams({ [f.key]: e.target.value || null })}
            aria-label={f.placeholder}
            className="min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 md:py-2 text-sm text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 focus:border-orange-500 cursor-pointer">
            <option value="">{f.placeholder}</option>
            {f.opts.map((o, j) => <option key={o} value={o}>{f.labels ? f.labels[j] : o}</option>)}
          </select>
        ))}
        <button
          type="button"
          onClick={() => setParams({ sort: sortCallable ? null : 'callable' })}
          aria-pressed={sortCallable}
          title="Sort leads it's currently past the local calling time for to the top"
          className={cn(
            'col-span-2 justify-center inline-flex items-center gap-1.5 rounded-lg px-3 py-2.5 md:py-2 text-sm font-medium border transition-colors cursor-pointer',
            sortCallable
              ? 'bg-orange-500/15 border-orange-500/50 text-orange-300'
              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500'
          )}>
          <Phone size={13} /> Call-ready first
        </button>
        </div>
        {canEdit && <>
          <Button variant="ghost" size="sm" className="hidden md:inline-flex" onClick={() => setShowImport(true)}>
            <Upload size={13} /> Bulk Import
          </Button>
          <Button size="sm" className="hidden md:inline-flex" onClick={() => setShowAdd(true)}>
            <Plus size={13} /> Add Lead
          </Button>
        </>}
      </div>

      {/* Bulk action bar — appears when leads are selected. Status change for
          every editing role; assign only for admins and sales managers. */}
      {canEdit && selectedIds.size > 0 && (
        <div className="flex items-center gap-3 flex-wrap bg-orange-500/10 border border-orange-500/30 rounded-xl px-4 py-2.5">
          <span className="text-sm font-medium text-orange-300">
            {selectedIds.size} selected
          </span>
          {pendingStatus ? (
            <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Confirm status change">
              <span className="text-sm text-slate-200">
                Change {selectedIds.size} lead{selectedIds.size !== 1 ? 's' : ''} to{' '}
                <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium', STATUS_CLS[pendingStatus] || 'bg-slate-700 text-slate-300')}>{pendingStatus}</span>?
              </span>
              <button
                type="button"
                disabled={statusing}
                onClick={() => bulkStatus(pendingStatus)}
                className="text-xs font-medium text-white bg-orange-600 hover:bg-orange-500 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {statusing && <Loader2 size={12} className="animate-spin" />}
                {statusing ? 'Updating…' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={statusing}
                onClick={() => setPendingStatus('')}
                className="text-xs text-slate-300 hover:text-slate-100 border border-slate-700 hover:border-slate-500 rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          ) : (
            <select
              value=""
              onChange={e => setPendingStatus(e.target.value)}
              aria-label="Change status of selected leads"
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 focus:border-orange-500 min-w-[160px] cursor-pointer"
            >
              <option value="">Change status…</option>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          {canAssign && !pendingStatus && <div className="flex items-center gap-2">
            <UserCheck size={14} className="text-slate-400 shrink-0" />
            <select
              defaultValue=""
              disabled={assigning}
              onChange={e => { const v = e.target.value; if (v) bulkAssign(v); e.target.value = '' }}
              aria-label="Assign selected leads to agent"
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 focus:border-orange-500 min-w-[180px] disabled:opacity-50 cursor-pointer"
            >
              <option value="">{assigning ? 'Assigning…' : 'Assign to agent…'}</option>
              {assignable.map(a => (
                <option key={a.id} value={a.id}>
                  {a.full_name}{a.id === userId ? ' (me)' : ''}
                </option>
              ))}
            </select>
            {assigning && <Loader2 size={14} className="text-orange-400 animate-spin" />}
          </div>}
          <button
            onClick={() => { setSelectedIds(new Set()); setPendingStatus('') }}
            className="text-xs text-slate-400 hover:text-slate-200 border border-slate-700 hover:border-slate-500 rounded-lg px-2.5 py-1 transition-colors ml-auto"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* Lead list */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">

        {/* Phones: one card per lead — name, where, when to call, status, and a call button */}
        <ul className="md:hidden divide-y divide-slate-800">
          {leads.map(lead => {
            const sub = sameText(lead.company_name, lead.name) ? null : lead.company_name
            return (
              <li key={lead.id} className={cn('flex gap-3 px-3 py-3', selectedIds.has(lead.id) && 'bg-orange-900/10')}>
                {canEdit && (
                  <input type="checkbox" className="accent-orange-500 w-4 h-4 mt-1 shrink-0 cursor-pointer"
                    aria-label={`Select ${lead.name}`}
                    checked={selectedIds.has(lead.id)}
                    onChange={e => {
                      const n = new Set(selectedIds)
                      e.target.checked ? n.add(lead.id) : n.delete(lead.id)
                      setSelectedIds(n)
                    }} />
                )}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/leads/${lead.id}`} className="min-w-0 font-semibold text-slate-100 text-[15px] leading-snug hover:text-orange-400">
                      {lead.name}
                      {sub && <span className="block text-xs font-normal text-slate-500 truncate">{sub}</span>}
                    </Link>
                    {lead.lead_number ? (
                      <span className="shrink-0 font-mono text-[11px] text-slate-500 mt-0.5">NVL-{String(lead.lead_number).padStart(3, '0')}</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
                    {lead.city && <span>{lead.city}</span>}
                    <SourceBadge source={lead.source} />
                    {lead.priority && lead.priority !== 'Normal' && (
                      <span className={cn('font-semibold', PRIORITY_CLS[lead.priority])}>↑ {lead.priority}</span>
                    )}
                    {lead.gmb_review_rating ? <span className="text-yellow-400">★ {lead.gmb_review_rating}</span> : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <CallWindowBadge timeZone={(lead as Lead & { timezone?: string }).timezone} windowStart={callWindow.start} windowEnd={callWindow.end} />
                    {canEdit ? <StatusCell lead={lead} userId={userId} /> : <StatusBadge status={lead.status} />}
                  </div>
                </div>
                {lead.phone && (
                  <div className="shrink-0 self-center [&>button]:min-h-11 [&>button]:px-3">
                    <DialButton leadId={lead.id} phone={lead.phone} name={lead.name} />
                  </div>
                )}
              </li>
            )
          })}
          {leads.length === 0 && (
            <li className="px-4 py-12 text-center text-slate-500 text-sm">
              {anyFilter ? 'No leads match your filters.' : 'No leads yet. Add your first lead!'}
            </li>
          )}
        </ul>

        {/* Laptop+: table. Lower-value columns (Website, Last Seen, Added) only on
            wide screens so the table fits a laptop without sideways scrolling. */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-800/60">
              <tr>
                {canEdit && (
                  <th scope="col" className="w-9 px-3 py-2.5 border-b border-slate-800">
                    <input type="checkbox" className="accent-orange-500 w-3.5 h-3.5 cursor-pointer"
                      aria-label="Select all leads"
                      onChange={e => toggleAll(e.target.checked)} />
                  </th>
                )}
                {([
                  ['Lead', ''], ['Source', ''], ['Location', ''], ['Call Window', ''],
                  ['Website', 'hidden 2xl:table-cell'], ['GMB Rating', ''], ['Last Seen', 'hidden 2xl:table-cell'],
                  ['Status', ''], ['Assigned', ''], ['Added', 'hidden 2xl:table-cell'], ['', ''],
                ] as const).map(([h, cls], i) => (
                  <th scope="col" key={i} className={cn('text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-3 py-2.5 whitespace-nowrap border-b border-slate-800', cls)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leads.map(lead => {
                const sub = sameText(lead.company_name, lead.name) ? null : lead.company_name
                return (
                <tr key={lead.id} className={cn(
                  'border-b border-slate-800/60 hover:bg-slate-800/30 transition-colors',
                  selectedIds.has(lead.id) && 'bg-orange-900/10'
                )}>
                  {canEdit && (
                    <td className="px-3 py-2">
                      <input type="checkbox" className="accent-orange-500 w-3.5 h-3.5 cursor-pointer"
                        aria-label={`Select ${lead.name}`}
                        checked={selectedIds.has(lead.id)}
                        onChange={e => {
                          const n = new Set(selectedIds)
                          e.target.checked ? n.add(lead.id) : n.delete(lead.id)
                          setSelectedIds(n)
                        }} />
                    </td>
                  )}
                  <td className="px-3 py-2 max-w-[260px]">
                    <Link href={`/leads/${lead.id}`} className="block font-semibold text-slate-100 text-sm hover:text-orange-400 transition-colors truncate" title={lead.name}>{lead.name}</Link>
                    <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 min-w-0">
                      {lead.lead_number ? (
                        <span className="font-mono text-[11px] text-orange-400/80 shrink-0">NVL-{String(lead.lead_number).padStart(3, '0')}</span>
                      ) : null}
                      {sub && <span className="truncate">{sub}</span>}
                      {lead.priority && lead.priority !== 'Normal' && (
                        <span className={cn('font-semibold shrink-0', PRIORITY_CLS[lead.priority])}>↑ {lead.priority}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <SourceBadge source={lead.source} />
                  </td>
                  <td className="px-3 py-2 text-sm text-slate-400 whitespace-nowrap">
                    {lead.city || <span className="text-slate-600">—</span>}
                  </td>
                  <td className="px-3 py-2">
                    <CallWindowBadge
                      timeZone={(lead as any).timezone}
                      windowStart={callWindow.start}
                      windowEnd={callWindow.end}
                    />
                  </td>
                  <td className="px-3 py-2 max-w-[160px] hidden 2xl:table-cell">
                    {lead.website_url
                      ? <a href={ensureHttps(lead.website_url)} target="_blank" rel="noreferrer" title={lead.website_url}
                          className="text-xs text-blue-400 hover:text-blue-300 hover:underline block truncate">
                          {lead.website_url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                        </a>
                      : <span className="text-slate-600 text-xs">No website</span>
                    }
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <StarRating rating={lead.gmb_review_rating} />
                    {lead.number_of_reviews ? (
                      <p className="text-xs text-slate-600 mt-0.5">({lead.number_of_reviews} reviews)</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-500 hidden 2xl:table-cell">
                    {lead.gmb_last_seen ? new Date(lead.gmb_last_seen).toLocaleDateString('en-GB', { day:'numeric', month:'short' }) : '—'}
                  </td>
                  <td className="px-3 py-2">
                    {canEdit
                      ? <StatusCell lead={lead} userId={userId} />
                      : <StatusBadge status={lead.status} />}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-400 whitespace-nowrap">
                    {(lead as any).assigned_agent?.full_name || <span className="text-slate-600">—</span>}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-500 hidden 2xl:table-cell whitespace-nowrap">
                    {formatDate(lead.created_at)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <Link href={`/leads/${lead.id}`}
                        aria-label={`View ${lead.name}`}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-700 text-slate-500 hover:text-slate-200 hover:border-slate-500 transition-colors">
                        <Eye size={14} aria-hidden="true" />
                      </Link>
                      {canEdit && (
                        <button onClick={() => openEdit(lead.id)} disabled={loadingEdit}
                          aria-label={`Edit ${lead.name}`}
                          className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-700 text-slate-500 hover:text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-50 cursor-pointer">
                          <Edit2 size={14} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                )
              })}
              {leads.length === 0 && (
                <tr>
                  <td colSpan={13} className="px-4 py-12 text-center text-slate-500">
                    {anyFilter ? 'No leads match your filters.' : 'No leads yet. Add your first lead!'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between gap-2 px-3 md:px-4 py-3 border-t border-slate-800 text-xs text-slate-500">
          <span>Showing {totalCount === 0 ? 0 : (page - 1) * perPage + 1}–{Math.min(page * perPage, totalCount)} of {totalCount} leads</span>
          <div className="flex items-center gap-1">
            <button onClick={() => goToPage(page - 1)} disabled={page === 1}
              aria-label="Previous page"
              className="w-8 h-8 flex items-center justify-center rounded border border-slate-700 text-slate-400 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed">
              <ChevronLeft size={13} aria-hidden="true" />
            </button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              const p = page <= 3 ? i + 1 : page - 2 + i
              if (p > totalPages) return null
              return (
                <button key={p} onClick={() => goToPage(p)}
                  aria-label={`Page ${p}`}
                  aria-current={p === page ? 'page' : undefined}
                  className={cn('w-8 h-8 flex items-center justify-center rounded border text-xs',
                    p === page ? 'border-orange-500 text-orange-400 bg-orange-900/20' : 'border-slate-700 text-slate-400 hover:bg-slate-800')}>
                  {p}
                </button>
              )
            })}
            <button onClick={() => goToPage(page + 1)} disabled={page >= totalPages}
              aria-label="Next page"
              className="w-8 h-8 flex items-center justify-center rounded border border-slate-700 text-slate-400 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed">
              <ChevronRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Add Lead Modal ─────────────────────────────────────── */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" onClick={() => setShowAdd(false)}>
          <div role="dialog" aria-modal="true" aria-label="Add New Lead" className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 flex-shrink-0">
              <div>
                <p className="text-base font-semibold text-slate-100">Add New Lead</p>
                <p className="text-xs text-slate-500 mt-0.5">Fill all required fields. GMB fields auto-populate when URL is entered.</p>
              </div>
              <button onClick={() => setShowAdd(false)} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500">
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-4">
              <LeadForm
                agents={agents}
                userId={userId}
                userRole={profile.role}
                onSuccess={() => { setShowAdd(false); router.refresh() }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Lead Modal ────────────────────────────────────── */}
      {editLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" onClick={() => setEditLead(null)}>
          <div role="dialog" aria-modal="true" aria-label="Edit Lead" className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 flex-shrink-0">
              <div>
                <p className="text-base font-semibold text-slate-100">Edit Lead</p>
                <p className="text-xs text-slate-500 mt-0.5">{editLead.company_name}</p>
              </div>
              <button onClick={() => setEditLead(null)} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500">
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-4">
              <LeadForm
                lead={editLead}
                agents={agents}
                userId={userId}
                userRole={profile.role}
                onSuccess={() => { setEditLead(null); router.refresh() }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Bulk Import Modal ──────────────────────────────────── */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" onClick={resetImport}>
          <div role="dialog" aria-modal="true" aria-label="Bulk Import Leads" className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 flex-shrink-0">
              <div>
                <p className="text-base font-semibold text-slate-100">Bulk Import Leads</p>
                <p className="text-xs text-slate-500 mt-0.5">Upload CSV · Map columns · Preview · Import</p>
              </div>
              <button onClick={resetImport} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500">
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-4">

              {/* Step 1: Upload */}
              {importStep === 1 && (
                <div className="space-y-4">
                  <div
                    onClick={() => fileRef.current?.click()}
                    className="border-2 border-dashed border-slate-700 hover:border-orange-500 rounded-xl p-10 text-center cursor-pointer transition-colors group"
                  >
                    <Upload size={32} className="text-slate-600 group-hover:text-orange-500 mx-auto mb-3 transition-colors" />
                    <p className="text-sm font-medium text-slate-300 mb-1">Drop your CSV or Excel file here</p>
                    <p className="text-xs text-slate-500">Supports .csv, .xlsx, .xls · Max 1,000 rows per import</p>
                    <Button size="sm" variant="ghost" className="mt-3">Browse File</Button>
                    <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden"
                      onChange={e => { if (e.target.files?.[0]) handleCsvFile(e.target.files[0]) }} />
                  </div>

                  {parseError && (
                    <div className="flex items-center gap-2 text-xs text-red-400 bg-red-900/20 border border-red-800/40 rounded-lg px-3 py-2.5">
                      <AlertCircle size={13} className="flex-shrink-0" />
                      {parseError}
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Download Templates</p>
                    <div className="flex gap-2">
                      {['GMB Template (.csv)', 'Cold Call Template (.csv)', 'Full Template (.xlsx)'].map(t => (
                        <button key={t} onClick={() => handleTemplateDownload(t)} className="flex items-center gap-1.5 text-xs text-slate-400 border border-slate-700 rounded-lg px-3 py-2 hover:border-slate-500 hover:text-slate-200 transition-colors">
                          <Download size={11} /> {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Map + Preview */}
              {importStep === 2 && (
                <div className="space-y-4">
                  {!Object.values(fieldMap).includes('company_name') && (
                    <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-900/20 border border-amber-800/40 rounded-lg px-3 py-2.5">
                      <AlertCircle size={13} className="flex-shrink-0" />
                      <span><strong>No column mapped to Company Name.</strong> Find the column with the business name and map it to <em>company_name</em> below — it&apos;s required.</span>
                    </div>
                  )}
                  <div className="bg-slate-800 rounded-xl overflow-hidden border border-slate-700">
                    <div className="flex items-center justify-between px-4 py-2.5 bg-slate-700/50 border-b border-slate-700">
                      <span className="text-xs font-medium text-slate-300">{csvFile?.name} · {csvRows.length} rows detected</span>
                      <span className="text-xs text-green-400 font-medium">File valid</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr>
                            {csvHeaders.slice(0, 6).map(h => (
                              <th scope="col" key={h} className="px-3 py-2 text-left text-slate-500 border-b border-slate-700 font-medium">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {csvRows.slice(0, 3).map((row, i) => (
                            <tr key={i} className="border-b border-slate-700/50">
                              {csvHeaders.slice(0, 6).map(h => (
                                <td key={h} className="px-3 py-2 text-slate-400 max-w-[100px] truncate">{row[h] || '—'}</td>
                              ))}
                            </tr>
                          ))}
                          {csvRows.length > 3 && (
                            <tr><td colSpan={6} className="px-3 py-2 text-slate-600">+ {csvRows.length - 3} more rows…</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Map CSV Columns to CRM Fields</p>
                      <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                        <input type="checkbox" className="accent-orange-500 w-3.5 h-3.5 cursor-pointer"
                          checked={!csvHeaderless}
                          onChange={e => { if (csvFile) handleCsvFile(csvFile, e.target.checked) }} />
                        First row is column names
                      </label>
                    </div>
                    {csvHeaderless && (
                      <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-900/20 border border-amber-800/40 rounded-lg px-3 py-2.5 mb-3">
                        <AlertCircle size={13} className="flex-shrink-0" />
                        <span>This file has no column names, so row 1 is imported as a lead. Mappings were guessed from the values — please check them.</span>
                      </div>
                    )}
                    <table className="w-full table-fixed text-xs">
                      <thead>
                        <tr className="bg-slate-800">
                          <th scope="col" className="w-[30%] text-left px-3 py-2 text-slate-500 font-semibold uppercase tracking-wide border border-slate-700">Your Column</th>
                          <th scope="col" className="w-[35%] text-left px-3 py-2 text-slate-500 font-semibold uppercase tracking-wide border border-slate-700">Sample</th>
                          <th scope="col" className="w-[35%] text-left px-3 py-2 text-slate-500 font-semibold uppercase tracking-wide border border-slate-700">Map to CRM Field</th>
                        </tr>
                      </thead>
                      <tbody>
                        {csvHeaders.map(h => (
                          <tr key={h} className={fieldMap[h] === 'company_name' ? 'bg-orange-900/10' : ''}>
                            <td title={h} className="px-3 py-2 font-mono text-slate-400 border border-slate-800 truncate">{h}</td>
                            <td title={csvRows[0]?.[h] || undefined} className="px-3 py-2 font-mono text-slate-500 border border-slate-800 truncate">{csvRows[0]?.[h] || '—'}</td>
                            <td className="px-3 py-2 border border-slate-800">
                              <select value={fieldMap[h] || '— Skip —'}
                                onChange={e => setFieldMap(prev => ({ ...prev, [h]: e.target.value }))}
                                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-orange-500">
                                {CRM_FIELDS.map(f => <option key={f}>{f}</option>)}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Step 3: Results */}
              {importStep === 3 && importResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-green-900/20 border border-green-800/30 rounded-xl p-4 text-center">
                      <p className="text-2xl font-bold text-green-400">{importResult.ok}</p>
                      <p className="text-xs text-slate-500 mt-1">Imported successfully</p>
                    </div>
                    <div className="bg-amber-900/20 border border-amber-800/30 rounded-xl p-4 text-center">
                      <p className="text-2xl font-bold text-amber-400">{importResult.dup}</p>
                      <p className="text-xs text-slate-500 mt-1">Duplicates skipped</p>
                    </div>
                    <div className="bg-red-900/20 border border-red-800/30 rounded-xl p-4 text-center">
                      <p className="text-2xl font-bold text-red-400">{importResult.err}</p>
                      <p className="text-xs text-slate-500 mt-1">Errors</p>
                    </div>
                  </div>
                  <div className="bg-slate-800 rounded-xl p-4 max-h-48 overflow-y-auto space-y-1">
                    <p className="text-xs font-semibold text-slate-300 mb-2">Import log</p>
                    {importResult.log.map((line, i) => (
                      <p key={i} className={cn('text-xs', line.includes('Imported') ? 'text-green-400' : line.includes('Duplicate') ? 'text-amber-400' : 'text-red-400')}>
                        {line.includes('Imported') ? '✓' : line.includes('Duplicate') ? '⚠' : '✗'} {line}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Stays in view while scrolling the mapping list, right above Import */}
            {importStep === 2 && unmappedContactFields.length > 0 && (
              <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-900/20 border-t border-amber-800/40 px-6 py-2.5 flex-shrink-0">
                <AlertCircle size={13} className="flex-shrink-0" />
                <span><strong>No column mapped to {unmappedContactFields.join(' or ')}.</strong> These leads will be imported without it. If your file has this column, map it below first.</span>
              </div>
            )}

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-800 flex justify-between items-center flex-shrink-0">
              <div className="flex gap-2">
                {importStep === 2 && (
                  <Button variant="ghost" size="sm" onClick={() => setImportStep(1)}>
                    ← Back
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={resetImport}>
                  {importStep === 3 ? 'Close' : 'Cancel'}
                </Button>
                {importStep === 1 && (
                  <Button size="sm" disabled>
                    Preview File →
                  </Button>
                )}
                {importStep === 2 && (
                  <Button
                    size="sm"
                    onClick={runImport}
                    loading={importing}
                    disabled={importing || !Object.values(fieldMap).includes('company_name')}
                    title={!Object.values(fieldMap).includes('company_name') ? 'Map a column to company_name first' : undefined}
                  >
                    Import {csvRows.length} Leads →
                  </Button>
                )}
                {importStep === 3 && (
                  <Button size="sm" onClick={resetImport}>
                    Done
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
