// The standard ("template") text of the Scope of Work document.
//
// Two layers:
//   - the master template, edited by admins in Settings → General and stored in
//     app_settings.scope_template (JSON text). Missing → SCOPE_TEMPLATE_DEFAULT.
//   - an optional per-lead copy in lead_scopes.template (jsonb). NULL means the
//     lead follows the master template; a value is a full snapshot the rep edited
//     for that lead only.
//
// Text fields support **bold** and these placeholders, filled in per lead:
//   {business} {manager} {keywords} {golive} {company} {phone} {email}
// Paragraph fields split on blank lines; a single line break stays a line break.

export interface TextPair {
  title: string
  text:  string
}

export interface HostingRow {
  period:  string
  hosting: string
  ssl:     string
}

export interface ScopeSectionTitles {
  details:     string
  build:       string
  how:         string
  commitments: string
  content:     string
  hosting:     string
  payment:     string
  after:       string
  ready:       string
}

export interface ScopeTemplate {
  company_name:       string
  company_legal_name: string
  company_tagline:    string
  company_address:    string
  company_phone:      string
  company_email:      string

  doc_label:    string
  headline:     string
  highlights:   TextPair[]
  intro:        string
  intro_note:   string

  growth_title: string
  growth_intro: string
  growth:       TextPair[]
  growth_note:  string

  titles:       ScopeSectionTitles

  build_intro:  string
  steps:        TextPair[]

  commitments_intro: string
  commitments:       string[]

  content_text: string
  content_note: string

  hosting_text:  string
  hosting_rows:  HostingRow[]
  hosting_after: string

  payment_intro:   string
  payment_after:   string
  payment_bullets: string[]

  after_launch: TextPair[]

  ready_text: string
  thank_you:  string
}

export const SCOPE_PLACEHOLDERS = ['business', 'manager', 'keywords', 'golive', 'company', 'phone', 'email'] as const
export type ScopeVars = Record<(typeof SCOPE_PLACEHOLDERS)[number], string>

