import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { Lead, Profile } from '@/types'
import { DevQueueClient } from '@/components/developer/DevQueueClient'

interface PageProps {
  searchParams: Promise<{ lead?: string; filter?: string }>
}

export default async function DeveloperQueuePage({ searchParams }: PageProps) {
  const supabase = await createClient()
  const { lead: initialLeadId, filter: initialFilter } = await searchParams

  const user = await getCurrentUser()
  if (!user) redirect('/login')

  // Service client bypasses RLS — used only for lead lookups where the developer
  // role's RLS policy would otherwise hide leads in certain statuses (e.g. Callback Booked)
  const service = createServiceClient()

  const LEAD_SELECT = `
    *,
    assigned_agent:profiles!leads_assigned_agent_id_fkey(full_name),
    audits(id, created_at, audit_short_pdf_url, audit_long_pdf_url, sitemap_pdf_url, tat_days, short_uploaded_at, agent_notes, developer_notes_short, developer_notes_long),
    demos(id, developer_id, temp_url, demo_version, upload_date, created_at, developer:profiles(full_name)),
    appointments(id, appointment_datetime, zoom_link, outcome_notes, client_requirements, created_at)
  `

  // Everything that doesn't depend on another result goes out together: each
  // await is a full round trip to the DB.
  const [
    { data: profile }, { data: leads }, { data: agents }, { data: noteRows },
    { data: declinedApprovals }, { data: pendingApprovals }, { data: approvedApprovals },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase
      .from('leads')
      .select(LEAD_SELECT)
      .in('status', ['Demo Scheduled', 'Demo Done'])
      .order('updated_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('*')
      .in('role', ['agent', 'sales_agent', 'admin'])
      .order('full_name'),
    // Notes awaiting sales-manager approval must never reach the developer —
    // filter explicitly, since parts of this page use the service client.
    supabase
      .from('audit_notes')
      .select('id, lead_id, note, created_at, user_id, approval_status')
      .eq('approval_status', 'approved')
      .order('created_at', { ascending: true }),
    supabase.from('project_approvals').select('lead_id').eq('status', 'declined'),
    supabase.from('project_approvals').select('lead_id').eq('status', 'pending'),
    supabase.from('project_approvals').select('lead_id').eq('status', 'approved'),
  ])
  if (!profile) redirect('/login')

  const existingLeadIds  = new Set((leads || []).map((l: any) => l.id))
  const rawDeclinedIds   = [...new Set((declinedApprovals || []).map((a: any) => a.lead_id))]
  const rawPendingIds    = new Set((pendingApprovals || []).map((a: any) => a.lead_id))
  const rawApprovedIds      = [...new Set((approvedApprovals || []).map((a: any) => a.lead_id))]
  const rawApprovedIdSet    = new Set(rawApprovedIds)

  // Resubmitted = declined AND a new pending approval exists (developer re-uploaded demo)
  const rawResubmittedIds = rawDeclinedIds.filter(id => rawPendingIds.has(id))

  const newDeclinedIds = rawDeclinedIds
    .filter(id => !existingLeadIds.has(id) && !rawPendingIds.has(id) && !rawApprovedIdSet.has(id))  // exclude resubmitted + approved

  const processLeads = (list: any[]) => list.map((lead: any) => ({
    ...lead,
    audits: (lead.audits || []).sort(
      (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
    demos: (lead.demos || []).sort(
      (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
    appointments: (lead.appointments || []).sort(
      (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
  }))

  const newResubmittedIds = rawResubmittedIds.filter(id => !existingLeadIds.has(id))
  const newApprovedIds    = rawApprovedIds.filter(id => !existingLeadIds.has(id))
  const NO_LEADS = Promise.resolve({ data: [] as any[] })

  const [declinedRes, resubmittedRes, approvedRes] = await Promise.all([
    newDeclinedIds.length > 0
      ? supabase
          .from('leads')
          .select(LEAD_SELECT)
          .in('id', newDeclinedIds)
          .eq('status', 'Audit Ready')
          .order('updated_at', { ascending: false })
      : NO_LEADS,
    // Resubmitted leads may be any status — use service client to bypass RLS
    newResubmittedIds.length > 0
      ? service
          .from('leads')
          .select(LEAD_SELECT)
          .in('id', newResubmittedIds)
          .order('updated_at', { ascending: false })
      : NO_LEADS,
    newApprovedIds.length > 0
      ? supabase
          .from('leads')
          .select(LEAD_SELECT)
          .in('id', newApprovedIds)
          .order('updated_at', { ascending: false })
      : NO_LEADS,
  ])
  const approvedLeads = processLeads(approvedRes.data || [])

  const allLeads = [
    ...processLeads(leads || []),
    ...processLeads(declinedRes.data || []),
    ...processLeads(resubmittedRes.data || []),
  ]

  // Declined = has a declined approval, status is Audit Ready, NOT resubmitted, NOT approved
  const declinedLeadIds = allLeads
    .filter((l: any) =>
      rawDeclinedIds.includes(l.id) &&
      l.status === 'Audit Ready' &&
      !rawPendingIds.has(l.id) &&
      !rawApprovedIdSet.has(l.id)
    )
    .map((l: any) => l.id)

  // Resubmitted = has declined approval AND a new pending approval (demo re-uploaded)
  const resubmittedLeadIds = rawResubmittedIds.filter(id =>
    allLeads.some((l: any) => l.id === id)
  )

  // Leads with agent notes — status-independent, no FK join to avoid silent failures
  let agentNotesLeads: any[] = []
  let agentNotesLeadIds: string[] = []
  let auditNotifiedIds: string[] = []   // leads where Save & Notify Developer was clicked
  try {
    if (noteRows?.length) {
      // Fetch author names separately to avoid FK join failures
      const authorIds = [...new Set(noteRows.map((n: any) => n.user_id).filter(Boolean))]
      const { data: authorProfiles } = authorIds.length
        ? await supabase.from('profiles').select('id, full_name, role').in('id', authorIds)
        : { data: [] }
      const authorMap = new Map((authorProfiles || []).map((p: any) => [p.id, p]))

      // Group notes by lead_id with author resolved
      const notesByLead = new Map<string, any[]>()
      for (const n of noteRows) {
        if (!notesByLead.has(n.lead_id)) notesByLead.set(n.lead_id, [])
        const author = authorMap.get(n.user_id)
        notesByLead.get(n.lead_id)!.push({
          ...n,
          author: { full_name: author?.full_name ?? null, role: author?.role ?? null },
        })
      }

      // All lead IDs where Save & Notify Developer was used (regardless of pipeline status)
      auditNotifiedIds = [...notesByLead.keys()]

      // Fetch leads with notes not already in allLeads (any pipeline status)
      const newLeadIds = auditNotifiedIds
        .filter(id => !allLeads.some((l: any) => l.id === id))

      if (newLeadIds.length > 0) {
        // Use service client so RLS doesn't silently drop leads in statuses
        // the developer role can't normally see (e.g. Callback Booked, New)
        const { data: notedLeadData } = await service
          .from('leads')
          .select(LEAD_SELECT)
          .in('id', newLeadIds)
          .order('updated_at', { ascending: false })
        agentNotesLeads = processLeads(notedLeadData || []).map((l: any) => ({
          ...l,
          audit_notes_list: notesByLead.get(l.id) || [],
        }))
      }

      // Attach notes to allLeads entries too
      for (const lead of allLeads) {
        if (notesByLead.has((lead as any).id)) {
          (lead as any).audit_notes_list = notesByLead.get((lead as any).id) || []
        }
      }

      // Newest approved note per lead. Approving a note doesn't touch the lead
      // row, so without this a freshly briefed lead keeps its old updated_at and
      // sinks to the bottom of the queue.
      for (const lead of [...allLeads, ...agentNotesLeads]) {
        const notes = notesByLead.get((lead as any).id)
        if (notes?.length) (lead as any).last_note_at = notes[notes.length - 1].created_at
      }

      // ALL leads with notes go into agentNotesLeadIds (badge + filter)
      agentNotesLeadIds = auditNotifiedIds.filter(id =>
        [...allLeads, ...agentNotesLeads].some((l: any) => l.id === id)
      )
    }
  } catch { /* audit_notes table not available */ }

  const lastActivity = (l: any) => Math.max(
    new Date(l.updated_at ?? l.created_at).getTime(),
    l.last_note_at ? new Date(l.last_note_at).getTime() : 0,
  )

  const seenIds = new Set<string>()
  const allQueueLeads = [...allLeads, ...agentNotesLeads, ...approvedLeads]
    // Disqualified leads can leak in via the agent-notes / resubmitted paths
    // (service client bypasses RLS and pulls any status) — never build these.
    .filter((l: any) => l.status !== 'Disqualified')
    .filter((l: any) => {
      if (seenIds.has(l.id)) return false
      seenIds.add(l.id)
      return true
    })
    .sort((a: any, b: any) => lastActivity(b) - lastActivity(a))

  // To Build = every lead where Save & Notify Developer was clicked, regardless of pipeline status
  const auditReadyLeadIds = auditNotifiedIds.filter(id =>
    allQueueLeads.some((l: any) => l.id === id)
  )

  const approvedLeadIds = rawApprovedIds.filter(id =>
    allQueueLeads.some((l: any) => l.id === id)
  )

  // Contact notes and build claims for every lead in the queue. A missing table
  // comes back as an error with no data, so the queue still renders without it.
  const allQueueLeadIds = allQueueLeads.map((l: any) => l.id)
  const [{ data: salesNotes }, { data: builds }] = allQueueLeadIds.length > 0
    ? await Promise.all([
        supabase
          .from('lead_contact_notes')
          .select('id, lead_id, note, contact_date, created_at, author:profiles!user_id(full_name, role)')
          .in('lead_id', allQueueLeadIds)
          .order('created_at', { ascending: true }),
        supabase
          .from('demo_builds')
          .select('lead_id, status, started_at, developer_id, developer:profiles(full_name)')
          .in('lead_id', allQueueLeadIds),
      ])
    : [{ data: null }, { data: null }]

  // Contact notes written by sales agents / agents
  try {
    if (allQueueLeadIds.length > 0) {
      if (salesNotes?.length) {
        const notesByLead = new Map<string, any[]>()
        for (const n of salesNotes) {
          const role = (n.author as any)?.role
          if (role === 'sales_agent' || role === 'agent') {
            if (!notesByLead.has(n.lead_id)) notesByLead.set(n.lead_id, [])
            notesByLead.get(n.lead_id)!.push(n)
          }
        }
        for (const lead of allQueueLeads) {
          const notes = notesByLead.get((lead as any).id)
          if (notes?.length) {
            (lead as any).sales_notes_list = notes
            if (!agentNotesLeadIds.includes((lead as any).id)) {
              agentNotesLeadIds.push((lead as any).id)
            }
          }
        }
      }
    }
  } catch { /* silently skip if table unavailable */ }

  // Build claims (098) — who, if anyone, is already on each demo. The queue is
  // shared and unfiltered, so without this two developers can unknowingly build
  // the same demo.
  try {
    if (builds?.length) {
      const byLead = new Map(builds.map((b: any) => [b.lead_id, b]))
      for (const lead of allQueueLeads) {
        const b = byLead.get((lead as any).id)
        if (b) (lead as any).demo_build = b
      }
    }
  } catch { /* demo_builds not migrated yet — queue still works without it */ }

  return (
    <>
      <Header title="Developer Queue" profile={profile as Profile} />
      <DevQueueClient
        initialLeads={allQueueLeads as Lead[]}
        agents={(agents || []) as Profile[]}
        profile={profile as Profile}
        userId={user.id}
        declinedLeadIds={declinedLeadIds}
        resubmittedLeadIds={resubmittedLeadIds}
        agentNotesLeadIds={agentNotesLeadIds}
        approvedLeadIds={approvedLeadIds}
        auditReadyLeadIds={auditReadyLeadIds}
        initialSelectedId={initialLeadId}
        initialFilter={initialFilter}
      />
    </>
  )
}
