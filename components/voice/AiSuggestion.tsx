'use client'

import { useState } from 'react'
import { Sparkles, Loader2, RotateCw, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import type { VoiceCall } from '@/types'

const INTEREST: Record<string, { label: string; cls: string }> = {
  interested:     { label: 'Interested',     cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  maybe:          { label: 'Maybe',          cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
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

  // Theme note: only orange/red/slate classes are used here because globals.css remaps
  // exactly those for the light theme (orange = the brand violet). Plain violet classes
  // are not remapped and wash out on a light background.
  const runButton = (label: string) => (
    <button
      onClick={run}
      disabled={requesting}
      className="inline-flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 disabled:opacity-50"
    >
      {requesting ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />} {label}
    </button>
  )

  // Never analysed: only offer the button when there's something to listen to.
  if (!status) {
    if (!call.recording_url) return null
    return (
      <div className="flex items-center gap-2">
        <Sparkles size={13} className="text-orange-400" />
        {runButton('Get AI suggestion')}
      </div>
    )
  }

  if (status === 'pending') {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-300 bg-orange-900/10 border border-orange-800/40 rounded-lg px-3 py-2.5">
        {stale
          ? <Sparkles size={14} className="text-orange-400" />
          : <Loader2 size={14} className="animate-spin text-orange-400" />}
        {stale ? 'The AI suggestion did not finish.' : 'AI is listening to the call…'}
        {stale && <span className="ml-auto">{runButton('Retry')}</span>}
      </div>
    )
  }

  if (status === 'failed' || status === 'skipped') {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Sparkles size={13} className="text-slate-500" />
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
  const label = 'text-[11px] font-semibold uppercase tracking-wide text-slate-500'

  return (
    <div className="bg-orange-900/10 border border-orange-800/40 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 flex-wrap px-4 py-2.5 border-b border-orange-800/40">
        <Sparkles size={15} className="text-orange-400" />
        <span className="text-sm font-semibold text-slate-100">AI suggestion</span>
        <span className={`inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-md border ${interest.cls}`}>
          {interest.label}
        </span>
        <span className="ml-auto">{runButton('Re-run')}</span>
      </div>

      <div className="px-4 py-3 space-y-3">
        {/* Next step: the thing to act on, so it leads */}
        <div className="space-y-1.5">
          <p className={label}>Next step</p>
          <div className="flex items-start gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-sm font-semibold px-2.5 py-0.5 rounded-md bg-orange-900/30 text-orange-400 border border-orange-800/40 shrink-0">
              <ArrowRight size={13} /> {NEXT_STEP[a.next_step] ?? a.next_step}
              {a.callback_time ? <span className="font-normal">· {a.callback_time}</span> : null}
            </span>
          </div>
          {a.next_step_detail && (
            <p className="text-sm text-slate-200 leading-relaxed">{a.next_step_detail}</p>
          )}
        </div>

        {a.summary && (
          <div className="space-y-1">
            <p className={label}>Summary</p>
            <p className="text-sm text-slate-300 leading-relaxed">{a.summary}</p>
          </div>
        )}

        {a.interest_reason && (
          <div className="space-y-1">
            <p className={label}>Why</p>
            <p className="text-sm text-slate-300 leading-relaxed">{a.interest_reason}</p>
          </div>
        )}

        {a.objections?.length > 0 && (
          <div className="space-y-1.5">
            <p className={label}>Objections</p>
            <div className="flex items-center gap-1.5 flex-wrap">
              {a.objections.map((o, i) => (
                <span key={i} className="text-xs font-medium px-2 py-0.5 rounded-md bg-red-900/30 text-red-400 border border-red-800/40">{o}</span>
              ))}
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-500 pt-1">AI suggestion only. Check the recording before acting on it.</p>
      </div>
    </div>
  )
}
