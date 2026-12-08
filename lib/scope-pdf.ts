// Scope of Work document for a lead, following the Novelio "Website Scope of
// Work" (Novelio_Scope_of_Work.docx): live first, pay when happy.
//
// The per-lead values (details, preview link, account manager, keyword count,
// go-live window, prices, build rows) live in ScopeDoc; all the standard text
// comes from a ScopeTemplate (lib/scope-template.ts), which admins edit in
// Settings and reps can override for a single lead.
//
// One HTML builder feeds both the on-screen preview and the PDF, so what the rep
// sees is exactly what downloads. Layout uses tables (not flex/grid) so
// html2canvas renders it reliably.

import { prettyDate } from '@/lib/contract-plan'
import {
  SCOPE_TEMPLATE_DEFAULT, escHtml as esc, fmtTemplate, paragraphs,
  type ScopeTemplate, type ScopeVars, type TextPair,
} from '@/lib/scope-template'

export interface ScopeDoc {
  business_name:   string
  contact_person:  string
  address:         string
  city:            string
  state:           string
  zip_code:        string
  phone:           string
  client_email:    string
  domain:          string
  preview_url:     string
  account_manager: string
  keyword_count:   string
  golive_window:   string
  price_home:      string
  price_per_page:  string
  price_cpanel:    string
  doc_date:        string
  notes:           string
  package:           string
  project_name:      string
  start_date:        string
  delivery_timeline: string
  /** Section 2 rows ("What we build for you"). */
  build_items:       BuildItem[]
  /** The package's lines, listed under section 2 as "Included in your package". */
  scope_items:       string[]
}

export interface BuildItem {
  service: string
  detail:  string
}

export const DEFAULT_BUILD_ITEMS: readonly BuildItem[] = [
  { service: 'Website design & development',     detail: 'A professional site built around your business, services and location' },
  { service: 'Mobile-friendly design',           detail: 'Looks and works right on phones, tablets and computers' },
  { service: 'Basic SEO setup',                  detail: 'Page titles, descriptions and setup that help Google find and show your business' },
  { service: 'Contact form',                     detail: 'Customer enquiries come straight to your email' },
  { service: 'Hosting & SSL setup',              detail: 'Your site runs on our servers with the secure padlock, free for the first year' },
  { service: 'Small content & layout changes',   detail: 'Included for 3 months after launch' },
]

const MAX_BUILD_ITEMS = 30

/** Trims rows, drops empty ones and caps lengths. Accepts a JSON string too. */
export function sanitizeBuildItems(value: unknown): BuildItem[] {
  let raw: unknown = value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { return [] }
  }
  if (!Array.isArray(raw)) return []
  const out: BuildItem[] = []
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue
    const r = e as Record<string, unknown>
    const service = typeof r.service === 'string' ? r.service.trim().replace(/\s+/g, ' ').slice(0, 120) : ''
    const detail  = typeof r.detail  === 'string' ? r.detail.trim().replace(/\s+/g, ' ').slice(0, 300) : ''
    if (!service && !detail) continue
    out.push({ service, detail })
    if (out.length === MAX_BUILD_ITEMS) break
  }
  return out
}

export const SCOPE_DEFAULTS = {
  keyword_count:  5,
  golive_window:  '24–48 hours',
  price_home:     199,
  price_per_page: 33,
  price_cpanel:   250,
} as const

const NAVY  = '#12263F'
const GREEN = '#147D5A'
const MUTED = '#55606E'
const LINE  = '#E6ECF2'
const SOFT  = '#F5F8FA'
const MINT  = '#EEF6F2'

