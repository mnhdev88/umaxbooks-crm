'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Clock, Coffee, Loader2, LogIn, LogOut, Play } from 'lucide-react'
import { useAttendance } from './AttendanceProvider'
import { fmtClock, fmtDuration } from '@/lib/attendance'

/**
 * Header status pill: Clock in → Working (time today) → On break (time left /
 * over) → Clocked out. Click for the menu (take a break, clock out).
 * Renders nothing for roles that don't clock in.
 */
export function AttendancePill() {
  const { status, receivedAt, offset, busy, enabled, clockedIn, onBreak, act } = useAttendance()
  const [open, setOpen] = useState(false)
  const [confirmOut, setConfirmOut] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const wrapRef = useRef<HTMLDivElement>(null)

  // Tick once a second while there is a clock to show.
  useEffect(() => {
    if (!clockedIn) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [clockedIn])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey  = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!enabled || !status) return null

  const serverNow = now + offset
  const since = Math.max(0, (serverNow - receivedAt) / 1000)
  const worked = status.worked_seconds + (clockedIn && !onBreak ? since : 0)
  const required = status.required_hours * 3600
  const br = status.open_break
  const breakLeft = br
    ? br.allowed_minutes * 60 - (serverNow - new Date(br.started_at).getTime()) / 1000
    : 0

  async function run(action: 'clock_in' | 'clock_out' | 'break_start' | 'break_end', type?: string) {
    const ok = await act(action, type)
    if (ok) setOpen(false)
  }

  // ---- Not clocked in: a plain button --------------------------------------
  if (!clockedIn) {
    return (
      <button
        type="button"
        onClick={() => run('clock_in')}
        disabled={busy}
        title={status.clocked_out_today ? `Worked ${fmtDuration(status.worked_seconds)} today` : 'Start your working day'}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : <LogIn size={13} />}
        {status.clocked_out_today ? 'Clock in again' : 'Clock in'}
      </button>
    )
  }

  const over = br && breakLeft < 0
  const pillCls = br
    ? over
      ? 'bg-red-500/15 text-red-300 border-red-500/40'
      : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => { setOpen(o => !o); setConfirmOut(false) }}
        aria-expanded={open}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${pillCls}`}
      >
        {br ? <Coffee size={13} /> : <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />}
        {br
          ? <span>{br.break_label} · {over ? `over ${fmtClock(-breakLeft)}` : `${fmtClock(breakLeft)} left`}</span>
          : <span><span className="hidden sm:inline">Working </span>{fmtDuration(worked)}</span>}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-800 bg-slate-900 p-3.5 shadow-xl shadow-black/40 space-y-3">
          {/* Today */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 flex items-center gap-1.5"><Clock size={12} /> Worked today</span>
              <span className="text-slate-100 font-semibold tabular-nums">{fmtDuration(worked)} / {status.required_hours}h</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, (worked / required) * 100)}%` }} />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Clocked in {new Date(status.session!.clock_in).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
              <span>Breaks {fmtDuration(status.break_seconds + (br ? since : 0))}</span>
            </div>
            {!!status.late_minutes && (
              <p className="text-[11px] text-amber-400">
                Late by {fmtDuration(status.late_minutes * 60)} today (start time {status.start_time}).
              </p>
            )}
            {status.weekly_off && (
              <p className="text-[11px] text-slate-400">Today is your weekly off.</p>
            )}
            {status.session?.outside_window && (
              <p className="text-[11px] text-amber-400">Clocked in outside the working window.</p>
            )}
          </div>

          {/* Break */}
          {br ? (
            <button
              type="button"
              onClick={() => run('break_end')}
              disabled={busy}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} End break, back to work
            </button>
          ) : (
            <div>
              <p className="text-[11px] font-semibold text-slate-300 mb-1.5">Take a break</p>
              <div className="space-y-1">
                {status.break_types.map(t => {
                  const used = status.breaks_used[t.key] ?? 0
                  const full = used >= t.max_count
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => run('break_start', t.key)}
                      disabled={busy}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-sm text-slate-200 bg-slate-800/70 hover:bg-slate-800 disabled:opacity-60 transition-colors"
                    >
                      <span className="flex items-center gap-2"><Coffee size={13} className="text-amber-400" /> {t.label} <span className="text-slate-500 text-xs">{t.minutes} min</span></span>
                      <span className={`text-[11px] ${full ? 'text-red-400' : 'text-slate-500'}`}>{used}/{t.max_count} used</span>
                    </button>
                  )
                })}
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">Calls are paused while you are on a break.</p>
            </div>
          )}

          {/* Clock out */}
          <div className="pt-2 border-t border-slate-800">
            {confirmOut ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-300">
                  Clock out for today?{worked < required ? ` You have ${fmtDuration(required - worked)} left of your ${status.required_hours} hours.` : ''}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => run('clock_out')} disabled={busy}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white transition-colors">
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <LogOut size={13} />} Clock out
                  </button>
                  <button type="button" onClick={() => setConfirmOut(false)}
                    className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmOut(true)}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                <LogOut size={13} /> Clock out
              </button>
            )}
          </div>

          <Link href="/attendance" onClick={() => setOpen(false)}
            className="block text-center text-[11px] text-slate-400 hover:text-orange-300 transition-colors">
            My timesheet
          </Link>
        </div>
      )}
    </div>
  )
}
