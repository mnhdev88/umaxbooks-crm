'use client'
import { useCallback, useRef, useState } from 'react'
import { renderSection } from '@/lib/emailSections'
import { Bold, Italic, Underline, Link2, Code2, PenLine } from 'lucide-react'

// Placeholders the senders understand (lib/email.ts fillPlaceholders + ComposeModal).
export const PLACEHOLDERS: { token: string; label: string }[] = [
  { token: '{{first_name}}',     label: 'First name' },
  { token: '{{client_name}}',    label: 'Full name' },
  { token: '{{business_name}}',  label: 'Business name' },
  { token: '{{business_type}}',  label: 'Business type' },
  { token: '{{city}}',           label: 'City' },
  { token: '{{demo_url}}',       label: 'Demo link' },
  { token: '{{report_url}}',     label: 'Report link' },
  { token: '{{agent_name}}',     label: 'Agent name' },
  { token: '{{agent_email}}',    label: 'Agent email' },
  { token: '{{agent_phone}}',    label: 'Agent phone' },
  { token: '{{agency_name}}',    label: 'Agency name' },
  { token: '{{agency_website}}', label: 'Agency website' },
]

const SAMPLE: Record<string, string> = {
  first_name:     'John',
  client_name:    'John Smith',
  name:           'John Smith',
  business_name:  'Acme Plumbing',
  company_name:   'Acme Plumbing',
  business_type:  'Plumber',
  city:           'Austin',
  demo_url:       'https://example.com/demo/acme-plumbing',
  report_url:     'https://example.com/report.pdf',
  agent_name:     'Alex Morgan',
  agent_email:    'alex@noveliotech.com',
  agent_phone:    process.env.NEXT_PUBLIC_AGENCY_PHONE || '+1 (908) 639-5666',
  agent_whatsapp: process.env.NEXT_PUBLIC_AGENT_WHATSAPP || '',
  agency_name:    process.env.NEXT_PUBLIC_AGENCY_NAME || 'Novelio Technologies',
  agency_website: process.env.NEXT_PUBLIC_AGENCY_WEBSITE || 'noveliotech.com',
}

/** Fill placeholders with sample values, as a lead with an approved demo would see it. */
export function fillSample(text: string): string {
  return renderSection(text, 'demo_url', true)
    .replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, key: string) => SAMPLE[key.toLowerCase()] ?? m)
}

/** Stop link clicks from navigating inside the preview frame. */
function blockLinks(doc: Document) {
  doc.addEventListener('click', e => {
    if ((e.target as HTMLElement | null)?.closest?.('a')) e.preventDefault()
  })
}

/** Read-only rendered email. */
export function EmailPreviewFrame({ html, height = 520 }: { html: string; height?: number }) {
  return (
    <iframe
      title="Email preview"
      srcDoc={html}
      sandbox="allow-same-origin"
      onLoad={e => { const d = e.currentTarget.contentDocument; if (d) blockLinks(d) }}
      className="w-full rounded-lg border border-white/10 bg-white"
      style={{ height }}
    />
  )
}

interface Props {
  value: string
  onChange: (html: string) => void
  subject?: string
}

/**
 * Template body editor: a "Visual" tab where the email renders as sent and its
 * text can be edited in place, and an "HTML" tab for the raw code. A sample-data
 * switch shows the email with placeholders filled (read-only while on).
 */
