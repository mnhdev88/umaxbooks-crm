'use client'

import { ArrowDown, ArrowUp, ChevronRight, Plus, X } from 'lucide-react'
import {
  TPL_MAX_ITEMS, TPL_MAX_LONG, TPL_MAX_SHORT, TPL_MAX_TEXT,
  type HostingRow, type ScopeSectionTitles, type ScopeTemplate, type TextPair,
} from '@/lib/scope-template'

/**
 * Form editor for the Scope of Work's standard text. Shared by the master
 * template (Settings → General) and the per-lead copy (lead → Scope of Work)
 * so both behave the same; only the palette differs.
 */
interface Props {
  value: ScopeTemplate
  onChange: (t: ScopeTemplate) => void
  variant?: 'settings' | 'modal'
  disabled?: boolean
}

const INPUT = {
  settings: 'w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-orange-500/50 placeholder-slate-600 disabled:opacity-50',
  modal:    'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-orange-500 placeholder-slate-600 disabled:opacity-50',
} as const

const GROUP = {
  settings: 'bg-white/5 border border-white/10 rounded-lg',
  modal:    'bg-slate-800/60 border border-slate-700 rounded-xl',
} as const

const ICON_BTN = 'p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-500 transition-colors'

const TITLE_LABELS: Record<keyof ScopeSectionTitles, string> = {
  details: 'Your details', build: 'What we build', how: 'How it works',
  commitments: 'Commitments', content: 'Content', hosting: 'Hosting & SSL',
  payment: 'Payment', after: 'After launch', ready: 'Ready to go live',
}