export const SCOPE_TEMPLATE_DEFAULT: ScopeTemplate = {
  company_name:       'Novelio Technologies',
  company_legal_name: 'Novelio Technologies LLC',
  company_tagline:    'YOUR BUSINESS GROWTH PARTNER',
  company_address:    '8 The Green, STE A, Dover, DE 19901',
  company_phone:      '+1 (908) 639-5666',
  company_email:      'info@noveliotech.com',

  doc_label: 'WEBSITE SCOPE OF WORK',
  headline:  'Your website, live first. You pay only once you’re happy.',
  highlights: [
    { title: '$0',         text: 'upfront. Nothing to pay before your site is live.' },
    { title: '5–6 days',   text: 'to use it, share it and see the response.' },
    { title: 'No monthly', text: 'fees. One-time payment, yours for life.' },
  ],
  intro: 'We’ve already built a website for your business, and we’d like to put it to work for you. We take your site live, then you get 5–6 days to use it, show it to customers and see the response. If you like it, you pay. If something isn’t right, tell us and we’ll fix it.',
  intro_note: 'This page simply lists what we’ll do for you, so you know exactly what to expect from us.',

  growth_title: 'More than a website: your business growth partner',
  growth_intro: 'We’re not a website builder. Our job is to help your website bring you customers, so every site we build includes:',
  growth: [
    { title: 'Unique content',                      text: 'Written for your business, not copied from a template or another site, so Google sees it as original.' },
    { title: 'Keywords your customers search',      text: 'At least {keywords} local keywords, like your service plus your city.' },
    { title: 'Thoughtful calls to action',          text: '“Call now,” “Get a quote” and “Get directions” placed where customers make up their minds.' },
    { title: 'Reasons to choose you',               text: 'A clear section on why customers should pick you: experience, reviews, guarantees and what makes you different.' },
    { title: 'Built for your local area',           text: 'Your service areas, address and map, so nearby customers find you first.' },
    { title: 'Trust up front',                      text: 'Reviews, years in business and licenses (where you have them) shown where people look first.' },
    { title: 'Website and Google working together', text: 'Your site and Google Business Profile carry the same details, so each supports the other.' },
    { title: 'No monthly fees',                     text: 'A one-time website fee. No subscription, no recurring charges.' },
  ],
  growth_note: '**Want it even more tailored?** We can send you a short questionnaire about your business, your customers and your products. It’s optional, and your answers help us sharpen your content, keywords and offers.',

  titles: {
    details:     'Your details',
    build:       'What we build for you',
    how:         'How it works',
    commitments: 'Our commitments to you',
    content:     'The content on your website',
    hosting:     'Hosting & SSL',
    payment:     'Payment',
    after:       'After launch',
    ready:       'Ready to go live?',
  },

  build_intro: 'Everything below is included in your website. Nothing here is billed separately.',

  steps: [
    { title: 'We build it',              text: 'Your first version uses information already public about your business.' },
    { title: 'You say “go ahead”',       text: 'A quick reply to our email or text is enough to get started.' },
    { title: 'We take it live',          text: 'Your website goes live within {golive} of your OK.' },
    { title: 'You try it for 5–6 days',  text: 'Open it on your phone, share it with customers, watch for calls and enquiries.' },
    { title: 'We make your changes',     text: 'Tell us what you’d like different and we’ll update it.' },
    { title: 'You pay when comfortable', text: 'Once you’re happy, we send a secure payment link.' },
  ],

  commitments_intro: 'This is what you can count on from Novelio:',
  commitments: [
    '**Live before you pay.** Your website will be up and working on mobile and desktop before we ask for any payment.',
    '**Free hosting and SSL** for 12 months from the day your site goes live.',
    '**We fix our mistakes free.** A wrong phone number, hours or broken link in what we built is corrected at no charge.',
    '**Small changes included** for 3 months after launch.',
    '**No recurring or surprise charges.** Your website fee is one-time. The only ongoing cost is hosting & SSL renewal from year 2 (approx. $100–150 per year), and only if you choose to renew. Anything outside this page is quoted first and done only with your OK.',
    '**No automatic renewals.** We’ll contact you before your first year ends. Nothing renews without your written approval.',
    '**Your content stays yours.** Your business name, logo, photos and text belong to you.',
    '**A real person to call.** {manager} · {phone} · {email}. We reply within one business day.',
  ],

  content_text: 'To save you time, we built the first version from information already public about your business: your Google Business Profile, Facebook page, other social media and current website. That includes photos, services, hours and contact details.\n\nNone of it is fixed. Once you approve the basic website, you can send us your own logo, photos, wording or offers and we’ll swap them in. If anything we used shouldn’t be on your site, tell us and we’ll remove it right away.',
  content_note: 'When you have them, these help us make the site even better: your logo, photos or videos, a list of services and prices, and your social media links. Missing items won’t hold up your launch.',

  hosting_text: 'Hosting and SSL are free for your first year. After that, renewal is about $100–150 per year.',
  hosting_rows: [
    { period: 'Year 1, from go-live date', hosting: 'Free',                               ssl: 'Free' },
    { period: 'Year 2 onward',             hosting: 'Approx. $100–150 per year for both', ssl: 'Included in that amount' },
  ],
  hosting_after: 'We’ll remind you at least 30 days before your first year ends, and we renew only with your written OK. If hosting isn’t renewed, the website and any linked email may stop working, so we’ll make sure you have time to decide.',

  payment_intro: '**No upfront payment.** All we ask is your commitment: once your site has been live for 5–6 days and you’re happy with it, you complete the payment.',
  payment_after: 'You pay once and the website is yours for life. No monthly fees, no subscription. The only later cost is the optional hosting & SSL renewal from year 2.',
  payment_bullets: [
    '**How:** a secure payment link by email or text (card or bank transfer).',
    '**Not quite right?** Tell us what to change and we’ll fix it before you pay.',
    '**Decided it’s not for you?** Let us know and we’ll take the website offline. You owe nothing.',
    '**Haven’t heard from you?** We’ll call to check in. If we can’t reach you within 14 days of launch, we may pause the site until we’ve spoken.',
  ],

  after_launch: [
    { title: 'First 3 months',             text: 'Small changes (text, photos, hours, prices, minor layout tweaks) are included.' },
    { title: 'Larger requests',            text: 'Work over 30 minutes is $40 per hour. We tell you the estimate before starting.' },
    { title: 'New features or a redesign', text: 'Quoted separately, and only done with your approval.' },
  ],

  ready_text: 'Just reply **“Approved – go live”** to the email or text this came with, or sign below. That’s all we need to launch your website.',
  thank_you:  'Thank you for trusting us with your website.',
}

// ---------------------------------------------------------------------------
// Sanitizing. Anything missing or of the wrong type falls back to the default,
// so a template saved before a field existed still renders in full.
// ---------------------------------------------------------------------------

export const TPL_MAX_SHORT = 200
export const TPL_MAX_TEXT  = 800
export const TPL_MAX_LONG  = 4000
export const TPL_MAX_ITEMS = 30

type Kind = 'short' | 'text' | 'long'
const LIMIT: Record<Kind, number> = { short: TPL_MAX_SHORT, text: TPL_MAX_TEXT, long: TPL_MAX_LONG }

