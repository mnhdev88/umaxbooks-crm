// Scope of Work document for a lead: same look as the service agreement
// (app/sign/[token]/SigningForm.tsx) without anything contractual — no payment,
// card details, acknowledgments or signatures.
//
// One HTML builder feeds both the on-screen preview and the PDF, so what the rep
// sees is exactly what downloads.

import { prettyDate } from '@/lib/contract-plan'

export interface ScopeDoc {
  business_name:     string
  contact_person:    string
  address:           string
  city:              string
  state:             string
  zip_code:          string
  phone:             string
  client_email:      string
  package:           string
  project_name:      string
  start_date:        string
  delivery_timeline: string
  scope_items:       string[]
  notes:             string
}

const COMPANY_LINE = 'Novelio Technologies LLC · 8 The Green STE A, Dover, DE 19901 · +1-609-325-2541 · support@noveliotech.com'

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ))
}

/** Each top-level block carries data-pdf-block so page breaks fall between them. */
export function buildScopeHtml(d: ScopeDoc): string {
  const sec = (title: string, body: string) => `
    <div data-pdf-block style="padding:18px 32px;border-bottom:1px solid #f0f0f0;">
      <div style="font-size:11px;font-weight:700;color:#1F3A93;text-transform:uppercase;letter-spacing:.6px;
                  margin-bottom:12px;padding-bottom:6px;border-bottom:2px solid #eef1fb;">${title}</div>
      ${body}
    </div>`

  const kv = (label: string, val: string) => val.trim() ? `
    <tr>
      <td style="padding:4px 12px 4px 0;font-size:12px;color:#6b7280;width:180px;vertical-align:top;">${label}</td>
      <td style="padding:4px 0;font-size:13px;color:#111;vertical-align:top;">${esc(val)}</td>
    </tr>` : ''

  const table = (...rows: string[]) => {
    const body = rows.join('')
    return body.trim()
      ? `<table style="width:100%;border-collapse:collapse;">${body}</table>`
      : `<p style="font-size:12px;color:#9ca3af;margin:0;">Not provided.</p>`
  }

  const p = (html: string) =>
    `<p style="font-size:12px;color:#374151;line-height:1.7;margin:0;">${html}</p>`

  const items = d.scope_items.filter(s => s.trim())
  const notes = d.notes.trim()

  return `
<div style="max-width:800px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;color:#111;font-size:14px;font-family:'DM Sans',Arial,sans-serif;">
  <div data-pdf-block>
    <div style="height:5px;background:linear-gradient(90deg,#1F3A93,#4a6cf7,#b8902a);"></div>
    <div style="text-align:center;padding:28px 32px 18px;border-bottom:1px solid #eee;">
      <h1 style="font-size:20px;font-weight:700;color:#1F3A93;margin:0 0 6px;">Scope of Work</h1>
      <p style="font-size:12px;color:#6b7280;margin:0 0 6px;">${COMPANY_LINE}</p>
      ${d.business_name.trim()
        ? `<p style="font-size:13px;color:#374151;margin:0;">Prepared for <strong>${esc(d.business_name)}</strong></p>`
        : ''}
    </div>
  </div>

  ${sec('1 · Client Information', table(
    kv('Business Name',      d.business_name),
    kv('Contact Person',     d.contact_person),
    kv('Address',            d.address),
    kv('City / State / ZIP', [d.city, d.state, d.zip_code].map(s => s.trim()).filter(Boolean).join(', ')),
    kv('Phone',              d.phone),
    kv('Email',              d.client_email),
  ))}

  ${sec('2 · Service Details', table(
    kv('Package',           d.package),
    kv('Project Name',      d.project_name),
    kv('Start Date',        d.start_date ? prettyDate(d.start_date) : ''),
    kv('Delivery Timeline', d.delivery_timeline),
    kv('Hosting Included',  '1 Year'),
    kv('SSL Included',      '1 Year'),
  ))}

  ${sec('3 · Scope of Services',
    (items.length
      ? `${p('The selected package includes:')}
         <ul style="font-size:12px;color:#374151;line-height:1.7;margin:6px 0 0;padding-left:18px;">
           ${items.map(i => `<li>${esc(i)}</li>`).join('')}
         </ul>`
      : p('<span style="color:#9ca3af;">No items listed.</span>'))
    + (notes
      ? `<div style="margin-top:12px;">
           <div style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px;">Notes &amp; Special Requirements</div>
           <p style="font-size:12px;color:#374151;line-height:1.7;margin:0;white-space:pre-wrap;">${esc(notes)}</p>
         </div>`
      : ''))}

  ${sec('4 · Refund Policy', p(
    'Client is eligible for a <strong>7-Day Refund Window</strong> from project delivery or activation. After 7 days, refunds are not available due to development efforts, hosting/server charges, and resources already incurred.'))}

  ${sec('5 · Hosting &amp; SSL Renewal', p(
    'Hosting and SSL are included for one (1) year from the Service Start Date. Renewal beyond the first year is chargeable separately and requires the Client\'s written approval. Failure to renew may impact website accessibility, email services, and security.'))}

  ${sec('6 · Minor Changes &amp; Additional Work', p(
    'Minor changes are included for 3 months post-launch. Work requiring 30+ minutes is billed at <strong>$40.00/hour</strong>. Major redesigns or new functionality are quoted separately.'))}

  ${sec('7 · Additional Terms', p(
    '<strong>Content &amp; Images:</strong> All content, images, and materials must be provided by the Client. Novelio is not responsible for delays due to missing Client materials.<br><br>' +
    '<strong>Google Business Profile:</strong> GMB approval, ranking, and visibility are governed solely by Google. Novelio makes no guarantees regarding GMB outcomes.<br><br>' +
    '<strong>Support:</strong> Support is limited to services in the selected package. Third-party platform issues are not the responsibility of Novelio.<br><br>' +
    '<strong>Client Responsibilities:</strong> Client must promptly provide: business logo, website content, images/videos, contact details, social media links, and GMB documents where applicable.'))}

  <div data-pdf-block style="text-align:center;font-size:11px;color:#9ca3af;padding:14px 32px;">
    ${COMPANY_LINE}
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