export function ScopeTemplateEditor({ value: v, onChange, variant = 'modal', disabled = false }: Props) {
  const input = INPUT[variant]
  const set = <K extends keyof ScopeTemplate>(k: K, val: ScopeTemplate[K]) => onChange({ ...v, [k]: val })
  const str = (k: keyof ScopeTemplate) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    set(k, e.target.value as never)

  const text = (k: keyof ScopeTemplate, label: string, max = TPL_MAX_SHORT, placeholder = '') => (
    <Labeled label={label}>
      <input value={v[k] as string} onChange={str(k)} maxLength={max} placeholder={placeholder} disabled={disabled} className={input} />
    </Labeled>
  )
  const area = (k: keyof ScopeTemplate, label: string, rows = 3, max = TPL_MAX_TEXT, hint = '') => (
    <Labeled label={label} hint={hint}>
      <textarea value={v[k] as string} onChange={str(k)} rows={rows} maxLength={max} disabled={disabled} className={`${input} resize-y leading-relaxed`} />
    </Labeled>
  )

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Wrap words in <code className="text-slate-300">**double stars**</code> for bold. These fill in per lead:{' '}
        {['{business}', '{manager}', '{keywords}', '{golive}', '{company}', '{phone}', '{email}'].map((p, i) => (
          <span key={p}>{i ? ', ' : ''}<code className="text-slate-300">{p}</code></span>
        ))}
        . Blank lines start a new paragraph. An empty list or paragraph is left out of the document.
      </p>

      <Group title="Company details" cls={GROUP[variant]}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {text('company_name', 'Company name')}
          {text('company_legal_name', 'Legal name (signature & footer)')}
          {text('company_tagline', 'Tagline')}
          {text('company_address', 'Address')}
          {text('company_phone', 'Phone')}
          {text('company_email', 'Email')}
        </div>
      </Group>

      <Group title="Top of the page" cls={GROUP[variant]}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {text('doc_label', 'Small label')}
          {text('headline', 'Headline')}
        </div>
        <Labeled label="Highlight boxes (big text / small text)">
          <PairList items={v.highlights} onChange={x => set('highlights', x)} input={input} disabled={disabled}
            titlePh="e.g. $0" textPh="e.g. upfront. Nothing to pay before your site is live." />
        </Labeled>
        {area('intro', 'Introduction', 4, TPL_MAX_LONG)}
        {area('intro_note', 'Note under the introduction (grey)', 2)}
      </Group>

      <Group title="Growth partner list" cls={GROUP[variant]}>
        {text('growth_title', 'Heading')}
        {area('growth_intro', 'Intro line', 2)}
        <Labeled label="Items (title / text)">
          <PairList items={v.growth} onChange={x => set('growth', x)} input={input} disabled={disabled} multiline />
        </Labeled>
        {area('growth_note', 'Highlighted note', 3)}
      </Group>

      <Group title="Section headings" cls={GROUP[variant]}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(Object.keys(TITLE_LABELS) as (keyof ScopeSectionTitles)[]).map(k => (
            <Labeled key={k} label={TITLE_LABELS[k]}>
              <input
                value={v.titles[k]}
                onChange={e => set('titles', { ...v.titles, [k]: e.target.value })}
                maxLength={TPL_MAX_SHORT}
                disabled={disabled}
                className={input}
              />
            </Labeled>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">Sections are numbered automatically. A blank heading uses the standard one.</p>
      </Group>

      <Group title="What we build for you" cls={GROUP[variant]}>
        {area('build_intro', 'Line above the table', 2)}
        <p className="text-[11px] text-slate-500">The table rows themselves are edited per lead, in the Scope of Work form.</p>
      </Group>

      <Group title="How it works (steps)" cls={GROUP[variant]}>
        <PairList items={v.steps} onChange={x => set('steps', x)} input={input} disabled={disabled} multiline />
      </Group>

      <Group title="Our commitments" cls={GROUP[variant]}>
        {area('commitments_intro', 'Intro line', 2)}
        <Labeled label="Commitments (one per box)">
          <LineList items={v.commitments} onChange={x => set('commitments', x)} input={input} disabled={disabled} />
        </Labeled>
      </Group>

      <Group title="The content on your website" cls={GROUP[variant]}>
        {area('content_text', 'Text', 6, TPL_MAX_LONG)}
        {area('content_note', 'Highlighted note', 3)}
      </Group>

      <Group title="Hosting & SSL" cls={GROUP[variant]}>
        {area('hosting_text', 'Text above the table', 2)}
        <Labeled label="Table rows (period / hosting / SSL)">
          <HostingRows items={v.hosting_rows} onChange={x => set('hosting_rows', x)} input={input} disabled={disabled} />
        </Labeled>
        {area('hosting_after', 'Text under the table', 3)}
      </Group>

      <Group title="Payment" cls={GROUP[variant]}>
        {area('payment_intro', 'Text above the prices', 3)}
        <p className="text-[11px] text-slate-500">The prices are set per lead in the Scope of Work form.</p>
        {area('payment_after', 'Text under the prices', 3)}
        <Labeled label="Bullet points">
          <LineList items={v.payment_bullets} onChange={x => set('payment_bullets', x)} input={input} disabled={disabled} />
        </Labeled>
      </Group>

      <Group title="After launch" cls={GROUP[variant]}>
        <PairList items={v.after_launch} onChange={x => set('after_launch', x)} input={input} disabled={disabled}
          titlePh="When" textPh="What’s covered" />
      </Group>

      <Group title="Ready to go live & closing" cls={GROUP[variant]}>
        {area('ready_text', 'Text above the signatures', 3)}
        {text('thank_you', 'Thank-you line', TPL_MAX_SHORT)}
      </Group>
    </div>
  )
}

// ---------------------------------------------------------------------------

function Group({ title, cls, children }: { title: string; cls: string; children: React.ReactNode }) {
  return (
    <details className={`${cls} group`}>
      <summary className="flex items-center gap-2 cursor-pointer select-none px-4 py-2.5 text-sm font-medium text-slate-200 list-none [&::-webkit-details-marker]:hidden">
        <ChevronRight size={14} className="text-slate-500 transition-transform group-open:rotate-90" />
        {title}
      </summary>
      <div className="px-4 pb-4 pt-1 space-y-3">{children}</div>
    </details>
  )
}

function Labeled({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[11px] text-slate-400 font-medium uppercase tracking-wide block mb-1.5">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-slate-500 mt-1">{hint}</p>}
    </div>
  )
}