export function TemplateVisualEditor({ value, onChange, subject }: Props) {
  const [mode, setMode]         = useState<'visual' | 'html'>('visual')
  const [sample, setSample]     = useState(false)
  // What the frame loads. Changed only on mode/sample switches, never while
  // typing, so the cursor isn't reset by our own onChange round-trip.
  const [frameHtml, setFrameHtml] = useState(value)
  const frameRef = useRef<HTMLIFrameElement>(null)
  // Fragments (no <html>) are saved back as fragments, full documents as full documents.
  const isFullDoc = /<html[\s>]/i.test(value)

  const serialize = useCallback((): string | null => {
    const doc = frameRef.current?.contentDocument
    if (!doc) return null
    if (!isFullDoc) return doc.body.innerHTML
    return (doc.doctype ? '<!DOCTYPE html>\n' : '') + doc.documentElement.outerHTML
  }, [isFullDoc])

  const emit = useCallback(() => {
    const html = serialize()
    if (html != null) onChange(html)
  }, [serialize, onChange])

  function onFrameLoad(frame: HTMLIFrameElement) {
    const doc = frame.contentDocument
    if (!doc) return
    blockLinks(doc)
    if (sample) return
    doc.designMode = 'on'
    doc.addEventListener('input', emit)
  }

  function exec(cmd: string, arg?: string) {
    const frame = frameRef.current
    const doc = frame?.contentDocument
    if (!frame || !doc || sample) return
    frame.contentWindow?.focus()
    doc.execCommand(cmd, false, arg)
    emit()
  }

  function addLink() {
    const url = window.prompt('Link address (you can use {{demo_url}})', 'https://')
    if (url) exec('createLink', url)
  }

  function switchMode(next: 'visual' | 'html') {
    if (next === mode) return
    if (next === 'visual') setFrameHtml(sample ? fillSample(value) : value)
    setMode(next)
  }

  function toggleSample() {
    const next = !sample
    setSample(next)
    setFrameHtml(next ? fillSample(value) : value)
  }

  const tabBtn = (active: boolean) =>
    `flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
      active ? 'bg-orange-500 text-white' : 'text-slate-400 hover:text-white hover:bg-white/10'}`
  const toolBtn = 'p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent'
  const editable = mode === 'visual' && !sample

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg p-1">
          <button type="button" onClick={() => switchMode('visual')} className={tabBtn(mode === 'visual')}>
            <PenLine className="w-3.5 h-3.5" /> Visual
          </button>
          <button type="button" onClick={() => switchMode('html')} className={tabBtn(mode === 'html')}>
            <Code2 className="w-3.5 h-3.5" /> HTML
          </button>
        </div>

        {mode === 'visual' && (
          <>
            <div className="flex items-center gap-0.5 bg-white/5 border border-white/10 rounded-lg p-1">
              {/* onMouseDown preventDefault keeps the selection inside the frame */}
              <button type="button" title="Bold" disabled={!editable} onMouseDown={e => e.preventDefault()} onClick={() => exec('bold')} className={toolBtn}><Bold className="w-3.5 h-3.5" /></button>
              <button type="button" title="Italic" disabled={!editable} onMouseDown={e => e.preventDefault()} onClick={() => exec('italic')} className={toolBtn}><Italic className="w-3.5 h-3.5" /></button>
              <button type="button" title="Underline" disabled={!editable} onMouseDown={e => e.preventDefault()} onClick={() => exec('underline')} className={toolBtn}><Underline className="w-3.5 h-3.5" /></button>
              <button type="button" title="Link selected text" disabled={!editable} onMouseDown={e => e.preventDefault()} onClick={addLink} className={toolBtn}><Link2 className="w-3.5 h-3.5" /></button>
            </div>
            <select
              value=""
              disabled={!editable}
              onChange={e => { if (e.target.value) exec('insertText', e.target.value) }}
              className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-300 focus:outline-none disabled:opacity-30"
            >
              <option value="">Insert placeholder…</option>
              {PLACEHOLDERS.map(p => <option key={p.token} value={p.token}>{p.label} {p.token}</option>)}
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-400 ml-auto cursor-pointer select-none">
              <input type="checkbox" checked={sample} onChange={toggleSample} className="accent-orange-500" />
              Show with sample lead
            </label>
          </>
        )}
      </div>

      {mode === 'visual' ? (
        <>
          {sample && subject && (
            <p className="text-xs text-slate-300 bg-white/5 border border-white/10 rounded-lg px-3 py-2">
              <span className="text-slate-500">Subject:</span> {fillSample(subject)}
            </p>
          )}
          <iframe
            ref={frameRef}
            title="Template editor"
            srcDoc={frameHtml}
            sandbox="allow-same-origin"
            onLoad={e => onFrameLoad(e.currentTarget)}
            className={`w-full rounded-lg bg-white border ${editable ? 'border-orange-500/40' : 'border-white/10'}`}
            style={{ height: 560 }}
          />
          <p className="text-xs text-slate-500">
            {sample
              ? 'Preview only: placeholders are filled with a sample lead that has an approved demo. Turn this off to edit.'
              : 'Click any text in the email to change it. Keep the {{…}} tags; they are filled in per lead when sent. {{#demo_url}}…{{/demo_url}} shows only when the lead has an approved demo; {{^demo_url}}…{{/demo_url}} shows only when they don’t.'}
          </p>
        </>
      ) : (
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="Paste your HTML email template here…"
          rows={20}
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm font-mono placeholder:text-slate-500 focus:outline-none focus:border-orange-500/50 resize-y"
        />
      )}
    </div>
  )
}
