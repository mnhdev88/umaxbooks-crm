import { NextRequest, NextResponse, after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { analyzeCall, callAnalysisEnabled } from '@/lib/ai/call-analysis'

const STALE_PENDING_MS = 3 * 60 * 1000

/**
 * POST /api/voice/analyze { callId } — (re-)run the Gemini post-call suggestion for one
 * call: the "Get AI suggestion" / "Retry" button on the call card.
 *
 * /api/voice is public in proxy.ts (for Twilio webhooks), so the session check here is
 * the only gate. The work runs after the response; the card updates over realtime.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!callAnalysisEnabled()) {
    return NextResponse.json({ error: 'AI call analysis is not configured (GEMINI_API_KEY).' }, { status: 503 })
  }

  let callId = ''
  try {
    callId = String((await req.json())?.callId || '')
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (!callId) return NextResponse.json({ error: 'Missing callId' }, { status: 400 })

  // RLS lets staff read voice_calls, so this doubles as "may this user see the call".
  const { data: call } = await supabase
    .from('voice_calls')
    .select('call_id, recording_url, ai_status, ai_analyzed_at')
    .eq('call_id', callId)
    .maybeSingle()
  if (!call) return NextResponse.json({ error: 'Call not found' }, { status: 404 })
  if (!call.recording_url) return NextResponse.json({ error: 'This call has no recording' }, { status: 400 })
  // A run in progress is left alone, unless it has been "pending" long enough to be dead.
  const pendingMs = call.ai_analyzed_at ? Date.now() - new Date(call.ai_analyzed_at).getTime() : Infinity
  if (call.ai_status === 'pending' && pendingMs < STALE_PENDING_MS) {
    return NextResponse.json({ ok: true, already: 'pending' })
  }

  after(() => analyzeCall(callId, { force: true }))
  return NextResponse.json({ ok: true }, { status: 202 })
}