/** Max length of each plain string field (company details, headings, paragraphs). */
export const TPL_STRING_KIND: Record<Exclude<keyof ScopeTemplate,
  'highlights' | 'growth' | 'titles' | 'steps' | 'commitments' | 'hosting_rows' | 'payment_bullets' | 'after_launch'>, Kind> = {
  company_name: 'short', company_legal_name: 'short', company_tagline: 'short',
  company_address: 'short', company_phone: 'short', company_email: 'short',
  doc_label: 'short', headline: 'short', intro: 'long', intro_note: 'text',
  growth_title: 'short', growth_intro: 'text', growth_note: 'text',
  build_intro: 'text', commitments_intro: 'text',
  content_text: 'long', content_note: 'text',
  hosting_text: 'text', hosting_after: 'text',
  payment_intro: 'text', payment_after: 'text',
  ready_text: 'text', thank_you: 'short',
}

/** Trims ends and line ends, collapses runs of 3+ newlines, caps the length. */
function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  return v
    .replace(/\r\n?/g, '\n')
    .split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max)
}

function cleanList<T>(v: unknown, fallback: T[], item: (e: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return fallback.map(x => (typeof x === 'object' ? { ...x } : x))
  const out: T[] = []
  for (const e of v) {
    const r = item(e)
    if (r) out.push(r)
    if (out.length === TPL_MAX_ITEMS) break
  }
  return out
}

function pair(e: unknown): TextPair | null {
  if (!e || typeof e !== 'object') return null
  const r = e as Record<string, unknown>
  const title = cleanText(r.title, TPL_MAX_SHORT) ?? ''
  const text  = cleanText(r.text,  TPL_MAX_TEXT)  ?? ''
  return title || text ? { title, text } : null
}

function hostingRow(e: unknown): HostingRow | null {
  if (!e || typeof e !== 'object') return null
  const r = e as Record<string, unknown>
  const period  = cleanText(r.period,  TPL_MAX_SHORT) ?? ''
  const hosting = cleanText(r.hosting, TPL_MAX_SHORT) ?? ''
  const ssl     = cleanText(r.ssl,     TPL_MAX_SHORT) ?? ''
  return period || hosting || ssl ? { period, hosting, ssl } : null
}

function line(e: unknown): string | null {
  return cleanText(e, TPL_MAX_TEXT) || null
}

/** Accepts an object or JSON text; returns a complete, safe template. */
export function sanitizeScopeTemplate(value: unknown): ScopeTemplate {
  let raw: unknown = value
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { raw = null }
  }
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  const D = SCOPE_TEMPLATE_DEFAULT

  const out = { ...D } as ScopeTemplate
  for (const [k, kind] of Object.entries(TPL_STRING_KIND) as [keyof typeof TPL_STRING_KIND, Kind][]) {
    out[k] = cleanText(r[k], LIMIT[kind]) ?? D[k]
  }

  const t = (r.titles && typeof r.titles === 'object' ? r.titles : {}) as Record<string, unknown>
  out.titles = { ...D.titles }
  for (const k of Object.keys(D.titles) as (keyof ScopeSectionTitles)[]) {
    out.titles[k] = cleanText(t[k], TPL_MAX_SHORT) || D.titles[k]
  }

  out.highlights      = cleanList(r.highlights,      D.highlights,      pair)
  out.growth          = cleanList(r.growth,          D.growth,          pair)
  out.steps           = cleanList(r.steps,           D.steps,           pair)
  out.after_launch    = cleanList(r.after_launch,    D.after_launch,    pair)
  out.hosting_rows    = cleanList(r.hosting_rows,    D.hosting_rows,    hostingRow)
  out.commitments     = cleanList(r.commitments,     D.commitments,     line)
  out.payment_bullets = cleanList(r.payment_bullets, D.payment_bullets, line)

  // Company name is used in the header, footer and signature block.
  if (!out.company_name) out.company_name = D.company_name
  if (!out.company_legal_name) out.company_legal_name = out.company_name
  return out
}

/** A deep copy, so editing one never changes another. */
export function cloneScopeTemplate(t: ScopeTemplate): ScopeTemplate {
  return JSON.parse(JSON.stringify(t)) as ScopeTemplate
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function escHtml(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ))
}

/**
 * Template text → safe HTML: escapes everything, then turns **x** into bold,
 * fills {placeholders} (their values are escaped too) and keeps line breaks.
 */
export function fmtTemplate(text: string, vars: ScopeVars): string {
  return escHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? escHtml(vars[k as keyof ScopeVars]) : m))
    .replace(/\n/g, '<br>')
}

/** Splits a paragraph field on blank lines. */
export function paragraphs(text: string): string[] {
  return text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean)
}
