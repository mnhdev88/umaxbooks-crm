import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { automatedEmailEnabled } from '@/lib/automated-email'
import { readBusinessHours } from '@/lib/business-hours'
import { renderTemplateForLead } from '@/lib/email'
import { sendLeadEmail } from '@/lib/email-send'
import {
  AUTOMATION_PROVIDER_TYPES, CLOSED_STATUSES, inSendWindow, localNow, relativeDueDate,
  type EmailAutomation, type LocalNow,
} from '@/lib/email-automations'

// Runs the admin-defined email automations (Settings → Email → Email Automations,
// migration 119). Trigger every 5 minutes from the server crontab:
//   */5 * * * * curl -s -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/email-automations
//
// Each rule sends at its send_time in the LEAD'S local time zone. A lead is only
// emailed inside SEND_WINDOW_MINUTES after that time, so runs that are late or
// backlogged catch up the same day but never send late at night. Leads in time zones
// outside the window are not even queried, which keeps most runs to a handful of reads.
//
// Guarantees:
//   * at most one email per (rule, lead, lead-local day): the ledger row is claimed
//     before sending, so overlapping runs can't double-send;
//   * at most one automated email per lead per local day across ALL rules, so a
//     weekly blast and a follow-up don't land together;
//   * closed, unsubscribed and email-less leads are never emailed;
//   * everything stops when the global automated-email switch is off.

/** Every value zip_to_timezone() (072/114) can produce. Leads with NULL use the business zone. */
const LEAD_TZS = [
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix',
  'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu',
  'America/Puerto_Rico', 'Pacific/Guam',
]
const MAX_SENDS_PER_RUN = 150
const TIME_BUDGET_MS = 240_000
const PAGE_SIZE = 1000
const CHUNK = 200

type Lead = {
  id: string
  name: string | null
  company_name: string | null
  email: string
  city: string | null
  business_type: string | null
  gmb_category: string | null
  assigned_agent_id: string | null
  timezone: string | null
  status: string
  created_at: string
  status_changed_at: string | null
}

type LedgerRow = { automation_id: string; lead_id: string; occurrence: string; status: string; created_at: string }

const LEAD_COLUMNS =
  'id, name, company_name, email, city, business_type, gmb_category, assigned_agent_id, timezone, status, created_at, status_changed_at'

