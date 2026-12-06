import { NextRequest, NextResponse, after } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyTwilioRequest, userIdFromIdentity, createDialerTranscript } from '@/lib/voice/twilio'
import { analyzeCall, callAnalysisEnabled } from '@/lib/ai/call-analysis'

/**
 * POST /api/voice/twilio/status — Twilio call lifecycle + recording callbacks for the
 * browser dialer. The Twilio analog of /api/voice/webhook (Bland).
 *
 * Public (no session) — covered by the /api/voice whitelist in proxy.ts. Two kinds of
 * callbacks arrive here, both keyed to the parent CallSid (set as ?kind= on the URL by
 * the /voice TwiML route):
 *   kind=dial      — fires when the dialed leg ends; carries DialCallStatus + duration.
 *   kind=recording — fires when the recording is ready; carries RecordingUrl + duration.
 *
 * Both upsert onto the same voice_calls row (unique on call_id) so they merge. We also
 * roll the latest outcome onto the lead and drop a timeline entry — best-effort, never
 * failing the webhook over our own storage.
 */
export async function POST(req: NextRequest) {
  // Shared-secret check (mirrors the Bland webhook), then Twilio signature verification.
  const expected = process.env.TWILIO_WEBHOOK_SECRET
  const provided = req.nextUrl.searchParams.get('secret')
  if (expected && provided !== expected) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const form = await req.formData()
  const params: Record<string, string> = {}
  for (const [k, v] of form.entries()) params[k] = typeof v === 'string' ? v : ''

  const signature = req.headers.get('x-twilio-signature')
  // Twilio signs over the EXACT URL it called, including our query string.
  const verifyUrl = `${process.env.NEXT_PUBLIC_APP_URL}${req.nextUrl.pathname}${req.nextUrl.search}`
  if (!verifyTwilioRequest(signature, verifyUrl, params)) {
    return new NextResponse('Forbidden', { status: 403 })
  }

  const kind = req.nextUrl.searchParams.get('kind') || 'dial'
  const leadId = req.nextUrl.searchParams.get('leadId') || null
  const agentIdentity = req.nextUrl.searchParams.get('agent') || ''
  const agentUserId = userIdFromIdentity(agentIdentity)
  // Which pool number placed this call (set by the /voice TwiML route). Drives the
  // per-number daily cap and the health table in Settings → Caller Numbers.
  const fromNumber = req.nextUrl.searchParams.get('from') || null
  // Inbound calls route their recording callbacks here too (see /incoming). Without
  // this the row below would stamp direction='outbound' over an inbound call and
  // count it against a caller number's daily cap.
  const direction = req.nextUrl.searchParams.get('direction') === 'inbound' ? 'inbound' : 'outbound'

  const callSid = params.CallSid || params.ParentCallSid || ''
  if (!callSid) return twiml()

  // Build the partial row for this callback kind. Upsert merges with the other kind.
  const row: Record<string, unknown> = {
    provider: 'twilio',
    call_id: callSid,
    lead_id: leadId,
    direction,
  }
  if (fromNumber) row.from_number = fromNumber
  // Only stamp the agent when this callback actually carries one. Inbound recording
  // callbacks don't, and blindly writing null would erase the agent /incoming
  // resolved for the call.
  if (agentUserId) row.agent_user_id = agentUserId

  if (kind === 'recording') {
    if (params.RecordingUrl) row.recording_url = params.RecordingUrl
    if (params.RecordingDuration) row.call_length_min = Number(params.RecordingDuration) / 60
    // Kick off Conversational Intelligence transcription of this recording. The transcript
    // arrives later on /api/voice/twilio/transcript and is matched back by CallSid. Best-effort.
    if (params.RecordingSid) {
      createDialerTranscript(params.RecordingSid, callSid).catch((e) =>
        console.error('[voice/twilio/status] createDialerTranscript failed', e)
      )
    }
  } else {
    // dial action callback
    const status = params.DialCallStatus || params.CallStatus || null
    row.status = status
    // NB: this is Twilio's status renamed, not detection — 'completed' only means the
    // line was picked up by something, and a voicemail box picks up the line too. The
    // report no longer trusts it on its own: only the agent's wrap-up promotes a call to
    // 'connected' (classifyCall in lib/dialer-report.ts). Twilio AMD is not enabled.
    row.answered_by = status === 'completed' ? 'human' : status
    row.completed = status === 'completed'
    if (params.DialCallDuration) {
      row.duration_sec = Number(params.DialCallDuration)
      row.call_length_min = Number(params.DialCallDuration) / 60
    }
  }

  console.log('[voice/twilio/status]', { kind, callSid, leadId, agentUserId, status: row.status })

  try {
    const supabase = createServiceClient()

    // Never overwrite an outcome the agent already filed. Twilio retries the dial
    // callback, and a retry (or a callback that simply lost the race to a fast wrap-up)
    // would otherwise reset an agent-marked voicemail back to the default 'human' and
    // hand it straight back into the connected bucket.
    if (kind === 'dial') {
      const { data: existing } = await supabase
        .from('voice_calls')
        .select('disposition_at, answered_by')
        .eq('call_id', callSid)
        .maybeSingle()
      if (existing?.disposition_at || ['voicemail', 'hangup', 'unknown'].includes(existing?.answered_by ?? '')) {
        delete row.answered_by
        delete row.status
        delete row.completed
      }
    }

    await supabase
      .from('voice_calls')
      .upsert(row, { onConflict: 'call_id', ignoreDuplicates: false })

    // Roll up + timeline only on the dial callback (the one with the outcome), and only
    // when we know the lead.
    if (kind === 'dial' && leadId) {
      const status = (row.status as string) || 'unknown'
      await supabase
        .from('leads')
        .update({
          last_call_outcome: status,
          last_call_at: new Date().toISOString(),
        })
        .eq('id', leadId)

      const mins =
        typeof row.duration_sec === 'number' ? `${((row.duration_sec as number) / 60).toFixed(1)} min` : null
      const details = [
        'Live dialer call (Twilio).',
        `Outcome: ${status}.`,
        mins ? `Length: ${mins}.` : null,
      ]
        .filter(Boolean)
        .join(' ')

      await supabase.from('activity_logs').insert({
        lead_id: leadId,
        user_id: agentUserId,
        action: 'Dialer Call',
        details,
      })
    }
  } catch (e) {
    console.error('[voice/twilio/status] failed to persist', callSid, e)
  }

  // Post-call AI suggestion (Gemini listens to the recording). Runs after Twilio has its
  // reply, so a slow model can never time out the webhook. analyzeCall never throws.
  if (kind === 'recording' && params.RecordingUrl && callAnalysisEnabled()) {
    after(() => analyzeCall(callSid))
  }

  return twiml()
}

/**
 * Empty TwiML response. The <Dial action> callback REQUIRES a TwiML document back —
 * returning JSON makes Twilio raise error 12300 (Invalid Content-Type) and tear down the
 * call (surfacing as ConnectionError 31005 in the browser SDK). An empty <Response/> tells
 * Twilio there's nothing more to do, so the parent call ends cleanly. The recording
 * status-callback ignores the body, so this is harmless there too.
 */
function twiml(): NextResponse {
  return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response/>', {
    headers: { 'Content-Type': 'text/xml' },
  })
}
