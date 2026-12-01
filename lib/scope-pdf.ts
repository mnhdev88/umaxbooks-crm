// Scope of Work document for a lead, following the Novelio "Website Scope of
// Work" (Novelio_Scope_of_Work.docx): live first, pay when happy. Fixed text
// with a few per-lead values (details, preview link, account manager, keyword
// count, go-live window, prices).
//
// One HTML builder feeds both the on-screen preview and the PDF, so what the rep
// sees is exactly what downloads. Layout uses tables (not flex/grid) so
// html2canvas renders it reliably.

import { prettyDate } from '@/lib/contract-plan'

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

const PHONE = '+1-609-325-2541'
const EMAIL = 'support@noveliotech.com'

const NAVY  = '#12263F'
const GREEN = '#147D5A'
const MUTED = '#55606E'
const LINE  = '#E6ECF2'
const SOFT  = '#F5F8FA'
const MINT  = '#EEF6F2'

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ))
}

/** "$199" for whole amounts, "$33.50" otherwise. */
function money(v: string, fallback: number): string {
  const n = v.trim() === '' ? fallback : Number(v)
  const x = Number.isFinite(n) ? n : fallback
  return `$${x.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2,
  })}`
}

/** Each top-level block carries data-pdf-block so page breaks fall between them. */
export function buildScopeHtml(d: ScopeDoc): string {
  const t = (s: string) => s.trim()
  const biz      = t(d.business_name)
  const keywords = t(d.keyword_count) || String(SCOPE_DEFAULTS.keyword_count)
  const golive   = t(d.golive_window) || SCOPE_DEFAULTS.golive_window
  const manager  = t(d.account_manager) || 'Your account manager'
  const date     = d.doc_date ? prettyDate(d.doc_date) : prettyDate(new Date().toISOString().slice(0, 10))
  const preview  = t(d.preview_url)
  const notes    = t(d.notes)
  const saneRows = sanitizeBuildItems(d.build_items)
  const buildRows = saneRows.length ? saneRows : DEFAULT_BUILD_ITEMS
  const pkgLines = d.scope_items.map(s => s.trim()).filter(Boolean)

  const p = (html: string, extra = '') =>
    `<p style="font-size:12.5px;color:#1f2937;line-height:1.65;margin:0 0 8px;${extra}">${html}</p>`

  const sec = (n: number, title: string, body: string) => `
    <div data-pdf-block style="padding:18px 36px 10px;">
      <table style="border-collapse:collapse;margin-bottom:12px;"><tr>
        <td style="width:26px;height:26px;background:${GREEN};color:#fff;font-size:12px;font-weight:700;text-align:center;border-radius:13px;">${n}</td>
        <td style="padding-left:10px;font-size:16px;font-weight:700;color:${NAVY};">${title}</td>
      </tr></table>
      ${body}
    </div>`

  // Two-column table with a navy header row.
  const grid = (head: string[], rows: string[][], widths: string[]) => `
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr>${head.map((h, i) => `<td style="background:${NAVY};color:#fff;font-weight:700;padding:8px 12px;width:${widths[i] ?? 'auto'};">${h}</td>`).join('')}</tr>
      ${rows.map((r, ri) => `<tr>${r.map((c, ci) => `<td style="padding:8px 12px;border-bottom:1px solid ${LINE};vertical-align:top;background:${ri % 2 ? '#fff' : SOFT};color:${ci === 0 ? NAVY : '#1f2937'};${ci === 0 ? 'font-weight:600;' : ''}">${c}</td>`).join('')}</tr>`).join('')}
    </table>`

  const note = (html: string) => `
    <div style="background:${MINT};border-left:4px solid ${GREEN};padding:10px 14px;font-size:12px;color:#1f2937;line-height:1.6;margin:10px 0 6px;">${html}</div>`

  const bullets = (items: string[]) => `
    <table style="width:100%;border-collapse:collapse;">
      ${items.map(i => `<tr>
        <td style="width:18px;vertical-align:top;color:${GREEN};font-weight:700;font-size:13px;padding:3px 0;">✓</td>
        <td style="font-size:12.5px;color:#1f2937;line-height:1.6;padding:3px 0 5px;">${i}</td>
      </tr>`).join('')}
    </table>`

  const growth: [string, string][] = [
    ['Unique content', 'Written for your business, not copied from a template or another site, so Google sees it as original.'],
    ['Keywords your customers search', `At least ${esc(keywords)} local keywords, like your service plus your city.`],
    ['Thoughtful calls to action', '“Call now,” “Get a quote” and “Get directions” placed where customers make up their minds.'],
    ['Reasons to choose you', 'A clear section on why customers should pick you: experience, reviews, guarantees and what makes you different.'],
    ['Built for your local area', 'Your service areas, address and map, so nearby customers find you first.'],
    ['Trust up front', 'Reviews, years in business and licenses (where you have them) shown where people look first.'],
    ['Website and Google working together', 'Your site and Google Business Profile carry the same details, so each supports the other.'],
    ['No monthly fees', 'A one-time website fee. No subscription, no recurring charges.'],
  ]
  const growthRows: string[] = []
  for (let i = 0; i < growth.length; i += 2) {
    growthRows.push(`<tr>${growth.slice(i, i + 2).map(([h, b]) => `
      <td style="width:50%;vertical-align:top;padding:10px 12px;background:${SOFT};border:4px solid #fff;">
        <div style="font-size:12.5px;font-weight:700;color:${GREEN};margin-bottom:3px;">${h}</div>
        <div style="font-size:11.5px;color:${MUTED};line-height:1.55;">${b}</div>
      </td>`).join('')}</tr>`)
  }

  const blank = '<span style="color:#9ca3af;">—</span>'
  const val = (v: string) => (t(v) ? esc(v) : blank)
  const cityLine = [d.city, d.state].map(t).filter(Boolean).join(', ') + (t(d.zip_code) ? ` ${t(d.zip_code)}` : '')

  const steps: [string, string][] = [
    ['We build it', 'Your first version uses information already public about your business.'],
    ['You say “go ahead”', 'A quick reply to our email or text is enough to get started.'],
    ['We take it live', `Your website goes live within ${esc(golive)} of your OK.`],
    ['You try it for 5–6 days', 'Open it on your phone, share it with customers, watch for calls and enquiries.'],
    ['We make your changes', 'Tell us what you’d like different and we’ll update it.'],
    ['You pay when comfortable', 'Once you’re happy, we send a secure payment link.'],
  ]
  const stepCell = (i: number) => {
    const [h, b] = steps[i]
    return `<td style="width:33.33%;vertical-align:top;padding:10px 12px;background:${SOFT};border:4px solid #fff;">
      <div style="font-size:10px;font-weight:700;color:${GREEN};letter-spacing:.8px;">STEP ${i + 1}</div>
      <div style="font-size:12.5px;font-weight:700;color:${NAVY};margin:2px 0 4px;">${h}</div>
      <div style="font-size:11.5px;color:${MUTED};line-height:1.5;">${b}</div>
    </td>`
  }

  const sigBlock = (heading: string, lines: string[]) => `
    <td style="width:50%;vertical-align:top;padding:0 12px 0 0;">
      <div style="font-size:11px;font-weight:700;color:${NAVY};letter-spacing:.6px;margin-bottom:28px;">${heading}</div>
      <div style="border-bottom:1px solid #9ca3af;height:1px;margin-bottom:4px;"></div>
      <div style="font-size:11px;color:${MUTED};margin-bottom:12px;">Signature</div>
      ${lines.map(l => `<div style="font-size:12px;color:#1f2937;margin-bottom:10px;">${l}</div>`).join('')}
    </td>`

  return `
<div style="max-width:800px;margin:0 auto;background:#fff;border:1px solid ${LINE};color:#111;font-size:14px;font-family:'DM Sans',Arial,sans-serif;">
  <div data-pdf-block>
    <div style="background:${NAVY};padding:22px 36px;">
      <table style="width:100%;border-collapse:collapse;"><tr>
        <td style="vertical-align:top;">
          <div style="font-size:20px;font-weight:700;color:#fff;">Novelio Technologies</div>
          <div style="font-size:10px;font-weight:700;color:#7FD6B2;letter-spacing:1.4px;margin-top:2px;">YOUR BUSINESS GROWTH PARTNER</div>
        </td>
        <td style="vertical-align:top;text-align:right;font-size:11px;color:#C9D3DD;line-height:1.6;">
          Novelio Technologies LLC<br>8 The Green, STE A, Dover, DE 19901<br>${PHONE} · ${EMAIL}
        </td>
      </tr></table>
    </div>
    <div style="padding:24px 36px 6px;">
      <div style="font-size:11px;font-weight:700;color:${GREEN};letter-spacing:1.4px;">WEBSITE SCOPE OF WORK</div>
      <div style="font-size:22px;font-weight:700;color:${NAVY};margin:4px 0 12px;">Your website, live first. You pay only once you’re happy.</div>
      <div style="font-size:12px;color:${MUTED};line-height:1.7;">
        Prepared for: <strong style="color:${NAVY};">${biz ? esc(biz) : '—'}</strong>
        &nbsp;&nbsp;·&nbsp;&nbsp;Date: <strong style="color:${NAVY};">${esc(date)}</strong>
        ${preview ? `<br>Preview: <span style="color:${GREEN};font-weight:600;">${esc(preview)}</span>` : ''}
      </div>
    </div>
    <div style="padding:14px 36px 4px;">
      <table style="width:100%;border-collapse:collapse;"><tr>
        ${([['$0', 'upfront. Nothing to pay before your site is live.'],
            ['5–6 days', 'to use it, share it and see the response.'],
            ['No monthly', 'fees. One-time payment, yours for life.']] as const).map(([big, small]) => `
          <td style="width:33.33%;vertical-align:top;background:${MINT};border:4px solid #fff;padding:12px 14px;">
            <div style="font-size:20px;font-weight:700;color:${GREEN};">${big}</div>
            <div style="font-size:11.5px;color:${MUTED};line-height:1.5;margin-top:2px;">${small}</div>
          </td>`).join('')}
      </tr></table>
    </div>
    <div style="padding:12px 36px 4px;">
      ${p('We’ve already built a website for your business, and we’d like to put it to work for you. We take your site live, then you get 5–6 days to use it, show it to customers and see the response. If you like it, you pay. If something isn’t right, tell us and we’ll fix it.')}
      ${p('This page simply lists what we’ll do for you, so you know exactly what to expect from us.', `color:${MUTED};`)}
    </div>
  </div>

  <div data-pdf-block style="padding:14px 36px 10px;">
    <div style="font-size:16px;font-weight:700;color:${NAVY};margin-bottom:4px;">More than a website: your business growth partner</div>
    ${p('We’re not a website builder. Our job is to help your website bring you customers, so every site we build includes:', `color:${MUTED};`)}
    <table style="width:100%;border-collapse:collapse;">${growthRows.join('')}</table>
    ${note('<strong>Want it even more tailored?</strong> We can send you a short questionnaire about your business, your customers and your products. It’s optional, and your answers help us sharpen your content, keywords and offers.')}
  </div>

  ${sec(1, 'Your details', grid(['Item', 'Details'], [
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

  ${sec(2, 'What we build for you',
    p('Everything below is included in your website. Nothing here is billed separately.', `color:${MUTED};`) +
    grid(['Service', 'What it means for you'], buildRows.map(r => [esc(r.service), esc(r.detail)]), ['220px']) +
    (pkgLines.length
      ? `<div style="margin-top:14px;">
           <div style="font-size:13px;font-weight:700;color:${NAVY};margin-bottom:6px;">Included in your package${t(d.package) ? `: <span style="color:${GREEN};">${esc(d.package)}</span>` : ''}</div>
           ${bullets(pkgLines.map(esc))}
         </div>`
      : '') +
    (notes ? note(`<strong>Specific to your website</strong><br><span style="white-space:pre-wrap;">${esc(notes)}</span>`) : ''))}

  ${sec(3, 'How it works', `
    <table style="width:100%;border-collapse:collapse;">
      <tr>${stepCell(0)}${stepCell(1)}${stepCell(2)}</tr>
      <tr>${stepCell(3)}${stepCell(4)}${stepCell(5)}</tr>
    </table>`)}

  ${sec(4, 'Our commitments to you',
    p('This is what you can count on from Novelio:', `color:${MUTED};`) + bullets([
      '<strong>Live before you pay.</strong> Your website will be up and working on mobile and desktop before we ask for any payment.',
      '<strong>Free hosting and SSL</strong> for 12 months from the day your site goes live.',
      '<strong>We fix our mistakes free.</strong> A wrong phone number, hours or broken link in what we built is corrected at no charge.',
      '<strong>Small changes included</strong> for 3 months after launch.',
      '<strong>No recurring or surprise charges.</strong> Your website fee is one-time. The only ongoing cost is hosting &amp; SSL renewal from year 2 (approx. $100–150 per year), and only if you choose to renew. Anything outside this page is quoted first and done only with your OK.',
      '<strong>No automatic renewals.</strong> We’ll contact you before your first year ends. Nothing renews without your written approval.',
      '<strong>Your content stays yours.</strong> Your business name, logo, photos and text belong to you.',
      `<strong>A real person to call.</strong> ${esc(manager)} · ${PHONE} · ${EMAIL}. We reply within one business day.`,
    ]))}

  ${sec(5, 'The content on your website',
    p('To save you time, we built the first version from information already public about your business: your Google Business Profile, Facebook page, other social media and current website. That includes photos, services, hours and contact details.') +
    p('None of it is fixed. Once you approve the basic website, you can send us your own logo, photos, wording or offers and we’ll swap them in. If anything we used shouldn’t be on your site, tell us and we’ll remove it right away.') +
    note('When you have them, these help us make the site even better: your logo, photos or videos, a list of services and prices, and your social media links. Missing items won’t hold up your launch.'))}

  ${sec(6, 'Hosting &amp; SSL',
    p('Hosting and SSL are free for your first year. After that, renewal is about $100–150 per year.') +
    `<table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr>${['Period', 'Hosting', 'SSL (secure padlock)'].map(h => `<td style="background:${NAVY};color:#fff;font-weight:700;padding:8px 12px;">${h}</td>`).join('')}</tr>
      <tr>
        <td style="padding:8px 12px;background:${SOFT};color:${NAVY};font-weight:600;border-bottom:1px solid ${LINE};">Year 1, from go-live date</td>
        <td style="padding:8px 12px;background:${SOFT};color:${GREEN};font-weight:700;border-bottom:1px solid ${LINE};">Free</td>
        <td style="padding:8px 12px;background:${SOFT};color:${GREEN};font-weight:700;border-bottom:1px solid ${LINE};">Free</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;color:${NAVY};font-weight:600;border-bottom:1px solid ${LINE};">Year 2 onward</td>
        <td style="padding:8px 12px;color:#1f2937;border-bottom:1px solid ${LINE};">Approx. $100–150 per year for both</td>
        <td style="padding:8px 12px;color:#1f2937;border-bottom:1px solid ${LINE};">Included in that amount</td>
      </tr>
    </table>` +
    p('We’ll remind you at least 30 days before your first year ends, and we renew only with your written OK. If hosting isn’t renewed, the website and any linked email may stop working, so we’ll make sure you have time to decide.', 'margin-top:10px;'))}

  ${sec(7, 'Payment',
    p('<strong>No upfront payment.</strong> All we ask is your commitment: once your site has been live for 5–6 days and you’re happy with it, you complete the payment.') +
    grid(['Item', 'One-time price'], [
      ['Home page',                            `<strong>${money(d.price_home, SCOPE_DEFAULTS.price_home)}</strong>`],
      ['Each additional page',                 `approx. ${money(d.price_per_page, SCOPE_DEFAULTS.price_per_page)} per page`],
      ['cPanel access (only if you need it)',  `approx. ${money(d.price_cpanel, SCOPE_DEFAULTS.price_cpanel)}`],
    ], ['300px']) +
    p('You pay once and the website is yours for life. No monthly fees, no subscription. The only later cost is the optional hosting &amp; SSL renewal from year 2.', 'margin-top:10px;') +
    bullets([
      '<strong>How:</strong> a secure payment link by email or text (card or bank transfer).',
      '<strong>Not quite right?</strong> Tell us what to change and we’ll fix it before you pay.',
      '<strong>Decided it’s not for you?</strong> Let us know and we’ll take the website offline. You owe nothing.',
      '<strong>Haven’t heard from you?</strong> We’ll call to check in. If we can’t reach you within 14 days of launch, we may pause the site until we’ve spoken.',
    ]))}

  ${sec(8, 'After launch', grid(['When', 'What’s covered'], [
    ['First 3 months',              'Small changes (text, photos, hours, prices, minor layout tweaks) are included.'],
    ['Larger requests',             'Work over 30 minutes is $40 per hour. We tell you the estimate before starting.'],
    ['New features or a redesign',  'Quoted separately, and only done with your approval.'],
  ], ['220px']))}

  ${sec(9, 'Ready to go live?',
    p('Just reply <strong>“Approved – go live”</strong> to the email or text this came with, or sign below. That’s all we need to launch your website.') +
    `<table style="width:100%;border-collapse:collapse;margin-top:14px;"><tr>
      ${sigBlock('FOR NOVELIO TECHNOLOGIES LLC', ['Name: ______________________', 'Title: Authorized Signatory', 'Date: ______________________'])}
      ${sigBlock('FOR THE CLIENT', ['Name: ______________________', `Business: ${biz ? esc(biz) : '______________________'}`, 'Date: ______________________'])}
    </tr></table>`)}

  <div data-pdf-block style="text-align:center;padding:16px 36px 22px;">
    <div style="font-size:13px;font-weight:700;color:${GREEN};">Thank you for trusting us with your website.</div>
    <div style="font-size:10.5px;color:${MUTED};margin-top:4px;">Novelio Technologies LLC · 8 The Green, STE A, Dover, DE 19901 · ${PHONE} · ${EMAIL}</div>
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

export async function downloadScopePdf(d: ScopeDoc): Promise<void> {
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
  wrap.innerHTML = buildScopeHtml(d)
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
