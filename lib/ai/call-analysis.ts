import { createServiceClient } from '@/lib/supabase/service'

/**
 * Post-call AI suggestion: Gemini listens to the Twilio recording of a call and returns a
 * short summary, how interested the prospect sounded, and the next step it recommends
 * (book a demo, pitch SEO, send an audit, call back, drop).
 *
 * Suggest-only by design: results go into voice_calls.ai_* and nothing else. The agent's
 * own wrap-up (interested / notes) and the lead's status are never touched.
 *
 * Env:
 *   GEMINI_API_KEY  – Google AI Studio key. Unset = the feature is off.
 *   GEMINI_MODEL    – optional, defaults to gemini-3.8-flash (must accept audio input).
 */

const DEFAULT_MODEL = 'gemini-3.8-flash'
/** Calls shorter than this are almost always voicemail, a gatekeeper or a hang-up. */
const MIN_SECONDS = 30
/** Inline audio limit for generateContent is ~20 MB per request; stay well under it. */
const MAX_AUDIO_BYTES = 15 * 1024 * 1024

export const INTEREST_VALUES = ['interested', 'maybe', 'not_interested', 'unclear'] as const
export const NEXT_STEP_VALUES = [
  'book_demo', 'pitch_seo', 'send_audit', 'call_back', 'send_info', 'drop', 'none',
] as const

export interface CallAnalysis {
  conversation: boolean
  summary: string
  interest: (typeof INTEREST_VALUES)[number]
  interest_reason: string
  next_step: (typeof NEXT_STEP_VALUES)[number]
  next_step_detail: string
  callback_time: string | null
  objections: string[]
  services_discussed: string[]
}

export function callAnalysisEnabled(): boolean {
  return !!process.env.GEMINI_API_KEY
}

/** Whether a call is worth sending to Gemini at all (the "real conversations" rule). */
function eligibility(call: {
  recording_url: string | null
  duration_sec: number | null
  call_length_min: number | null
  answered_by: string | null
  inbound_outcome: string | null
  direction: string | null
}): string | null {
  if (!call.recording_url) return 'No recording'
  const secs = typeof call.duration_sec === 'number'
    ? call.duration_sec
    : typeof call.call_length_min === 'number' ? call.call_length_min * 60 : null
  if (secs !== null && secs < MIN_SECONDS) return `Shorter than ${MIN_SECONDS} seconds`
  if (['voicemail', 'hangup'].includes(call.answered_by ?? '')) return `Marked ${call.answered_by}`
  if (call.direction === 'inbound' && !call.inbound_outcome?.startsWith('answered')) {
    return 'Inbound call was not answered'
  }
  return null
}

const PROMPT = `You are a sales coach for Novelio, an agency that cold-calls local US businesses.
What Novelio sells:
- A free custom demo website built for the business ("live first, pay when happy").
- Local SEO (Google ranking, Google Business Profile, reviews).
- A free website/SEO audit report as a door-opener.

Listen to this recorded sales call between a Novelio agent and a prospect, then return JSON only.
Rules:
- conversation: false if no real two-way conversation with the prospect happened (voicemail,
  IVR, ringing, wrong number, instant hang-up). Then keep the other fields minimal.
- summary: 2-3 plain sentences on what was said.
- interest: how interested the PROSPECT sounded (not the agent).
- interest_reason: one short line with the evidence.
- next_step: the single best next action:
  book_demo  = open to seeing a website / needs a new or better site
  pitch_seo  = already has a decent site but wants more calls/customers/Google ranking
  send_audit = curious but not ready; an audit could warm them up
  call_back  = asked to be called later, or the decision maker was not available
  send_info  = asked for details by email/text
  drop       = clearly not interested, asked not to be called, or a bad fit
  none       = no conversation happened
- next_step_detail: one concrete sentence the agent can act on (who, what, when).
- callback_time: the time/day they asked to be called back, as said, else null.
- objections: short phrases (e.g. "too expensive", "already has a web guy"); [] if none.
- services_discussed: any of "website", "seo", "google_business_profile", "audit", "ads", "other".
Do not invent details that were not said on the call.`

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    conversation: { type: 'BOOLEAN' },
    summary: { type: 'STRING' },
    interest: { type: 'STRING', enum: [...INTEREST_VALUES] },
    interest_reason: { type: 'STRING' },
    next_step: { type: 'STRING', enum: [...NEXT_STEP_VALUES] },
    next_step_detail: { type: 'STRING' },
    callback_time: { type: 'STRING', nullable: true },
    objections: { type: 'ARRAY', items: { type: 'STRING' } },
    services_discussed: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: [
    'conversation', 'summary', 'interest', 'interest_reason',
    'next_step', 'next_step_detail', 'objections', 'services_discussed',
  ],
}

/** Download the recording as MP3 using the account's Basic auth (Twilio URLs need it). */
export async function fetchRecording(recordingUrl: string): Promise<Buffer> {
  const target = new URL(recordingUrl)
  if (!/(^|\.)twilio\.com$/.test(target.hostname)) throw new Error('Recording is not Twilio-hosted')
  if (!/\.(mp3|wav)$/i.test(target.pathname)) target.pathname += '.mp3'

  const sid = process.env.TWILIO_ACCOUNT_SID
  const token = process.env.TWILIO_AUTH_TOKEN
  if (!sid || !token) throw new Error('Twilio not configured')
  const auth = Buffer.from(`${sid}:${token}`).toString('base64')

  // The recording callback can land a moment before the media is served; retry briefly.
  let lastStatus = 0
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(target.toString(), { headers: { Authorization: `Basic ${auth}` } })
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length > MAX_AUDIO_BYTES) throw new Error('Recording too large to analyse')
      return buf
    }
    lastStatus = res.status
    await new Promise(r => setTimeout(r, 3000 * (attempt + 1)))
  }
  throw new Error(`Recording download failed (HTTP ${lastStatus})`)
}