export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!(await automatedEmailEnabled())) {
    return NextResponse.json({ ok: true, paused: true, sent: 0, message: 'Automated email is turned off' })
  }

  const service = createServiceClient()
  const publicOrigin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '')
  if (!publicOrigin) {
    return NextResponse.json({ ok: false, error: 'NEXT_PUBLIC_APP_URL is not set' }, { status: 500 })
  }

  const { data: rules, error: rulesError } = await service
    .from('email_automations')
    .select('*')
    .eq('enabled', true)
    .order('created_at')
  if (rulesError) return NextResponse.json({ ok: false, error: rulesError.message }, { status: 500 })
  if (!rules?.length) return NextResponse.json({ ok: true, sent: 0, message: 'No enabled automations' })

  const now = new Date()
  const businessTz = (await readBusinessHours(service)).tz
  const localByTz = new Map<string, LocalNow>()
  for (const tz of new Set([...LEAD_TZS, businessTz])) localByTz.set(tz, localNow(now, tz))

  // Skip the remaining reads when no rule is in its window anywhere right now.
  const openRules = (rules as EmailAutomation[]).filter(r =>
    [...localByTz.values()].some(local => inSendWindow(r, local)))
  if (!openRules.length) return NextResponse.json({ ok: true, sent: 0, message: 'Nothing due in any time zone' })

  // Sending servers. A rule with no provider_id uses the default: the active Resend
  // provider (bulk stays on Resend; agent Gmail is for 1:1 mail).
  const { data: providerRows } = await service
    .from('email_providers')
    .select('id, provider, is_active, is_default')
    .in('provider', AUTOMATION_PROVIDER_TYPES)
  const providers = new Map((providerRows || []).map(p => [p.id as string, p]))
  const defaultProvider = (providerRows || [])
    .filter(p => p.provider === 'resend' && p.is_active)
    .sort((a, b) => Number(b.is_default) - Number(a.is_default))[0] ?? null
  const skippedRules: string[] = []

  const { data: templates } = await service
    .from('email_templates')
    .select('id, name, subject, html_body')
    .in('id', [...new Set(openRules.map(r => r.template_id))])
  const templateById = new Map((templates || []).map(t => [t.id as string, t]))

  const started = Date.now()
  const emailedThisRun = new Set<string>()
  let sent = 0
  let failed = 0
  const outOfBudget = () => sent + failed >= MAX_SENDS_PER_RUN || Date.now() - started > TIME_BUDGET_MS

  for (const rule of openRules) {
    if (outOfBudget()) break
    const template = templateById.get(rule.template_id)
    if (!template) continue

    // A chosen-but-deactivated provider is NOT swapped for the default: the admin
    // turned it off on purpose, so the rule waits rather than sending from elsewhere.
    const provider = rule.provider_id ? providers.get(rule.provider_id) : defaultProvider
    if (!provider || !provider.is_active) {
      skippedRules.push(rule.name)
      console.error(`[email-automations] "${rule.name}" skipped: its email provider is missing or turned off`)
      continue
    }

    const openTzs = LEAD_TZS.filter(tz => inSendWindow(rule, localByTz.get(tz)!))
    const nullTzOpen = inSendWindow(rule, localByTz.get(businessTz)!)
    const tzFilter = [
      ...(openTzs.length ? [`timezone.in.(${openTzs.map(t => `"${t}"`).join(',')})`] : []),
      ...(nullTzOpen ? ['timezone.is.null'] : []),
    ]
    if (!tzFilter.length) continue

    for (let from = 0; !outOfBudget(); from += PAGE_SIZE) {
      let q = service
        .from('leads')
        .select(LEAD_COLUMNS)
        .not('email', 'is', null)
        .neq('email', '')
        .not('email_unsubscribed', 'is', true)
        .not('status', 'in', `(${CLOSED_STATUSES.map(s => `"${s}"`).join(',')})`)
        .or(tzFilter.join(','))

      if (rule.trigger_type === 'relative' && rule.anchor === 'status_changed') {
        q = q.eq('status', rule.anchor_status!).not('status_changed_at', 'is', null)
      } else if (rule.statuses?.length) {
        q = q.in('status', rule.statuses)
      }
      // Coarse pre-filter for relative rules; the exact per-lead date check is below.
      if (rule.trigger_type === 'relative' && (rule.delay_days ?? 0) >= 2) {
        const cutoff = new Date(now.getTime() - ((rule.delay_days ?? 0) - 1) * 86_400_000).toISOString()
        q = q.lte(rule.anchor === 'status_changed' ? 'status_changed_at' : 'created_at', cutoff)
      }

      const { data: page, error } = await q.order('id').range(from, from + PAGE_SIZE - 1)
      if (error) {
        console.error(`[email-automations] lead query failed for "${rule.name}":`, error.message)
        break
      }
      const leads = (page || []) as Lead[]

      for (let i = 0; i < leads.length && !outOfBudget(); i += CHUNK) {
        const chunk = leads.slice(i, i + CHUNK)
        const ids = chunk.map(l => l.id)

        const [{ data: ledger }, { data: inbound }] = await Promise.all([
          service
            .from('email_automation_sends')
            .select('automation_id, lead_id, occurrence, status, created_at')
            .in('lead_id', ids),
          rule.stop_on_reply
            ? service.from('email_sends').select('lead_id, created_at').eq('direction', 'inbound').in('lead_id', ids)
            : Promise.resolve({ data: [] as { lead_id: string; created_at: string }[] }),
        ])

        const ledgerByLead = new Map<string, LedgerRow[]>()
        for (const row of (ledger || []) as LedgerRow[]) {
          const list = ledgerByLead.get(row.lead_id) || []
          list.push(row)
          ledgerByLead.set(row.lead_id, list)
        }
        const lastReply = new Map<string, string>()
        for (const r of inbound || []) {
          if ((lastReply.get(r.lead_id) || '') < r.created_at) lastReply.set(r.lead_id, r.created_at)
        }

        for (const lead of chunk) {
          if (outOfBudget()) break
          if (emailedThisRun.has(lead.id)) continue

          const tz = lead.timezone && localByTz.has(lead.timezone) ? lead.timezone : businessTz
          const local = localByTz.get(tz)!
          if (!inSendWindow(rule, local)) continue

          const rows = ledgerByLead.get(lead.id) || []
          // One automated email per lead per local day, across every rule.
          if (rows.some(r => r.occurrence === local.date && r.status !== 'failed')) continue
          if (rows.some(r => r.automation_id === rule.id && r.occurrence === local.date)) continue

          // This rule's successful sends — for a status rule, only since the lead
          // entered that status, so moving back into it restarts the sequence.
          const anchorTs = rule.anchor === 'status_changed' ? lead.status_changed_at! : lead.created_at
          const mine = rows
            .filter(r => r.automation_id === rule.id && r.status === 'sent')
            .filter(r => rule.trigger_type !== 'relative' || rule.anchor !== 'status_changed' || r.created_at >= anchorTs)
            .sort((a, b) => a.created_at.localeCompare(b.created_at))

          if (rule.max_sends_per_lead && mine.length >= rule.max_sends_per_lead) continue
          if (rule.trigger_type === 'one_time' && mine.length) continue

          if (rule.trigger_type === 'relative') {
            const anchorDate = localNow(new Date(anchorTs), tz).date
            const due = relativeDueDate(rule, anchorDate, mine.length, mine.at(-1)?.occurrence ?? null)
            if (!due || local.date < due) continue
          }

          // Stop once the lead has replied since this rule first emailed them.
          const reply = lastReply.get(lead.id)
          if (rule.stop_on_reply && reply && mine.length && reply > mine[0].created_at) continue

          // Claim the slot. A conflict means another run already has it.
          const { data: claim } = await service
            .from('email_automation_sends')
            .upsert(
              { automation_id: rule.id, lead_id: lead.id, occurrence: local.date, status: 'sending' },
              { onConflict: 'automation_id,lead_id,occurrence', ignoreDuplicates: true },
            )
            .select('lead_id')
          if (!claim?.length) continue
          emailedThisRun.add(lead.id)

          let result: { ok: boolean; error?: string }
          try {
            const { subject, html } = await renderTemplateForLead(service, template, lead)
            result = await sendLeadEmail({
              service,
              lead_id: lead.id,
              provider_id: provider.id,
              sent_by: null,
              to_email: lead.email,
              subject,
              html_body: html,
              publicOrigin,
              keepDraft: true,
              activity: {
                action: 'Automated Email Sent',
                details: `Automation “${rule.name}” · Template: ${template.name} · To: ${lead.email}`,
              },
            })
          } catch (e) {
            result = { ok: false, error: e instanceof Error ? e.message : String(e) }
          }

          await service
            .from('email_automation_sends')
            .update(result.ok ? { status: 'sent', error: null } : { status: 'failed', error: result.error ?? 'unknown error' })
            .eq('automation_id', rule.id).eq('lead_id', lead.id).eq('occurrence', local.date)

          if (!result.ok) {
            failed++
            console.error(`[email-automations] "${rule.name}" → lead ${lead.id} failed:`, result.error)
            continue
          }
          sent++

          if (rule.notify_agent && lead.assigned_agent_id) {
            await service.from('notifications').insert({
              user_id: lead.assigned_agent_id,
              lead_id: lead.id,
              title:   'Automated Email Sent',
              message: `“${rule.name}” was emailed to ${lead.company_name || lead.name || lead.email}. Good time to follow up personally.`,
              type:    'info',
            })
          }
        }
      }

      if (leads.length < PAGE_SIZE) break
    }
  }

  return NextResponse.json({
    ok: true,
    sent,
    failed,
    budget_hit: outOfBudget(),
    ...(skippedRules.length ? { skipped_no_provider: skippedRules } : {}),
    run_at: now.toISOString(),
  })
}