/** "$199" for whole amounts, "$33.50" otherwise; null when blank (no price). */
function money(v: string): string | null {
  if (v.trim() === '') return null
  const x = Number(v)
  if (!Number.isFinite(x)) return null
  return `$${x.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2,
  })}`
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Each top-level block carries data-pdf-block so page breaks fall between them. */
export function buildScopeHtml(d: ScopeDoc, tpl: ScopeTemplate = SCOPE_TEMPLATE_DEFAULT): string {
  const t = (s: string) => s.trim()
  const biz      = t(d.business_name)
  const date     = d.doc_date ? prettyDate(d.doc_date) : prettyDate(new Date().toISOString().slice(0, 10))
  const preview  = t(d.preview_url)
  const notes    = t(d.notes)
  const saneRows = sanitizeBuildItems(d.build_items)
  const buildRows = saneRows.length ? saneRows : DEFAULT_BUILD_ITEMS
  const pkgLines = d.scope_items.map(s => s.trim()).filter(Boolean)

  const vars: ScopeVars = {
    business: biz || 'your business',
    manager:  t(d.account_manager) || 'Your account manager',
    keywords: t(d.keyword_count) || String(SCOPE_DEFAULTS.keyword_count),
    golive:   t(d.golive_window) || SCOPE_DEFAULTS.golive_window,
    company:  tpl.company_name,
    phone:    tpl.company_phone,
    email:    tpl.company_email,
  }
  /** Template text → HTML. */
  const f = (s: string) => fmtTemplate(s, vars)
  const contactLine = [tpl.company_phone, tpl.company_email].map(t).filter(Boolean).map(esc).join(' · ')

  const p = (html: string, extra = '') =>
    `<p style="font-size:12.5px;color:#1f2937;line-height:1.65;margin:0 0 8px;${extra}">${html}</p>`
  /** Every paragraph of a template field, or nothing when it is empty. */
  const ps = (text: string, extra = '') => paragraphs(text).map(x => p(f(x), extra)).join('')

  let secNo = 0
  const sec = (title: string, body: string) => `
    <div data-pdf-block style="padding:18px 36px 10px;">
      <table style="border-collapse:collapse;margin-bottom:12px;"><tr>
        <td style="width:26px;height:26px;background:${GREEN};color:#fff;font-size:12px;font-weight:700;text-align:center;border-radius:13px;">${++secNo}</td>
        <td style="padding-left:10px;font-size:16px;font-weight:700;color:${NAVY};">${esc(title)}</td>
      </tr></table>
      ${body}
    </div>`

  // Table with a navy header row; cells are HTML.
  const grid = (head: string[], rows: string[][], widths: string[]) => `
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr>${head.map((h, i) => `<td style="background:${NAVY};color:#fff;font-weight:700;padding:8px 12px;width:${widths[i] ?? 'auto'};">${h}</td>`).join('')}</tr>
      ${rows.map((r, ri) => `<tr>${r.map((c, ci) => `<td style="padding:8px 12px;border-bottom:1px solid ${LINE};vertical-align:top;background:${ri % 2 ? '#fff' : SOFT};color:${ci === 0 ? NAVY : '#1f2937'};${ci === 0 ? 'font-weight:600;' : ''}">${c}</td>`).join('')}</tr>`).join('')}
    </table>`

  const note = (html: string) => `
    <div style="background:${MINT};border-left:4px solid ${GREEN};padding:10px 14px;font-size:12px;color:#1f2937;line-height:1.6;margin:10px 0 6px;">${html}</div>`

  const bullets = (items: string[]) => items.length ? `
    <table style="width:100%;border-collapse:collapse;">
      ${items.map(i => `<tr>
        <td style="width:18px;vertical-align:top;color:${GREEN};font-weight:700;font-size:13px;padding:3px 0;">✓</td>
        <td style="font-size:12.5px;color:#1f2937;line-height:1.6;padding:3px 0 5px;">${i}</td>
      </tr>`).join('')}
    </table>` : ''

  /** Cards laid out `perRow` to a row; `inner` renders one card's content. */
  const cards = (items: TextPair[], perRow: number, inner: (c: TextPair, i: number) => string, bg = SOFT) =>
    items.length ? `<table style="width:100%;border-collapse:collapse;">${chunk(items, perRow).map((row, ri) => `<tr>${row.map((c, ci) => `
      <td style="width:${(100 / perRow).toFixed(2)}%;vertical-align:top;padding:10px 12px;background:${bg};border:4px solid #fff;">${inner(c, ri * perRow + ci)}</td>`).join('')}${
        // Keep the column widths when the last row is short.
        '<td style="border:none;padding:0;"></td>'.repeat(perRow - row.length)}</tr>`).join('')}</table>` : ''

  const blank = '<span style="color:#9ca3af;">—</span>'
  const val = (v: string) => (t(v) ? esc(v) : blank)
  const cityLine = [d.city, d.state].map(t).filter(Boolean).join(', ') + (t(d.zip_code) ? ` ${t(d.zip_code)}` : '')

  const sigBlock = (heading: string, lines: string[]) => `
    <td style="width:50%;vertical-align:top;padding:0 12px 0 0;">
      <div style="font-size:11px;font-weight:700;color:${NAVY};letter-spacing:.6px;margin-bottom:28px;">${heading}</div>
      <div style="border-bottom:1px solid #9ca3af;height:1px;margin-bottom:4px;"></div>
      <div style="font-size:11px;color:${MUTED};margin-bottom:12px;">Signature</div>
      ${lines.map(l => `<div style="font-size:12px;color:#1f2937;margin-bottom:10px;">${l}</div>`).join('')}
    </td>`

  const hostingCell = (v: string, first: boolean, shade: boolean) => {
    const free = /^free$/i.test(t(v))
    const color = first ? NAVY : free ? GREEN : '#1f2937'
    const weight = first ? 600 : free ? 700 : 400
    return `<td style="padding:8px 12px;${shade ? `background:${SOFT};` : ''}color:${color};font-weight:${weight};border-bottom:1px solid ${LINE};">${f(v)}</td>`
  }

  const T = tpl.titles

  // A blank price is left out of the document; all blank -> no price table.
  const home = money(d.price_home), perPage = money(d.price_per_page), cpanel = money(d.price_cpanel)
  const priceRows: string[][] = [
    ...(home    ? [['Home page',                           `<strong>${home}</strong>`]] : []),
    ...(perPage ? [['Each additional page',                `approx. ${perPage} per page`]] : []),
    ...(cpanel  ? [['cPanel access (only if you need it)', `approx. ${cpanel}`]] : []),
  ]

  return `
<div style="max-width:800px;margin:0 auto;background:#fff;border:1px solid ${LINE};color:#111;font-size:14px;font-family:'DM Sans',Arial,sans-serif;">
  <div data-pdf-block>
    <div style="background:${NAVY};padding:22px 36px;">
      <table style="width:100%;border-collapse:collapse;"><tr>
        <td style="vertical-align:top;">
          <div style="font-size:20px;font-weight:700;color:#fff;">${esc(tpl.company_name)}</div>
          ${tpl.company_tagline ? `<div style="font-size:10px;font-weight:700;color:#7FD6B2;letter-spacing:1.4px;margin-top:2px;">${esc(tpl.company_tagline)}</div>` : ''}
        </td>
        <td style="vertical-align:top;text-align:right;font-size:11px;color:#C9D3DD;line-height:1.6;">
          ${[esc(tpl.company_legal_name), esc(tpl.company_address), contactLine].filter(Boolean).join('<br>')}
        </td>
      </tr></table>
    </div>
    <div style="padding:24px 36px 6px;">
      ${tpl.doc_label ? `<div style="font-size:11px;font-weight:700;color:${GREEN};letter-spacing:1.4px;">${esc(tpl.doc_label)}</div>` : ''}
      ${tpl.headline ? `<div style="font-size:22px;font-weight:700;color:${NAVY};margin:4px 0 12px;">${f(tpl.headline)}</div>` : ''}
      <div style="font-size:12px;color:${MUTED};line-height:1.7;">
        Prepared for: <strong style="color:${NAVY};">${biz ? esc(biz) : '—'}</strong>
        &nbsp;&nbsp;·&nbsp;&nbsp;Date: <strong style="color:${NAVY};">${esc(date)}</strong>
        ${preview ? `<br>Preview: <span style="color:${GREEN};font-weight:600;">${esc(preview)}</span>` : ''}
      </div>
    </div>
    ${tpl.highlights.length ? `<div style="padding:14px 36px 4px;">
      ${cards(tpl.highlights, Math.min(3, tpl.highlights.length), c => `
        <div style="font-size:20px;font-weight:700;color:${GREEN};">${f(c.title)}</div>
        <div style="font-size:11.5px;color:${MUTED};line-height:1.5;margin-top:2px;">${f(c.text)}</div>`, MINT)}
    </div>` : ''}
    <div style="padding:12px 36px 4px;">
      ${ps(tpl.intro)}
      ${ps(tpl.intro_note, `color:${MUTED};`)}
    </div>
  </div>

  ${tpl.growth_title || tpl.growth.length ? `<div data-pdf-block style="padding:14px 36px 10px;">
    ${tpl.growth_title ? `<div style="font-size:16px;font-weight:700;color:${NAVY};margin-bottom:4px;">${f(tpl.growth_title)}</div>` : ''}
    ${ps(tpl.growth_intro, `color:${MUTED};`)}
    ${cards(tpl.growth, 2, c => `
        <div style="font-size:12.5px;font-weight:700;color:${GREEN};margin-bottom:3px;">${f(c.title)}</div>
        <div style="font-size:11.5px;color:${MUTED};line-height:1.55;">${f(c.text)}</div>`)}
    ${t(tpl.growth_note) ? note(f(tpl.growth_note)) : ''}
  </div>` : ''}

  ${sec(T.details, grid(['Item', 'Details'], [
    ['Business name',        val(d.business_name)],
    ['Contact person',       val(d.contact_person)],
    ['Address',              val(d.address)],
    ['City, State, ZIP',     cityLine.trim() ? esc(cityLine) : blank],
    ['Phone',                val(d.phone)],
    ['Email',                val(d.client_email)],
    ['Domain (web address)', t(d.domain) ? esc(d.domain) : 'Your existing domain or a new domain'],
    ...(t(d.project_name)      ? [['Project / website name', esc(d.project_name)]] : []),
    ...(t(d.package)           ? [['Package',                esc(d.package)]] : []),
    ...(t(d.start_date)        ? [['Start date',             esc(prettyDate(d.start_date))]] : []),
    ...(t(d.delivery_timeline) ? [['Delivery timeline',      esc(d.delivery_timeline)]] : []),
    ['Hosting',              'Included free for 1 year'],
    ['SSL (secure padlock)', 'Included free for 1 year'],
  ], ['200px']))}

  ${sec(T.build,
    ps(tpl.build_intro, `color:${MUTED};`) +
    grid(['Service', 'What it means for you'], buildRows.map(r => [esc(r.service), esc(r.detail)]), ['220px']) +
    (pkgLines.length
      ? `<div style="margin-top:14px;">
           <div style="font-size:13px;font-weight:700;color:${NAVY};margin-bottom:6px;">Included in your package${t(d.package) ? `: <span style="color:${GREEN};">${esc(d.package)}</span>` : ''}</div>
           ${bullets(pkgLines.map(esc))}
         </div>`
      : '') +
    (notes ? note(`<strong>Specific to your website</strong><br><span style="white-space:pre-wrap;">${esc(notes)}</span>`) : ''))}

  ${tpl.steps.length ? sec(T.how, cards(tpl.steps, 3, (c, i) => `
      <div style="font-size:10px;font-weight:700;color:${GREEN};letter-spacing:.8px;">STEP ${i + 1}</div>
      <div style="font-size:12.5px;font-weight:700;color:${NAVY};margin:2px 0 4px;">${f(c.title)}</div>
      <div style="font-size:11.5px;color:${MUTED};line-height:1.5;">${f(c.text)}</div>`)) : ''}

  ${tpl.commitments_intro || tpl.commitments.length ? sec(T.commitments,
    ps(tpl.commitments_intro, `color:${MUTED};`) + bullets(tpl.commitments.map(f))) : ''}

  ${tpl.content_text || tpl.content_note ? sec(T.content,
    ps(tpl.content_text) + (t(tpl.content_note) ? note(f(tpl.content_note)) : '')) : ''}

  ${tpl.hosting_text || tpl.hosting_rows.length || tpl.hosting_after ? sec(T.hosting,
    ps(tpl.hosting_text) +
    (tpl.hosting_rows.length ? `<table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr>${['Period', 'Hosting', 'SSL (secure padlock)'].map(h => `<td style="background:${NAVY};color:#fff;font-weight:700;padding:8px 12px;">${h}</td>`).join('')}</tr>
      ${tpl.hosting_rows.map((r, i) => `<tr>${hostingCell(r.period, true, i % 2 === 0)}${hostingCell(r.hosting, false, i % 2 === 0)}${hostingCell(r.ssl, false, i % 2 === 0)}</tr>`).join('')}
    </table>` : '') +
    ps(tpl.hosting_after, 'margin-top:10px;')) : ''}

  ${sec(T.payment,
    ps(tpl.payment_intro) +
    (priceRows.length ? grid(['Item', 'One-time price'], priceRows, ['300px']) : '') +
    ps(tpl.payment_after, 'margin-top:10px;') +
    bullets(tpl.payment_bullets.map(f)))}

  ${tpl.after_launch.length ? sec(T.after, grid(['When', 'What’s covered'],
    tpl.after_launch.map(r => [f(r.title), f(r.text)]), ['220px'])) : ''}

  ${sec(T.ready,
    ps(tpl.ready_text) +
    `<table style="width:100%;border-collapse:collapse;margin-top:14px;"><tr>
      ${sigBlock(`FOR ${esc(tpl.company_legal_name.toUpperCase())}`, ['Name: ______________________', 'Title: Authorized Signatory', 'Date: ______________________'])}
      ${sigBlock('FOR THE CLIENT', ['Name: ______________________', `Business: ${biz ? esc(biz) : '______________________'}`, 'Date: ______________________'])}
    </tr></table>`)}

  <div data-pdf-block style="text-align:center;padding:16px 36px 22px;">
    ${tpl.thank_you ? `<div style="font-size:13px;font-weight:700;color:${GREEN};">${f(tpl.thank_you)}</div>` : ''}
    <div style="font-size:10.5px;color:${MUTED};margin-top:4px;">${[esc(tpl.company_legal_name), esc(tpl.company_address), contactLine].filter(Boolean).join(' · ')}</div>
  </div>
</div>`
}

// ---------------------------------------------------------------------------
// PDF export: html2canvas + jsPDF from cdnjs, same libraries and versions as
// the signing page.
// ---------------------------------------------------------------------------

type H2C = (el: HTMLElement, opts?: Record<string, unknown>) => Promise<HTMLCanvasElement>
interface JsPdf {
  addPage(): void
  addImage(data: string, fmt: string, x: number, y: number, w: number, h: number): void
  save(name: string): void
}

function loadScript(src: string, ready: () => boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ready()) return resolve()
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload  = () => resolve()
    s.onerror = () => reject(new Error('Could not load the PDF tools. Check your connection and try again.'))
    document.head.appendChild(s)
  })
}

