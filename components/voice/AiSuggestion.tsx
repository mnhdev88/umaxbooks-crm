'use client'

import { useState } from 'react'
import { Sparkles, Loader2, RotateCw, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import type { VoiceCall } from '@/types'

const INTEREST: Record<string, { label: string; cls: string }> = {
  interested:     { label: 'Interested',     cls: 'bg-emerald-900/30 text-emerald-400 border-emerald-800/40' },
  maybe:          { label: 'Maybe',          cls: 'bg-amber-900/30 text-amber-400 border-amber-800/40' },
  not_interested: { label: 'Not interested', cls: 'bg-red-900/30 text-red-400 border-red-800/40' },
  unclear:        { label: 'Unclear',        cls: 'bg-slate-800 text-slate-400 border-slate-700' },
}

const NEXT_STEP: Record<string, string> = {
  book_demo:  'Book a demo',
  pitch_seo:  'Pitch SEO',
  send_audit: 'Send an audit',
  call_back:  'Call back',
  send_info:  'Send info',
  drop:       'Drop the lead',
  none:       'No action',
}

const STALE_PENDING_MS = 3 * 60 * 1000

/**
 * Gemini's post-call suggestion on a Twilio call card. Suggest-only: it shows the AI's
 * read of the call next to the agent's own wrap-up and never changes the lead.
 * Updates arrive through the card list's realtime subscription.
 */
export function AiSuggestion({ call }: { call: VoiceCall }) {
  const [requesting, setRequesting] = useState(false)
  // Read once on mount (render must stay pure); a reload re-evaluates staleness.
  const [mountedAt] = useState(() => Date.now())
  const status = call.ai_status ?? null
  const a = call.ai_analysis ?? null

  const stale = status === 'pending' && call.ai_analyzed_at
    && mountedAt - new Date(call.ai_analyzed_at).getTime() > STALE_PENDING_MS

  async function run() {
    if (!call.call_id) return
    setRequesting(true)
    try {
      const res = await fetch('/api/voice/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callId: call.call_id }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) toast.error(body?.error || 'Could not start the AI suggestion')
      else toast.success('AI is listening to the call. The suggestion appears here in a moment.')
    } catch {
      toast.error('Could not start the AI suggestion')
    } finally {
      setRequesting(false)
    }
  }

  const runButton = (label: string) => (
    <button
      onClick={run}
      disabled={requesting}
      className="inline-flex items-center gap-1 text-[11px] text-violet-300 hover:text-violet-200 disabled:opacity-50"
    >
      {requesting ? <Loader2 size={11} className="animate-spin" /> : <RotateCw size={11} />} {label}
    </button>
  )

  // Never analysed: only offer the button when there's something to listen to.
  if (!status) {
    if (!call.recording_url) return null
    return (
      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        <Sparkles size={12} className="text-violet-400" />
        {runButton('Get AI suggestion')}
      </div>
    )
  }

  if (status === 'pending') {
    return (
      <div className="flex items-center gap-2 text-xs text-violet-300 bg-violet-950/30 border border-violet-800/30 rounded-lg px-3 py-2">
        {stale ? <Sparkles size={12} /> : <Loader2 size={12} className="animate-spin" />}
        {stale ? 'The AI suggestion did not finish.' : 'AI is listening to the call…'}
        {stale && <span className="ml-auto">{runButton('Retry')}</span>}
      </div>
    )
  }

  if (status === 'failed' || status === 'skipped') {
    return (
      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        <Sparkles size={12} className="text-slate-600" />
        <span className="truncate" title={call.ai_error || undefined}>
          {status === 'failed' ? 'AI suggestion failed' : 'No AI suggestion'}
          {call.ai_error ? `: ${call.ai_error}` : ''}
        </span>
        {call.recording_url && <span className="ml-auto shrink-0">{runButton(status === 'failed' ? 'Retry' : 'Analyse anyway')}</span>}
      </div>
    )
  }

  if (!a) return null
  const interest = INTEREST[a.interest] ?? INTEREST.unclear

  return (
    <div className="bg-violet-950/25 border border-violet-800/30 rounded-lg p-3 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <Sparkles size={13} className="text-violet-400" />
        <span className="text-xs font-semibold text-violet-200">AI suggestion</span>
        <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-md border ${interest.cls}`}>
          {interest.label}
        </span>
        <span className="ml-auto">{runButton('Re-run')}</span>
      </div>

      <div className="flex items-start gap-2">
        <ArrowRight size={13} className="text-violet-400 mt-0.5 shrink-0" />
        <p className="text-xs text-slate-200">
          <span className="font-semibold text-violet-200">{NEXT_STEP[a.next_step] ?? a.next_step}</span>
          {a.callback_time ? <span className="text-slate-400"> ({a.callback_time})</span> : null}
          {a.next_step_detail ? <span className="text-slate-300">: {a.next_step_detail}</span> : null}
        </p>
      </div>

      {a.summary && <p className="text-xs text-slate-400 leading-relaxed">{a.summary}</p>}
      {a.interest_reason && (
        <p className="text-[11px] text-slate-500"><span className="text-slate-400">Why:</span> {a.interest_reason}</p>
      )}
      {a.objections?.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-slate-500">Objections:</span>
          {a.objections.map((o, i) => (
            <span key={i} className="text-[11px] px-1.5 py-0.5 rounded bg-red-950/40 text-red-300 border border-red-900/40">{o}</span>
          ))}
        </div>
      )}
      <p className="text-[10px] text-slate-600">AI suggestion only. Check the recording before acting on it.</p>
    </div>
  )
}
