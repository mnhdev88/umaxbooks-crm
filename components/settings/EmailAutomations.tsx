'use client'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CalendarClock, Plus, X, Edit2, Trash2, Save, AlertCircle } from 'lucide-react'
import { PIPELINE_STAGES } from '@/types'
import {
  CLOSED_STATUSES, PROVIDER_TYPE_LABELS, WEEKDAY_LABELS, describeSchedule, SEND_WINDOW_MINUTES,
  type EmailAutomation, type TriggerType,
} from '@/lib/email-automations'

// Settings → Email → Email Automations. Each rule sends one template to a lead
// audience on a schedule, at a time of day in the lead's own time zone. Runs via
// /api/cron/email-automations, behind the Automated Emails master switch above.

const OPEN_STATUSES = PIPELINE_STAGES.filter(s => !CLOSED_STATUSES.includes(s))

const INPUT = 'w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder:text-slate-500 focus:outline-none focus:border-orange-500/50'
const LABEL = 'text-xs text-slate-400 mb-1.5 block'

type Stats = { id: string; audience: number; sent: number; last_sent_at: string | null }
type Template = { id: string; name: string }
type Provider = { id: string; name: string; provider: string; from_email: string; is_active: boolean }

type Form = {
  id?: string
  name: string
  template_id: string
  provider_id: string   // '' = default (Resend)
  trigger_type: TriggerType
  anchor: 'created' | 'status_changed'
  anchor_status: string
  delay_days: string
  repeat: boolean
  repeat_every_days: string
  weekdays: number[]
  month_day: string
  send_date: string
  send_time: string
  statuses: string[]
  max_sends_per_lead: string
  stop_on_reply: boolean
  notify_agent: boolean
}

const EMPTY: Form = {
  name: '', template_id: '', provider_id: '', trigger_type: 'relative',
  anchor: 'created', anchor_status: 'Contacted', delay_days: '3', repeat: false, repeat_every_days: '7',
  weekdays: [1], month_day: '1', send_date: '', send_time: '10:00',
  statuses: [], max_sends_per_lead: '', stop_on_reply: true, notify_agent: false,
}

const TRIGGERS: { id: TriggerType; label: string }[] = [
  { id: 'relative', label: 'After a lead event' },
  { id: 'weekly',   label: 'Every week' },
  { id: 'monthly',  label: 'Every month' },
  { id: 'one_time', label: 'One time' },
]

function toForm(a: EmailAutomation): Form {
  return {
    id: a.id,
    name: a.name,
    template_id: a.template_id,
    provider_id: a.provider_id ?? '',
    trigger_type: a.trigger_type,
    anchor: a.anchor ?? 'created',
    anchor_status: a.anchor_status ?? 'Contacted',
    delay_days: String(a.delay_days ?? 3),
    repeat: !!a.repeat_every_days,
    repeat_every_days: String(a.repeat_every_days ?? 7),
    weekdays: a.weekdays ?? [1],
    month_day: String(a.month_day ?? 1),
    send_date: a.send_date ?? '',
    send_time: (a.send_time || '10:00').slice(0, 5),
    statuses: a.statuses ?? [],
    max_sends_per_lead: a.max_sends_per_lead ? String(a.max_sends_per_lead) : '',
    stop_on_reply: a.stop_on_reply,
    notify_agent: a.notify_agent,
  }
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${on
        ? 'bg-orange-500/20 border-orange-500/50 text-orange-200'
        : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'}`}
    >
      {children}
    </button>
  )
}

function Toggle({ on, disabled, onClick, label }: { on: boolean; disabled?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`relative w-10 h-5 shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? 'bg-orange-500' : 'bg-white/10'}`}
    >
      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  )
}