export async function askGemini(audio: Buffer, leadContext: string): Promise<CallAnalysis> {
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY!,
      },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { text: `${PROMPT}\n\nWhat the CRM knows about this lead:\n${leadContext}` },
            { inline_data: { mime_type: 'audio/mpeg', data: audio.toString('base64') } },
          ],
        }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    }
  )

  type GeminiBody = {
    error?: { message?: string }
    candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[]
  }
  const body = await res.json().catch(() => null) as GeminiBody | null
  if (!res.ok) {
    throw new Error(`Gemini ${res.status}: ${body?.error?.message?.slice(0, 300) || 'request failed'}`)
  }
  const text: string = (body?.candidates?.[0]?.content?.parts || [])
    .map(p => p?.text || '')
    .join('')
    .trim()
  if (!text) throw new Error(`Gemini returned no text (${body?.candidates?.[0]?.finishReason || 'unknown'})`)

  const raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  return normalise(raw)
}

/** Defend against an off-schema answer rather than storing junk the UI can't render. */
function normalise(raw: Record<string, unknown> | null): CallAnalysis {
  const pick = <T extends readonly string[]>(v: unknown, allowed: T, fallback: T[number]): T[number] =>
    (allowed as readonly string[]).includes(String(v)) ? (v as T[number]) : fallback
  const strArr = (v: unknown) => Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 8) : []
  const conversation = raw?.conversation !== false
  return {
    conversation,
    summary: String(raw?.summary || '').slice(0, 1200),
    interest: pick(raw?.interest, INTEREST_VALUES, 'unclear'),
    interest_reason: String(raw?.interest_reason || '').slice(0, 400),
    next_step: conversation ? pick(raw?.next_step, NEXT_STEP_VALUES, 'none') : 'none',
    next_step_detail: String(raw?.next_step_detail || '').slice(0, 400),
    callback_time: raw?.callback_time ? String(raw.callback_time).slice(0, 120) : null,
    objections: strArr(raw?.objections),
    services_discussed: strArr(raw?.services_discussed),
  }
}

/**
 * Analyse one call by its Twilio CallSid. Safe to call more than once (re-analyse).
 * With force=false, calls that fail the "real conversation" rule are marked skipped
 * without spending a Gemini request. Never throws: failures land in ai_status/ai_error.
 */
export async function analyzeCall(callSid: string, { force = false } = {}): Promise<void> {
  if (!callAnalysisEnabled()) return
  const supabase = createServiceClient()

  const { data: call } = await supabase
    .from('voice_calls')
    .select('id, lead_id, recording_url, duration_sec, call_length_min, answered_by, inbound_outcome, direction, ai_status')
    .eq('call_id', callSid)
    .maybeSingle()
  if (!call) return
  // A second recording callback (Twilio retries) must not start a parallel run.
  if (!force && (call.ai_status === 'pending' || call.ai_status === 'done')) return

  const reason = eligibility(call)
  if (reason && !(force && call.recording_url)) {
    await supabase.from('voice_calls')
      .update({ ai_status: 'skipped', ai_error: reason, ai_analyzed_at: new Date().toISOString() })
      .eq('id', call.id)
    return
  }

  // ai_analyzed_at doubles as "pending since", so the card can offer a retry on a run
  // that died mid-way (e.g. a server restart).
  await supabase.from('voice_calls')
    .update({ ai_status: 'pending', ai_error: null, ai_analyzed_at: new Date().toISOString() })
    .eq('id', call.id)

  try {
    let leadContext = 'Unknown lead.'
    if (call.lead_id) {
      const { data: lead } = await supabase
        .from('leads')
        .select('company_name, name, city, state, website_url, gmb_category, status')
        .eq('id', call.lead_id)
        .maybeSingle()
      if (lead) {
        leadContext = [
          `Business: ${lead.company_name || 'unknown'}${lead.gmb_category ? ` (${lead.gmb_category})` : ''}`,
          lead.name ? `Contact: ${lead.name}` : null,
          lead.city || lead.state ? `Location: ${[lead.city, lead.state].filter(Boolean).join(', ')}` : null,
          `Website on file: ${lead.website_url || 'none'}`,
          lead.status ? `CRM stage: ${lead.status}` : null,
        ].filter(Boolean).join('\n')
      }
    }

    const audio = await fetchRecording(call.recording_url!)
    const analysis = await askGemini(audio, leadContext)

    await supabase.from('voice_calls').update({
      ai_status: analysis.conversation ? 'done' : 'skipped',
      ai_analysis: analysis,
      ai_error: analysis.conversation ? null : 'No real conversation on the recording',
      ai_analyzed_at: new Date().toISOString(),
    }).eq('id', call.id)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[call-analysis] failed', callSid, msg)
    await supabase.from('voice_calls').update({
      ai_status: 'failed',
      ai_error: msg.slice(0, 500),
      ai_analyzed_at: new Date().toISOString(),
    }).eq('id', call.id)
  }
}
