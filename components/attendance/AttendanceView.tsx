'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Clock, Coffee, Download, Loader2, RefreshCw, UserX, Users } from 'lucide-react'
import { usePoll } from '@/lib/use-poll'
import { fmtDuration, weekday, WEEKDAYS } from '@/lib/attendance'
import {
  addDays, fmtTime, STATUS_LABEL,
  type AttendanceReport, type DayRow, type DayStatus, type LiveRow, type LiveState,
} from '@/lib/attendance-report'

type Scope = 'all' | 'team' | 'self'

const STATUS_CLS: Record<DayStatus, string> = {
  present:     'bg-emerald-500/15 text-emerald-300',
  short:       'bg-amber-500/15 text-amber-300',
  in_progress: 'bg-sky-500/15 text-sky-300',
  clocked_out: 'bg-slate-700/60 text-slate-300',
  not_in:      'bg-slate-700/60 text-slate-400',
  absent:      'bg-red-500/15 text-red-300',
  weekly_off:  'bg-slate-800 text-slate-500',
}

const LIVE: Record<LiveState, { label: string; dot: string; order: number }> = {
  working:     { label: 'Working',     dot: 'bg-emerald-400', order: 0 },
  on_break:    { label: 'On break',    dot: 'bg-amber-400',   order: 1 },
  not_in:      { label: 'Not in yet',  dot: 'bg-slate-500',   order: 2 },
  clocked_out: { label: 'Clocked out', dot: 'bg-slate-600',   order: 3 },
  weekly_off:  { label: 'Weekly off',  dot: 'bg-slate-700',   order: 4 },
}

function presets(today: string) {
  const dow = (weekday(today) + 6) % 7 // days since Monday
  return [
    { key: 'today',  label: 'Today',       from: today,                      to: today },
    { key: 'yday',   label: 'Yesterday',   from: addDays(today, -1),         to: addDays(today, -1) },
    { key: 'week',   label: 'This week',   from: addDays(today, -dow),       to: today },
    { key: 'last7',  label: 'Last 7 days', from: addDays(today, -6),         to: today },
    { key: 'month',  label: 'This month',  from: `${today.slice(0, 8)}01`,   to: today },
    { key: 'lmonth', label: 'Last month',  from: `${addDays(`${today.slice(0, 8)}01`, -1).slice(0, 8)}01`, to: addDays(`${today.slice(0, 8)}01`, -1) },
  ]
}

const fmtDate = (d: string) =>
  `${WEEKDAYS[weekday(d)]} ${new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`