function move<T>(items: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir
  if (j < 0 || j >= items.length) return items
  const next = [...items]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

function RowButtons({ i, count, onMove, onRemove, disabled }: {
  i: number; count: number; onMove: (dir: -1 | 1) => void; onRemove: () => void; disabled: boolean
}) {
  return (
    <div className="flex items-center shrink-0">
      <button type="button" onClick={() => onMove(-1)} disabled={disabled || i === 0} className={ICON_BTN} aria-label={`Move item ${i + 1} up`}><ArrowUp size={13} /></button>
      <button type="button" onClick={() => onMove(1)} disabled={disabled || i === count - 1} className={ICON_BTN} aria-label={`Move item ${i + 1} down`}><ArrowDown size={13} /></button>
      <button type="button" onClick={onRemove} disabled={disabled} className={`${ICON_BTN} hover:!text-red-400`} aria-label={`Remove item ${i + 1}`}><X size={13} /></button>
    </div>
  )
}

function AddButton({ onClick, disabled, label = 'Add' }: { onClick: () => void; disabled: boolean; label?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 disabled:opacity-40 transition-colors">
      <Plus size={13} /> {label}
    </button>
  )
}

function PairList({ items, onChange, input, disabled, multiline = false, titlePh = 'Title', textPh = 'Text' }: {
  items: TextPair[]; onChange: (x: TextPair[]) => void; input: string; disabled: boolean
  multiline?: boolean; titlePh?: string; textPh?: string
}) {
  const edit = (i: number, k: keyof TextPair, val: string) => onChange(items.map((r, j) => (j === i ? { ...r, [k]: val } : r)))
  return (
    <div className="space-y-2">
      {items.map((r, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
            <input value={r.title} onChange={e => edit(i, 'title', e.target.value)} maxLength={TPL_MAX_SHORT} placeholder={titlePh} disabled={disabled} className={input} aria-label={`Item ${i + 1} title`} />
            {multiline ? (
              <textarea value={r.text} onChange={e => edit(i, 'text', e.target.value)} rows={2} maxLength={TPL_MAX_TEXT} placeholder={textPh} disabled={disabled} className={`${input} resize-y`} aria-label={`Item ${i + 1} text`} />
            ) : (
              <input value={r.text} onChange={e => edit(i, 'text', e.target.value)} maxLength={TPL_MAX_TEXT} placeholder={textPh} disabled={disabled} className={input} aria-label={`Item ${i + 1} text`} />
            )}
          </div>
          <RowButtons i={i} count={items.length} disabled={disabled}
            onMove={dir => onChange(move(items, i, dir))}
            onRemove={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      {items.length < TPL_MAX_ITEMS && (
        <AddButton disabled={disabled} onClick={() => onChange([...items, { title: '', text: '' }])} />
      )}
    </div>
  )
}

function LineList({ items, onChange, input, disabled }: {
  items: string[]; onChange: (x: string[]) => void; input: string; disabled: boolean
}) {
  return (
    <div className="space-y-2">
      {items.map((line, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <textarea
            value={line}
            onChange={e => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
            rows={2}
            maxLength={TPL_MAX_TEXT}
            disabled={disabled}
            className={`${input} resize-y`}
            aria-label={`Line ${i + 1}`}
          />
          <RowButtons i={i} count={items.length} disabled={disabled}
            onMove={dir => onChange(move(items, i, dir))}
            onRemove={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      {items.length < TPL_MAX_ITEMS && <AddButton disabled={disabled} onClick={() => onChange([...items, ''])} />}
    </div>
  )
}

function HostingRows({ items, onChange, input, disabled }: {
  items: HostingRow[]; onChange: (x: HostingRow[]) => void; input: string; disabled: boolean
}) {
  const edit = (i: number, k: keyof HostingRow, val: string) => onChange(items.map((r, j) => (j === i ? { ...r, [k]: val } : r)))
  return (
    <div className="space-y-2">
      {items.map((r, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={r.period}  onChange={e => edit(i, 'period',  e.target.value)} maxLength={TPL_MAX_SHORT} placeholder="Period"  disabled={disabled} className={input} aria-label={`Row ${i + 1} period`} />
            <input value={r.hosting} onChange={e => edit(i, 'hosting', e.target.value)} maxLength={TPL_MAX_SHORT} placeholder="Hosting" disabled={disabled} className={input} aria-label={`Row ${i + 1} hosting`} />
            <input value={r.ssl}     onChange={e => edit(i, 'ssl',     e.target.value)} maxLength={TPL_MAX_SHORT} placeholder="SSL"     disabled={disabled} className={input} aria-label={`Row ${i + 1} SSL`} />
          </div>
          <RowButtons i={i} count={items.length} disabled={disabled}
            onMove={dir => onChange(move(items, i, dir))}
            onRemove={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      {items.length < TPL_MAX_ITEMS && (
        <AddButton disabled={disabled} onClick={() => onChange([...items, { period: '', hosting: '', ssl: '' }])} />
      )}
    </div>
  )
}