export function EmailAutomations() {
  const [automations, setAutomations] = useState<EmailAutomation[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [providers, setProviders] = useState<Provider[]>([])
  const [stats, setStats] = useState<Record<string, Stats>>({})
  const [hasResend, setHasResend] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [form, setForm] = useState<Form | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  async function load() {
    const res = await fetch('/api/settings/email-automations')
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(d.error || 'Could not load automations.'); setLoaded(true); return }
    setAutomations(d.automations || [])
    setTemplates(d.templates || [])
    setProviders(d.providers || [])
    setStats(Object.fromEntries((d.stats || []).map((s: Stats) => [s.id, s])))
    setHasResend(!!d.hasResend)
    setLoaded(true)
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount, setState runs after the await
  useEffect(() => { load() }, [])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => (f ? { ...f, [k]: v } : f))
  const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])

  async function save() {
    if (!form) return
    setSaving(true)
    const body = {
      ...form,
      repeat_every_days: form.trigger_type === 'relative' && form.repeat ? form.repeat_every_days : null,
    }
    const res = await fetch('/api/settings/email-automations', {
      method: form.id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const d = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) { toast.error(d.error || 'Could not save.'); return }
    toast.success(form.id ? 'Automation updated.' : 'Automation created — switch it on when ready.')
    setForm(null)
    load()
  }

  async function setEnabled(a: EmailAutomation, enabled: boolean) {
    setAutomations(list => list.map(x => (x.id === a.id ? { ...x, enabled } : x)))
    const res = await fetch('/api/settings/email-automations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: a.id, enabled }),
    })
    if (!res.ok) {
      setAutomations(list => list.map(x => (x.id === a.id ? { ...x, enabled: !enabled } : x)))
      toast.error('Could not change it.')
    }
  }

  async function remove(id: string) {
    setConfirmDelete(null)
    const res = await fetch(`/api/settings/email-automations?id=${id}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Could not delete.'); return }
    toast.success('Automation deleted.')
    load()
  }

  const templateName = (id: string) => templates.find(t => t.id === id)?.name ?? 'Missing template'
  const providerLabel = (p: Provider) => `${p.name} · ${PROVIDER_TYPE_LABELS[p.provider] ?? p.provider} · ${p.from_email}`
  /** List line for a rule's sender, plus whether it can't send right now. */
  function senderOf(a: EmailAutomation): { text: string; broken: boolean } {
    if (!a.provider_id) return { text: 'Default (Resend)', broken: !hasResend }
    const p = providers.find(x => x.id === a.provider_id)
    if (!p) return { text: 'Missing provider', broken: true }
    return { text: `${p.name} (${PROVIDER_TYPE_LABELS[p.provider] ?? p.provider})`, broken: !p.is_active }
  }
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="bg-surface-2 border border-white/10 rounded-xl p-6">
      <div className="flex items-start justify-between gap-4 mb-1 flex-wrap">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-orange-400" />
          <h2 className="text-slate-100 font-semibold text-lg">Email Automations</h2>
        </div>
        {!form && (
          <button
            onClick={() => setForm({ ...EMPTY, template_id: templates[0]?.id ?? '' })}
            disabled={!templates.length}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" /> New automation
          </button>
        )}
      </div>
      <p className="text-slate-400 text-sm mb-5">
        Send a template automatically on a schedule. Times are each lead&apos;s local time (leads without
        a ZIP use the business time zone); if a send is delayed it still goes out up to {SEND_WINDOW_MINUTES / 60} hours
        later, never at night. A lead gets at most one automated email a day. Closed, unsubscribed and
        email-less leads are always skipped. Each automation sends through the provider you pick (Resend by default).
      </p>

      {loaded && !hasResend && (
        <p className="flex items-center gap-2 text-xs text-amber-400 mb-4">
          <AlertCircle className="w-4 h-4 shrink-0" />
          No active Resend provider. Automations set to &ldquo;Default&rdquo; can&apos;t send until one is added under Email Providers, or until they pick another provider.
        </p>
      )}

      {/* ── Form ─────────────────────────────────────────────── */}
      {form && (
        <div className="border border-white/10 rounded-xl p-5 mb-5 bg-black/10 space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={LABEL}>Name</label>
              <input className={INPUT} value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Day 3 follow-up" />
            </div>
            <div>
              <label className={LABEL}>Email template</label>
              <select className={INPUT} value={form.template_id} onChange={e => set('template_id', e.target.value)}>
                {templates.map(t => <option key={t.id} value={t.id} className="bg-slate-900">{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Send through</label>
              <select className={INPUT} value={form.provider_id} onChange={e => set('provider_id', e.target.value)}>
                <option value="" className="bg-slate-900">Default (Resend)</option>
                {providers
                  .filter(p => p.is_active || p.id === form.provider_id)
                  .map(p => (
                    <option key={p.id} value={p.id} className="bg-slate-900">
                      {providerLabel(p)}{p.is_active ? '' : ' (turned off)'}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL}>When to send</label>
            <div className="flex flex-wrap gap-2 mb-3">
              {TRIGGERS.map(t => (
                <Chip key={t.id} on={form.trigger_type === t.id} onClick={() => set('trigger_type', t.id)}>{t.label}</Chip>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {form.trigger_type === 'relative' && (
                <>
                  <div>
                    <label className={LABEL}>Days after</label>
                    <input type="number" min={0} max={365} className={INPUT} value={form.delay_days} onChange={e => set('delay_days', e.target.value)} />
                  </div>
                  <div>
                    <label className={LABEL}>Counting from</label>
                    <select className={INPUT} value={form.anchor} onChange={e => set('anchor', e.target.value as Form['anchor'])}>
                      <option value="created" className="bg-slate-900">Lead is created</option>
                      <option value="status_changed" className="bg-slate-900">Lead moves to status…</option>
                    </select>
                  </div>
                  {form.anchor === 'status_changed' && (
                    <div>
                      <label className={LABEL}>Status</label>
                      <select className={INPUT} value={form.anchor_status} onChange={e => set('anchor_status', e.target.value)}>
                        {OPEN_STATUSES.map(s => <option key={s} value={s} className="bg-slate-900">{s}</option>)}
                      </select>
                    </div>
                  )}
                </>
              )}

              {form.trigger_type === 'weekly' && (
                <div className="sm:col-span-2">
                  <label className={LABEL}>Days</label>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAY_LABELS.map((d, i) => (
                      <Chip key={d} on={form.weekdays.includes(i + 1)} onClick={() => set('weekdays', toggleIn(form.weekdays, i + 1))}>{d}</Chip>
                    ))}
                  </div>
                </div>
              )}

              {form.trigger_type === 'monthly' && (
                <div>
                  <label className={LABEL}>Day of month</label>
                  <input type="number" min={1} max={31} className={INPUT} value={form.month_day} onChange={e => set('month_day', e.target.value)} />
                </div>
              )}

              {form.trigger_type === 'one_time' && (
                <div>
                  <label className={LABEL}>Date</label>
                  <input type="date" min={today} className={INPUT} value={form.send_date} onChange={e => set('send_date', e.target.value)} />
                </div>
              )}

              <div>
                <label className={LABEL}>Time (lead&apos;s local)</label>
                <input type="time" className={INPUT} value={form.send_time} onChange={e => set('send_time', e.target.value)} />
              </div>
            </div>

            {form.trigger_type === 'relative' && (
              <label className="flex items-center gap-2 mt-3 text-sm text-slate-300 flex-wrap">
                <input type="checkbox" checked={form.repeat} onChange={e => set('repeat', e.target.checked)} className="accent-orange-500" />
                Repeat every
                <input
                  type="number" min={1} max={365} disabled={!form.repeat}
                  className={`${INPUT} !w-20 !py-1`} value={form.repeat_every_days}
                  onChange={e => set('repeat_every_days', e.target.value)}
                />
                days
              </label>
            )}
          </div>

          {!(form.trigger_type === 'relative' && form.anchor === 'status_changed') && (
            <div>
              <label className={LABEL}>Only leads in these statuses (none selected = all open statuses)</label>
              <div className="flex flex-wrap gap-1.5">
                {OPEN_STATUSES.map(s => (
                  <Chip key={s} on={form.statuses.includes(s)} onClick={() => set('statuses', toggleIn(form.statuses, s))}>{s}</Chip>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3 items-end">
            <div>
              <label className={LABEL}>Max emails per lead (blank = no limit)</label>
              <input type="number" min={1} className={INPUT} value={form.max_sends_per_lead} onChange={e => set('max_sends_per_lead', e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300 pb-2">
              <input type="checkbox" checked={form.stop_on_reply} onChange={e => set('stop_on_reply', e.target.checked)} className="accent-orange-500" />
              Stop when the lead replies
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-300 pb-2">
              <input type="checkbox" checked={form.notify_agent} onChange={e => set('notify_agent', e.target.checked)} className="accent-orange-500" />
              Notify the assigned agent
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <Save className="w-4 h-4" /> {saving ? 'Saving…' : form.id ? 'Save changes' : 'Create'}
            </button>
            <button onClick={() => setForm(null)} className="text-slate-400 hover:text-white px-4 py-2 text-sm transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* ── List ─────────────────────────────────────────────── */}
      {!loaded ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : !automations.length ? (
        <p className="text-sm text-slate-500">
          {templates.length ? 'No automations yet.' : 'Create an email template below first.'}
        </p>
      ) : (
        <ul className="divide-y divide-white/5 border border-white/10 rounded-xl">
          {automations.map(a => {
            const s = stats[a.id]
            const finished = a.trigger_type === 'one_time' && !!a.send_date && a.send_date < today
            return (
              <li key={a.id} className="flex items-start gap-4 p-4">
                <Toggle on={a.enabled} onClick={() => setEnabled(a, !a.enabled)} label={`Turn ${a.name} ${a.enabled ? 'off' : 'on'}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-white font-medium text-sm">
                    {a.name}
                    {finished && <span className="ml-2 text-xs text-slate-500">(date passed)</span>}
                  </p>
                  <p className="text-slate-400 text-xs mt-0.5 truncate">
                    Template: {templateName(a.template_id)} · Via:{' '}
                    <span className={senderOf(a).broken ? 'text-amber-400' : ''}>
                      {senderOf(a).text}{senderOf(a).broken ? ' (can’t send until fixed)' : ''}
                    </span>
                  </p>
                  <p className="text-slate-300 text-xs mt-1">{describeSchedule(a)}</p>
                  <p className="text-slate-500 text-xs mt-1">
                    {a.trigger_type === 'relative' && a.anchor === 'status_changed'
                      ? `Leads in “${a.anchor_status}”`
                      : a.statuses?.length ? `Statuses: ${a.statuses.join(', ')}` : 'All open leads'}
                    {s && ` · ${s.audience.toLocaleString()} match now · ${s.sent.toLocaleString()} sent`}
                    {s?.last_sent_at && ` · last ${new Date(s.last_sent_at).toLocaleString()}`}
                    {a.max_sends_per_lead ? ` · max ${a.max_sends_per_lead}/lead` : ''}
                    {a.stop_on_reply ? ' · stops on reply' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {confirmDelete === a.id ? (
                    <>
                      <button onClick={() => remove(a.id)} className="text-xs text-red-400 hover:text-red-300 px-2 py-1">Delete</button>
                      <button onClick={() => setConfirmDelete(null)} className="p-1.5 text-slate-400 hover:text-white" aria-label="Cancel delete"><X className="w-3.5 h-3.5" /></button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => setForm(toForm(a))} className="p-1.5 text-slate-400 hover:text-white" aria-label={`Edit ${a.name}`}><Edit2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setConfirmDelete(a.id)} className="p-1.5 text-slate-400 hover:text-red-400" aria-label={`Delete ${a.name}`}><Trash2 className="w-3.5 h-3.5" /></button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