export function AttendanceView() {
  const [report, setReport] = useState<AttendanceReport | null>(null)
  const [scope, setScope]   = useState<Scope>('self')
  const [range, setRangeRaw] = useState<{ from: string; to: string } | null>(null)
  const [person, setPerson] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState<string | null>(null)
  const [tick, setTick]     = useState(() => Date.now())
  const [loadedAt, setLoadedAt] = useState(() => Date.now())

  const setRange = (r: { from: string; to: string }) => { setLoading(true); setRangeRaw(r) }

  const query = useMemo(() => {
    const p = new URLSearchParams()
    if (range) { p.set('from', range.from); p.set('to', range.to) }
    return p.toString()
  }, [range])

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    try {
      const res = await fetch(`/api/attendance/report${query ? `?${query}` : ''}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Could not load attendance.')
      setReport(json.report)
      setScope(json.scope)
      setLoadedAt(Date.now())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load attendance.')
    } finally {
      setLoading(false)
    }
  }, [query])

  // Quiet here: the spinner for a range change is set by setRange.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount, setState runs after the await
  useEffect(() => { load(true) }, [load])
  usePoll(() => load(true), 60_000)
  usePoll(() => setTick(Date.now()), 15_000)

  if (!report) {
    return (
      <div className="p-6 flex items-center justify-center text-slate-500 text-sm gap-2 py-24">
        {error ? <><AlertTriangle size={16} className="text-red-400" /> {error}</> : <><Loader2 size={16} className="animate-spin" /> Loading attendance…</>}
      </div>
    )
  }

  const lead = scope !== 'self'
  const byId = new Map(report.people.map(p => [p.id, p]))
  // Seconds elapsed since the server built the report, to keep live durations moving.
  const drift = Math.max(0, (tick - loadedAt) / 1000)
  const serverNow = new Date(report.now).getTime() / 1000 + drift
  const cur = range ?? { from: report.from, to: report.to }
  const csvHref = `/api/attendance/report?${new URLSearchParams({ from: cur.from, to: cur.to, format: 'csv', ...(person ? { user: person } : {}) })}`

  const days = report.days.filter(d => !person || d.user_id === person)
  const totals = report.totals.filter(t => !person || t.user_id === person)

  return (
    <div className="p-4 md:p-6 space-y-6">
      {report.people.length === 0 ? (
        <p className="text-center text-slate-500 text-sm py-16">
          {lead ? 'Nobody you can see clocks in. Choose who clocks in under Settings > Team > Attendance.' : 'Attendance is not turned on for you.'}
        </p>
      ) : (
        <>
          {lead && <LiveBoard live={report.live} byId={byId} serverNow={serverNow} sinceReport={drift} tz={report.tz} onPick={setPerson} />}

          {/* Timesheet controls */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-wrap gap-1">
                {presets(report.today).map(p => {
                  const on = cur.from === p.from && cur.to === p.to
                  return (
                    <button key={p.key} type="button" onClick={() => setRange({ from: p.from, to: p.to })}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${on ? 'bg-orange-500/20 text-orange-300' : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'}`}>
                      {p.label}
                    </button>
                  )
                })}
              </div>
              <label className="text-[11px] text-slate-500 flex flex-col gap-0.5">
                From
                <input type="date" value={cur.from} max={report.today}
                  onChange={e => e.target.value && setRange({ from: e.target.value, to: cur.to })}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 [color-scheme:dark]" />
              </label>
              <label className="text-[11px] text-slate-500 flex flex-col gap-0.5">
                To
                <input type="date" value={cur.to} max={report.today}
                  onChange={e => e.target.value && setRange({ from: cur.from, to: e.target.value })}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 [color-scheme:dark]" />
              </label>
              {lead && (
                <label className="text-[11px] text-slate-500 flex flex-col gap-0.5">
                  Person
                  <select value={person} onChange={e => setPerson(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200">
                    <option value="">Everyone</option>
                    {report.people.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  </select>
                </label>
              )}
              <div className="flex gap-2 ml-auto">
                <button type="button" onClick={() => load()} disabled={loading}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-300 bg-slate-800/70 hover:bg-slate-800 disabled:opacity-60">
                  <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
                <a href={csvHref}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-orange-600 hover:bg-orange-500">
                  <Download size={13} /> CSV
                </a>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              {fmtDate(cur.from)} – {fmtDate(cur.to)}. Times in {report.tz}. An attendance day is the date the shift starts.
              {error && <span className="text-red-400"> {error}</span>}
            </p>
          </section>

          {lead && !person && totals.length > 1 && (
            <Totals totals={totals} byId={byId} onPick={setPerson} />
          )}
          {(person || !lead) && totals[0] && <PersonSummary t={totals[0]} />}

          <Timesheet days={days} byId={byId} tz={report.tz} showName={lead && !person} />
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

function LiveBoard({ live, byId, serverNow, sinceReport, tz, onPick }: {
  live: LiveRow[]
  /** Seconds since the server built the report. */
  sinceReport: number
  byId: Map<string, { full_name: string; role: string }>
  serverNow: number
  tz: string
  onPick: (id: string) => void
}) {
  const rows = [...live].sort((a, b) =>
    LIVE[a.state].order - LIVE[b.state].order || (byId.get(a.user_id)?.full_name ?? '').localeCompare(byId.get(b.user_id)?.full_name ?? ''))
  const count = (s: LiveState) => live.filter(l => l.state === s).length
  const late = live.filter(l => l.late_minutes > 0 || l.overdue).length
  const elapsed = (iso: string | null) => iso ? serverNow - new Date(iso).getTime() / 1000 : 0

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
        <Users size={16} className="text-orange-400" /> Right now
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="Working" value={count('working')} cls="text-emerald-300" />
        <Stat label="On break" value={count('on_break')} cls="text-amber-300" />
        <Stat label="Not in yet" value={count('not_in')} cls="text-slate-300" />
        <Stat label="Late today" value={late} cls="text-red-300" />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
        {rows.map(l => {
          const p = byId.get(l.user_id)
          const brOver = l.state === 'on_break' && l.break_allowed != null && elapsed(l.since) > l.break_allowed * 60
          const quiet = l.state === 'working' && l.last_ping_at && elapsed(l.last_ping_at) > 5 * 60
          const worked = l.worked_seconds + (l.state === 'working' ? sinceReport : 0)
          return (
            <button key={l.user_id} type="button" onClick={() => onPick(l.user_id)}
              className="w-full flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left hover:bg-slate-800/40 transition-colors">
              <span className="flex items-center gap-2 min-w-[11rem] flex-1">
                <span className={`w-2 h-2 rounded-full shrink-0 ${LIVE[l.state].dot} ${l.state === 'working' ? 'animate-pulse' : ''}`} />
                <span className="text-sm text-slate-100 font-medium truncate">{p?.full_name}</span>
                <span className="text-[11px] text-slate-500 capitalize">{p?.role.replace(/_/g, ' ')}</span>
              </span>
              <span className="text-xs text-slate-300 min-w-[12rem]">
                {l.state === 'on_break' ? (
                  <span className={brOver ? 'text-red-300' : 'text-amber-300'}>
                    <Coffee size={12} className="inline -mt-0.5 mr-1" />
                    {l.break_label} · {fmtDuration(elapsed(l.since))}{l.break_allowed ? ` of ${l.break_allowed}m` : ''}
                  </span>
                ) : l.state === 'working' ? (
                  <span>In since {fmtTime(l.since, tz)}</span>
                ) : l.state === 'not_in' ? (
                  <span className={l.overdue ? 'text-red-300' : 'text-slate-500'}>
                    {l.overdue ? `Overdue (start ${fmtTime(l.scheduled_start, tz)})` : `Starts ${fmtTime(l.scheduled_start, tz)}`}
                  </span>
                ) : (
                  <span className="text-slate-500">{LIVE[l.state].label}</span>
                )}
              </span>
              <span className="text-xs tabular-nums text-slate-300 w-28">
                <Clock size={12} className="inline -mt-0.5 mr-1 text-slate-500" />
                {fmtDuration(worked)} / {l.required_hours}h
              </span>
              <span className="text-[11px] w-36 text-right">
                {l.late_minutes > 0 && <span className="text-amber-400">Late {fmtDuration(l.late_minutes * 60)}</span>}
                {quiet && <span className="text-slate-400 ml-2">No activity {fmtDuration(elapsed(l.last_ping_at))}</span>}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-[11px] text-slate-500">Refreshes every minute. Click a person to see their timesheet.</p>
    </section>
  )
}

function Stat({ label, value, cls }: { label: string; value: number; cls: string }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={`text-xl font-semibold tabular-nums ${cls}`}>{value}</p>
    </div>
  )
}

function Totals({ totals, byId, onPick }: {
  totals: AttendanceReport['totals']
  byId: Map<string, { full_name: string }>
  onPick: (id: string) => void
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-slate-200">Summary</h2>
      <div className="overflow-x-auto bg-slate-900 border border-slate-800 rounded-xl">
        <table className="w-full text-xs">
          <thead className="text-slate-500 text-left">
            <tr className="border-b border-slate-800">
              <th className="px-3 py-2 font-medium">Person</th>
              <th className="px-3 py-2 font-medium text-right">Present</th>
              <th className="px-3 py-2 font-medium text-right">Absent</th>
              <th className="px-3 py-2 font-medium text-right">Late</th>
              <th className="px-3 py-2 font-medium text-right">Short</th>
              <th className="px-3 py-2 font-medium text-right">Worked</th>
              <th className="px-3 py-2 font-medium text-right">Avg / day</th>
              <th className="px-3 py-2 font-medium text-right">Breaks</th>
              <th className="px-3 py-2 font-medium text-right">Over-limit</th>
              <th className="px-3 py-2 font-medium text-right">Idle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200 tabular-nums">
            {totals.map(t => (
              <tr key={t.user_id} onClick={() => onPick(t.user_id)} className="cursor-pointer hover:bg-slate-800/40">
                <td className="px-3 py-2 font-medium">{byId.get(t.user_id)?.full_name}</td>
                <td className="px-3 py-2 text-right">{t.days_present}</td>
                <td className={`px-3 py-2 text-right ${t.days_absent ? 'text-red-300' : 'text-slate-500'}`}>{t.days_absent}</td>
                <td className={`px-3 py-2 text-right ${t.days_late ? 'text-amber-300' : 'text-slate-500'}`}>{t.days_late}</td>
                <td className={`px-3 py-2 text-right ${t.days_short ? 'text-amber-300' : 'text-slate-500'}`}>{t.days_short}</td>
                <td className="px-3 py-2 text-right">{fmtDuration(t.worked_seconds)}</td>
                <td className="px-3 py-2 text-right">{t.days_present ? fmtDuration(t.worked_seconds / t.days_present) : '–'}</td>
                <td className="px-3 py-2 text-right">{fmtDuration(t.break_seconds)}</td>
                <td className={`px-3 py-2 text-right ${t.over_breaks ? 'text-amber-300' : 'text-slate-500'}`}>{t.over_breaks}</td>
                <td className="px-3 py-2 text-right">{fmtDuration(t.idle_seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function PersonSummary({ t }: { t: AttendanceReport['totals'][number] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
      <Stat label="Days present" value={t.days_present} cls="text-emerald-300" />
      <Stat label="Absent" value={t.days_absent} cls={t.days_absent ? 'text-red-300' : 'text-slate-400'} />
      <Stat label="Late" value={t.days_late} cls={t.days_late ? 'text-amber-300' : 'text-slate-400'} />
      <Stat label="Short hours" value={t.days_short} cls={t.days_short ? 'text-amber-300' : 'text-slate-400'} />
      <div className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
        <p className="text-[11px] text-slate-500">Worked</p>
        <p className="text-xl font-semibold tabular-nums text-slate-100">{fmtDuration(t.worked_seconds)}</p>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
        <p className="text-[11px] text-slate-500">Breaks</p>
        <p className="text-xl font-semibold tabular-nums text-slate-100">{fmtDuration(t.break_seconds)}</p>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
        <p className="text-[11px] text-slate-500">Idle</p>
        <p className="text-xl font-semibold tabular-nums text-slate-100">{fmtDuration(t.idle_seconds)}</p>
      </div>
    </div>
  )
}

function Timesheet({ days, byId, tz, showName }: {
  days: DayRow[]
  byId: Map<string, { full_name: string }>
  tz: string
  showName: boolean
}) {
  const rows = showName
    ? [...days].sort((a, b) => b.work_date.localeCompare(a.work_date) || (byId.get(a.user_id)?.full_name ?? '').localeCompare(byId.get(b.user_id)?.full_name ?? ''))
    : days
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-slate-200">Timesheet</h2>
      {rows.length === 0 ? (
        <p className="text-center text-slate-500 text-sm py-10 flex items-center justify-center gap-2"><UserX size={15} /> No days in this range.</p>
      ) : (
        <div className="overflow-x-auto bg-slate-900 border border-slate-800 rounded-xl">
          <table className="w-full text-xs">
            <thead className="text-slate-500 text-left">
              <tr className="border-b border-slate-800">
                <th className="px-3 py-2 font-medium">Date</th>
                {showName && <th className="px-3 py-2 font-medium">Person</th>}
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">In</th>
                <th className="px-3 py-2 font-medium">Out</th>
                <th className="px-3 py-2 font-medium text-right">Worked</th>
                <th className="px-3 py-2 font-medium text-right">Breaks</th>
                <th className="px-3 py-2 font-medium text-right">Idle</th>
                <th className="px-3 py-2 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200 tabular-nums">
              {rows.map(d => {
                const notes = [
                  d.late_minutes > 0 && `Late ${fmtDuration(d.late_minutes * 60)}`,
                  d.over_breaks > 0 && `${d.over_breaks} break${d.over_breaks === 1 ? '' : 's'} over limit`,
                  d.sessions > 1 && `${d.sessions} sessions`,
                  d.auto_closed && 'Auto clocked out',
                  d.outside_window && 'Outside window',
                  d.weekly_off && d.sessions > 0 && 'Worked on weekly off',
                ].filter(Boolean) as string[]
                return (
                  <tr key={`${d.user_id}|${d.work_date}`} className={d.status === 'weekly_off' ? 'text-slate-500' : ''}>
                    <td className="px-3 py-2 whitespace-nowrap">{fmtDate(d.work_date)}</td>
                    {showName && <td className="px-3 py-2 whitespace-nowrap font-medium">{byId.get(d.user_id)?.full_name}</td>}
                    <td className="px-3 py-2">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${STATUS_CLS[d.status]}`}>
                        {STATUS_LABEL[d.status]}
                      </span>
                    </td>
                    <td className="px-3 py-2">{fmtTime(d.first_in, tz) || '–'}</td>
                    <td className="px-3 py-2">{d.status === 'in_progress' ? 'now' : fmtTime(d.last_out, tz) || '–'}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {d.sessions ? <>{fmtDuration(d.worked_seconds)} <span className="text-slate-500">/ {d.required_hours}h</span></> : '–'}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {d.breaks ? <>{fmtDuration(d.break_seconds)} <span className="text-slate-500">({d.breaks})</span></> : '–'}
                    </td>
                    <td className="px-3 py-2 text-right">{d.idle_seconds ? fmtDuration(d.idle_seconds) : '–'}</td>
                    <td className="px-3 py-2 text-[11px] text-amber-300/90">{notes.join(' · ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