export async function downloadScopePdf(d: ScopeDoc, tpl: ScopeTemplate = SCOPE_TEMPLATE_DEFAULT): Promise<void> {
  const w = window as unknown as { html2canvas?: H2C; jspdf?: { jsPDF: new (opts: object) => JsPdf } }
  await Promise.all([
    loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => !!w.html2canvas),
    loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => !!w.jspdf),
  ])
  const html2canvas = w.html2canvas!
  const { jsPDF } = w.jspdf!

  // Rendered behind the page (z-index:-1) rather than off-screen or hidden —
  // both of those make html2canvas return a blank canvas.
  const wrap = document.createElement('div')
  wrap.style.cssText = 'position:absolute;top:0;left:0;width:800px;z-index:-1;background:#fff;'
  wrap.innerHTML = buildScopeHtml(d, tpl)
  document.body.appendChild(wrap)

  try {
    void wrap.getBoundingClientRect()
    const SCALE = 2
    const canvas = await html2canvas(wrap, {
      scale: SCALE, useCORS: true, logging: false,
      width: 800, height: wrap.scrollHeight, windowWidth: 800, backgroundColor: '#ffffff',
    })

    // Block boundaries in canvas pixels, so a page never splits a section.
    const top = wrap.getBoundingClientRect().top
    const cuts = Array.from(wrap.querySelectorAll<HTMLElement>('[data-pdf-block]'))
      .map(el => Math.round((el.getBoundingClientRect().bottom - top) * SCALE))
      .sort((a, b) => a - b)

    const pdf    = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
    const margin = 10
    const cw     = 210 - margin * 2
    const ch     = 297 - margin * 2
    const pagePx = Math.floor(ch * canvas.width / cw)   // canvas px that fit one page

    let y = 0
    let first = true
    while (y < canvas.height - 1) {
      let end = Math.min(y + pagePx, canvas.height)
      if (end < canvas.height) {
        // Last block boundary that still fits; a block taller than a page is cut.
        const fit = cuts.filter(c => c > y && c <= end)
        if (fit.length) end = fit[fit.length - 1]
      }
      const slice = document.createElement('canvas')
      slice.width  = canvas.width
      slice.height = end - y
      const ctx = slice.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, slice.width, slice.height)
      ctx.drawImage(canvas, 0, y, canvas.width, end - y, 0, 0, canvas.width, end - y)

      if (!first) pdf.addPage()
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, cw, (end - y) * cw / canvas.width)
      first = false
      y = end
    }

    const name = (d.business_name || 'Client').replace(/[\\/:*?"<>|]+/g, '').trim() || 'Client'
    pdf.save(`Scope of Work - ${name}.pdf`)
  } finally {
    document.body.removeChild(wrap)
  }
}
