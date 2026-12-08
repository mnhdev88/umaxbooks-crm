'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle, Clock, Plus, RotateCcw, UserCog, X } from 'lucide-react'
import {
  ATTENDANCE_DEFAULTS, ATTENDANCE_ROLE_OPTIONS, WEEKDAYS, personRules,
  type AttendanceSettings as Rules, type BreakType, type UserOverride,
} from '@/lib/attendance'

/**
 * Settings → Team: company-wide attendance rules plus per-person overrides.
 * Admins only (the Team tab and both API routes check). The two cards share
 * the rules so the per-person table can show what each person actually gets.
 */

interface Staff { id: string; full_name: string | null; role: string }

type Result = { ok: boolean; msg: string } | null

const CARD  = 'bg-surface-2 border border-white/10 rounded-xl p-6'
const INPUT = 'w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-orange-500/50 placeholder-slate-500 disabled:opacity-50'
const LABEL = 'text-xs text-slate-400 mb-1.5 block'

const TIMEZONES = [
  { tz: 'Asia/Kolkata',        label: 'India (IST)' },
  { tz: 'America/New_York',    label: 'US Eastern' },
  { tz: 'America/Chicago',     label: 'US Central' },
  { tz: 'America/Denver',      label: 'US Mountain' },
  { tz: 'America/Los_Angeles', label: 'US Pacific' },
  { tz: 'Europe/London',       label: 'UK' },
  { tz: 'UTC',                 label: 'UTC' },
]

const roleLabel = (r: string) => ATTENDANCE_ROLE_OPTIONS.find(o => o.role === r)?.label ?? r

/** "17:00" → "5:00 PM" */
function prettyTime(hm: string): string {
  const [h, m] = hm.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ap}`
}

function ResultBadge({ result }: { result: Result }) {
  if (!result) return null
  return (
    <span className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border ${result.ok ? 'text-green-400 bg-green-400/10 border-green-400/20' : 'text-red-400 bg-red-400/10 border-red-400/20'}`}>
      {result.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
      {result.msg}
    </span>
  )
}

function DayChips({ value, onChange, dim = false, disabled = false }: {
  value: number[]; onChange: (v: number[]) => void; dim?: boolean; disabled?: boolean
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {WEEKDAYS.map((d, i) => {
        const on = value.includes(i)
        return (
          <button
            key={d}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter(x => x !== i) : [...value, i].sort())}
            className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors disabled:opacity-50 ${
              on
                ? dim ? 'bg-orange-500/10 border-orange-500/20 text-orange-300/70' : 'bg-orange-500/20 border-orange-500/50 text-orange-300'
                : 'border-white/10 text-slate-500 hover:text-slate-300'
            }`}
          >
            {d}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------

export function AttendanceSettings({ staff }: { staff: Staff[] }) {
  const [rules, setRules]   = useState<Rules>(ATTENDANCE_DEFAULTS)
  const [saved, setSaved]   = useState<Rules>(ATTENDANCE_DEFAULTS)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    fetch('/api/settings/attendance')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.settings) { setRules(d.settings); setSaved(d.settings) } })
      .catch(() => {})
      .finally(() => setLoaded(true))
  }, [])

  return (
    <>
      <RulesCard rules={rules} setRules={setRules} saved={saved} setSaved={setSaved} loaded={loaded} />
      <PeopleCard staff={staff} rules={saved} />
    </>
  )
}

// ---------------------------------------------------------------------------
// Company-wide rules
// ---------------------------------------------------------------------------

function RulesCard({ rules, setRules, saved, setSaved, loaded }: {
  rules: Rules; setRules: (r: Rules) => void; saved: Rules; setSaved: (r: Rules) => void; loaded: boolean
}) {
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const dirty = JSON.stringify(rules) !== JSON.stringify(saved)
  const off = !loaded || saving

  const set = <K extends keyof Rules>(k: K, v: Rules[K]) => { setRules({ ...rules, [k]: v }); setResult(null) }
  const setBreak = (i: number, k: keyof BreakType, v: string) =>
    set('break_types', rules.break_types.map((b, j) => (j === i ? { ...b, [k]: k === 'label' ? v : (v === '' ? 0 : Number(v)) } : b)))

  async function post(body: object, okMsg: string) {
    setSaving(true)
    setResult(null)
    try {
      const res = await fetch('/api/settings/attendance', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Failed to save.')
      setRules(d.settings)
      setSaved(d.settings)
      setResult({ ok: true, msg: okMsg })
    } catch (e) {
      setResult({ ok: false, msg: e instanceof Error ? e.message : 'Failed to save.' })
    }
    setSaving(false)
  }

  const tzKnown = TIMEZONES.some(t => t.tz === rules.tz)
  const crosses = rules.window_end < rules.window_start

  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 mb-1">
        <Clock className="w-4 h-4 text-orange-400" />
        <h2 className="text-slate-100 font-semibold text-lg">Attendance Rules</h2>
      </div>
      <p className="text-slate-400 text-sm mb-5">
        Company-wide shift, hours and break rules. Individual people can be given their own
        start time, hours or days off in Attendance per Person below.
      </p>

      <div className="space-y-6">
        {/* Shift */}
        <section>
          <p className="text-sm text-slate-200 font-medium mb-3">Shift</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className={LABEL}>Timezone</label>
              <select value={rules.tz} onChange={e => set('tz', e.target.value)} disabled={off} className={INPUT}>
                {!tzKnown && <option value={rules.tz}>{rules.tz}</option>}
                {TIMEZONES.map(t => <option key={t.tz} value={t.tz} className="bg-slate-900">{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Window opens</label>
              <input type="time" value={rules.window_start} onChange={e => set('window_start', e.target.value)} disabled={off} className={INPUT} />
            </div>
            <div>
              <label className={LABEL}>Window closes</label>
              <input type="time" value={rules.window_end} onChange={e => set('window_end', e.target.value)} disabled={off} className={INPUT} />
            </div>
            <div>
              <label className={LABEL}>Required hours a day</label>
              <input type="number" min={1} max={16} step={0.25} value={rules.required_hours}
                onChange={e => set('required_hours', e.target.value === '' ? 0 : Number(e.target.value))} disabled={off} className={INPUT} />
            </div>
            <div>
              <label className={LABEL}>Default start time</label>
              <input type="time" value={rules.default_start} onChange={e => set('default_start', e.target.value)} disabled={off} className={INPUT} />
            </div>
            <div>
              <label className={LABEL}>Late after (grace, min)</label>
              <input type="number" min={0} max={120} step={1} value={rules.grace_minutes}
                onChange={e => set('grace_minutes', e.target.value === '' ? 0 : Number(e.target.value))} disabled={off} className={INPUT} />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            People work {rules.required_hours}h (breaks not counted) inside {prettyTime(rules.window_start)}–{prettyTime(rules.window_end)}
            {crosses ? ', counted as the day the shift starts' : ''}. Clocking in more than {rules.grace_minutes} min after
            their start time is marked late.
          </p>
        </section>

        {/* Days off & idle */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <p className="text-sm text-slate-200 font-medium mb-2">Weekly off</p>
            <DayChips value={rules.weekly_off} onChange={v => set('weekly_off', v)} disabled={off} />
            <p className="text-xs text-slate-500 mt-2">By the day the shift starts. Not counted as absent.</p>
          </div>
          <div>
            <p className="text-sm text-slate-200 font-medium mb-2">Idle after (min)</p>
            <input type="number" min={5} max={240} step={1} value={rules.idle_minutes}
              onChange={e => set('idle_minutes', e.target.value === '' ? 0 : Number(e.target.value))} disabled={off} className={`${INPUT} max-w-[140px]`} />
            <p className="text-xs text-slate-500 mt-2">CRM closed or computer off this long while clocked in (outside a break).</p>
          </div>
        </section>

        {/* Roles */}
        <section>
          <p className="text-sm text-slate-200 font-medium mb-2">Who clocks in</p>
          <div className="flex flex-wrap gap-2">
            {ATTENDANCE_ROLE_OPTIONS.map(o => {
              const on = rules.roles.includes(o.role)
              return (
                <label key={o.role} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm cursor-pointer transition-colors ${on ? 'border-orange-500/50 bg-orange-500/10 text-slate-100' : 'border-white/10 text-slate-400'}`}>
                  <input type="checkbox" checked={on} disabled={off} className="accent-orange-500"
                    onChange={() => set('roles', on ? rules.roles.filter(r => r !== o.role) : [...rules.roles, o.role])} />
                  {o.label}
                </label>
              )
            })}
          </div>
          <p className="text-xs text-slate-500 mt-2">A person can be switched on or off individually below, whatever their role.</p>
        </section>

        {/* Breaks */}
        <section>
          <p className="text-sm text-slate-200 font-medium mb-2">Break types</p>
          <div className="space-y-2">
            <div className="hidden sm:grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_32px] gap-2 text-xs text-slate-500 px-1">
              <span>Name</span><span>Allowed per day</span><span>Minutes each</span><span />
            </div>
            {rules.break_types.map((b, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_32px] gap-2 items-center">
                <input value={b.label} onChange={e => setBreak(i, 'label', e.target.value)} maxLength={40} placeholder="e.g. Lunch" disabled={off} className={INPUT} aria-label={`Break ${i + 1} name`} />
                <input type="number" min={0} max={20} step={1} value={b.max_count} onChange={e => setBreak(i, 'max_count', e.target.value)} disabled={off} className={INPUT} aria-label={`Break ${i + 1} allowed per day`} />
                <input type="number" min={1} max={240} step={1} value={b.minutes} onChange={e => setBreak(i, 'minutes', e.target.value)} disabled={off} className={INPUT} aria-label={`Break ${i + 1} minutes`} />
                <button type="button" onClick={() => set('break_types', rules.break_types.filter((_, j) => j !== i))} disabled={off}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-white/5 disabled:opacity-40 transition-colors" aria-label={`Remove break ${i + 1}`}>
                  <X size={14} />
                </button>
              </div>
            ))}
            {rules.break_types.length < 10 && (
              <button type="button" disabled={off}
                onClick={() => set('break_types', [...rules.break_types, { key: '', label: '', max_count: 1, minutes: 15 }])}
                className="flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 disabled:opacity-40 transition-colors">
                <Plus size={13} /> Add break type
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-2">Going over a limit only warns and is recorded; it never blocks. Calls are paused during any break.</p>
        </section>
      </div>

      <div className="flex items-center gap-3 flex-wrap mt-6">
        <button onClick={() => post({ settings: rules }, 'Saved. Applies from the next clock-in or break.')} disabled={off || !dirty}
          className="bg-orange-500 hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors">
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" disabled={off}
          onClick={() => { if (window.confirm('Reset all attendance rules to the defaults (5 PM–8 AM IST, 9 hours, standard breaks)?')) post({ reset: true }, 'Back to the defaults.') }}
          className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-orange-400 disabled:opacity-40 transition-colors">
          <RotateCcw size={13} /> Reset to defaults
        </button>
        {dirty && !result && <span className="text-xs text-amber-400">Unsaved changes</span>}
        <ResultBadge result={result} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Per person
// ---------------------------------------------------------------------------

type Draft = Record<string, UserOverride>

const blank = (user_id: string): UserOverride => ({ user_id, enabled: null, start_time: null, required_hours: null, weekly_off: null })

function PeopleCard({ staff, rules }: { staff: Staff[]; rules: Rules }) {
  const [draft, setDraft]   = useState<Draft>({})
  const [saved, setSaved]   = useState<Draft>({})
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const [showAll, setShowAll] = useState(false)

  const people = useMemo(
    () => staff.filter(s => s.role !== 'client').sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? '')),
    [staff],
  )

  function toDraft(list: UserOverride[]): Draft {
    const d: Draft = {}
    for (const p of people) d[p.id] = blank(p.id)
    for (const o of list) if (d[o.user_id]) d[o.user_id] = { ...o }
    return d
  }

  useEffect(() => {
    fetch('/api/settings/attendance/people')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const x = toDraft(d?.overrides ?? [])
        setDraft(x)
        setSaved(x)
      })
      .catch(() => {})
      .finally(() => setLoaded(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people])

  const changed = people.filter(p => draft[p.id] && JSON.stringify(draft[p.id]) !== JSON.stringify(saved[p.id]))
  const off = !loaded || saving

  const edit = (id: string, patch: Partial<UserOverride>) => {
    setDraft(d => ({ ...d, [id]: { ...(d[id] ?? blank(id)), ...patch } }))
    setResult(null)
  }

  async function save() {
    setSaving(true)
    setResult(null)
    try {
      const res = await fetch('/api/settings/attendance/people', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overrides: changed.map(p => draft[p.id]) }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Failed to save.')
      const x = toDraft(d.overrides ?? [])
      setDraft(x)
      setSaved(x)
      setResult({ ok: true, msg: `Saved ${changed.length} ${changed.length === 1 ? 'person' : 'people'}.` })
    } catch (e) {
      setResult({ ok: false, msg: e instanceof Error ? e.message : 'Failed to save.' })
    }
    setSaving(false)
  }

  const visible = showAll ? people : people.filter(p => {
    const o = draft[p.id]
    return personRules(rules, p.role, o).enabled || o?.enabled === false
  })

  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 mb-1">
        <UserCog className="w-4 h-4 text-orange-400" />
        <h2 className="text-slate-100 font-semibold text-lg">Attendance per Person</h2>
      </div>
      <p className="text-slate-400 text-sm mb-4">
        Leave a field blank to use the company rule (shown greyed). Set Attendance to On or Off
        to include or exclude someone regardless of their role.
      </p>

      <label className="flex items-center gap-2 text-xs text-slate-400 mb-3 cursor-pointer w-fit">
        <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} className="accent-orange-500" />
        Show everyone (including people who don&apos;t clock in)
      </label>

      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="font-medium px-2 pb-2">Person</th>
              <th className="font-medium px-2 pb-2">Attendance</th>
              <th className="font-medium px-2 pb-2">Start time</th>
              <th className="font-medium px-2 pb-2">Hours</th>
              <th className="font-medium px-2 pb-2">Weekly off</th>
              <th className="px-2 pb-2" />
            </tr>
          </thead>
          <tbody>
            {visible.map(p => {
              const o = draft[p.id] ?? blank(p.id)
              const eff = personRules(rules, p.role, o)
              const custom = o.enabled !== null || o.start_time || o.required_hours !== null || o.weekly_off !== null
              const isChanged = changed.includes(p)
              return (
                <tr key={p.id} className={`border-t border-white/5 align-top ${isChanged ? 'bg-orange-500/5' : ''} ${!eff.enabled ? 'opacity-60' : ''}`}>
                  <td className="px-2 py-2.5">
                    <p className="text-slate-200 font-medium">{p.full_name || 'Unnamed'}</p>
                    <p className="text-xs text-slate-500">{roleLabel(p.role)}</p>
                  </td>
                  <td className="px-2 py-2.5 w-[150px]">
                    <select
                      value={o.enabled === null ? 'role' : o.enabled ? 'on' : 'off'}
                      onChange={e => edit(p.id, { enabled: e.target.value === 'role' ? null : e.target.value === 'on' })}
                      disabled={off}
                      className={INPUT}
                    >
                      <option value="role" className="bg-slate-900">By role ({rules.roles.includes(p.role) ? 'on' : 'off'})</option>
                      <option value="on" className="bg-slate-900">On</option>
                      <option value="off" className="bg-slate-900">Off</option>
                    </select>
                  </td>
                  <td className="px-2 py-2.5 w-[140px]">
                    <div className="relative">
                      <input type="time" value={o.start_time ?? ''} onChange={e => edit(p.id, { start_time: e.target.value || null })}
                        disabled={off || !eff.enabled} className={`${INPUT} ${o.start_time ? '' : 'text-slate-500'}`} aria-label={`${p.full_name} start time`} />
                    </div>
                    {!o.start_time && <p className="text-[11px] text-slate-500 mt-1">Default {prettyTime(rules.default_start)}</p>}
                  </td>
                  <td className="px-2 py-2.5 w-[100px]">
                    <input type="number" min={1} max={16} step={0.25} value={o.required_hours ?? ''} placeholder={String(rules.required_hours)}
                      onChange={e => edit(p.id, { required_hours: e.target.value === '' ? null : Number(e.target.value) })}
                      disabled={off || !eff.enabled} className={INPUT} aria-label={`${p.full_name} required hours`} />
                  </td>
                  <td className="px-2 py-2.5">
                    <DayChips value={eff.weekly_off} dim={o.weekly_off === null} disabled={off || !eff.enabled}
                      onChange={v => edit(p.id, { weekly_off: v })} />
                    {o.weekly_off === null
                      ? <p className="text-[11px] text-slate-500 mt-1">Company default</p>
                      : <button type="button" onClick={() => edit(p.id, { weekly_off: null })} disabled={off}
                          className="text-[11px] text-slate-500 hover:text-orange-400 mt-1 transition-colors">Use company default</button>}
                  </td>
                  <td className="px-2 py-2.5 w-[40px]">
                    {custom && (
                      <button type="button" onClick={() => edit(p.id, blank(p.id))} disabled={off} title="Reset to company rules"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-orange-400 hover:bg-white/5 disabled:opacity-40 transition-colors" aria-label={`Reset ${p.full_name} to company rules`}>
                        <RotateCcw size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
            {!visible.length && (
              <tr><td colSpan={6} className="px-2 py-6 text-center text-slate-500 text-sm">
                {loaded ? 'Nobody clocks in yet. Tick roles above, or tick “Show everyone”.' : 'Loading…'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3 flex-wrap mt-4">
        <button onClick={save} disabled={off || !changed.length}
          className="bg-orange-500 hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors">
          {saving ? 'Saving…' : changed.length ? `Save ${changed.length} change${changed.length === 1 ? '' : 's'}` : 'Save'}
        </button>
        <ResultBadge result={result} />
      </div>
    </div>
  )
}
