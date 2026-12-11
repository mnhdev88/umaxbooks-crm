'use client'

import { useState, useRef, useEffect, useMemo, useDeferredValue, useCallback } from 'react'
import {
  DndContext,
  DragEndEvent,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragOverlay,
  closestCorners,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { Lead, PipelineStatus, PIPELINE_STAGES, Profile } from '@/types'
import { ActivityMap } from '@/app/(dashboard)/page'
import { KanbanColumn } from './KanbanColumn'
import { LeadCard } from './LeadCard'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'

interface KanbanBoardProps {
  initialLeads: Lead[]
  activityMap?: ActivityMap
  userRole: string
  userId: string
  stages?: PipelineStatus[]
}

// 'smart' keeps each column's built-in ordering (follow-up-due-first, soonest
// callback, etc.) — the other modes override every column with one flat rule.
type SortMode = 'smart' | 'name_asc' | 'name_desc' | 'date_new' | 'date_old'

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: 'smart',     label: 'Smart Sort (default)' },
  { value: 'name_asc',  label: 'Company Name (A–Z)' },
  { value: 'name_desc', label: 'Company Name (Z–A)' },
  { value: 'date_new',  label: 'Date Added (Newest)' },
  { value: 'date_old',  label: 'Date Added (Oldest)' },
]

const EMPTY_ACTIVITY: ActivityMap = {}

export function KanbanBoard({ initialLeads, activityMap = EMPTY_ACTIVITY, userRole, userId, stages }: KanbanBoardProps) {
  const [leads, setLeads]         = useState<Lead[]>(initialLeads)
  const [activeId, setActiveId]   = useState<string | null>(null)
  const [agents, setAgents]       = useState<Profile[]>([])
  const [search, setSearch]       = useState('')
  const [filterAgentId, setFilterAgentId] = useState('')
  const [sortMode, setSortMode]   = useState<SortMode>('smart')
  const scrollRef = useRef<HTMLDivElement>(null)

  const supabase = createClient()

  useEffect(() => {
    // Admins pick from all agents; sales managers from their own team + themselves
    // (mirrors the assignableAgents rule / migration 067 RLS). Other roles can't reassign.
    if (userRole === 'admin') {
      supabase
        .from('profiles')
        .select('*')
        .in('role', ['agent', 'sales_agent'])
        .order('full_name')
        .then(({ data }) => { if (data) setAgents(data as Profile[]) })
    } else if (userRole === 'sales_manager') {
      supabase
        .from('profiles')
        .select('*')
        .or(`manager_id.eq.${userId},id.eq.${userId}`)
        .order('full_name')
        .then(({ data }) => { if (data) setAgents(data as Profile[]) })
    }
  }, [userRole, userId])

  function scrollBoard(direction: 'left' | 'right') {
    scrollRef.current?.scrollBy({ left: direction === 'left' ? -300 : 300, behavior: 'smooth' })
  }

  // Scroll the board horizontally with the ← / → arrow keys. Skipped while typing
  // in a form control or while a card is being dragged (dnd-kit owns arrows then).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if (activeId) return
      const el = document.activeElement as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      e.preventDefault()
      scrollBoard(e.key === 'ArrowLeft' ? 'left' : 'right')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeId])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const visibleStages = stages ?? PIPELINE_STAGES

  // The box updates instantly; the (heavy) board re-filter/re-render follows
  // the deferred copy, so typing never waits on redrawing every card.
  const deferredSearch = useDeferredValue(search)

  // Filter leads by search query and selected agent
  const displayLeads = useMemo(() => {
    let result = leads
    if (filterAgentId) {
      result = result.filter(l => (l as any).assigned_agent_id === filterAgentId)
    }
    const q = deferredSearch.trim().toLowerCase()
    if (q) {
      result = result.filter(l =>
        l.company_name?.toLowerCase().includes(q) ||
        l.name?.toLowerCase().includes(q) ||
        (l as any).phone?.toLowerCase().includes(q) ||
        (l as any).email?.toLowerCase().includes(q)
      )
    }
    return result
  }, [leads, deferredSearch, filterAgentId])

  const FOLLOWUP_TERMINAL = new Set(['Live', 'Completed', 'Lost', 'Disqualified'])
  const FOLLOWUP_DAYS     = 5

  function isFollowupDue(lead: Lead): boolean {
    if (FOLLOWUP_TERMINAL.has(lead.status)) return false
    const age = Math.floor((Date.now() - new Date(lead.created_at).getTime()) / (1000 * 60 * 60 * 24))
    return age >= FOLLOWUP_DAYS
  }

  function getNextCallback(lead: any): string | null {
    const pending = (lead.follow_ups || [])
      .filter((f: any) => f.status === 'pending' && f.scheduled_at)
      .map((f: any) => f.scheduled_at)
      .sort()
    return pending[0] ?? null
  }

  const columns = useMemo(() => visibleStages.reduce<Record<PipelineStatus, Lead[]>>((acc, stage) => {
    const list = displayLeads.filter((l) => l.status === stage)
    if (sortMode === 'name_asc') {
      list.sort((a, b) => (a.company_name || '').localeCompare(b.company_name || ''))
    } else if (sortMode === 'name_desc') {
      list.sort((a, b) => (b.company_name || '').localeCompare(a.company_name || ''))
    } else if (sortMode === 'date_new') {
      list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    } else if (sortMode === 'date_old') {
      list.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    } else if (stage === 'Callback Booked') {
      list.sort((a, b) => {
        const da = getNextCallback(a)
        const db = getNextCallback(b)
        // Leads with no callback scheduled float to top (need scheduling — most recently updated first)
        if (!da && !db) return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        if (!da) return -1
        if (!db) return 1
        return new Date(da).getTime() - new Date(db).getTime()
      })
    } else if (stage === 'New') {
      // Freshest leads on top — speed-to-lead matters most for new, uncontacted leads.
      // Stale ones are still flagged by the amber/red border + "Follow-up Due" badge on the card.
      list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    } else {
      // Follow-up-due leads float to the top
      list.sort((a, b) => {
        const aDue = isFollowupDue(a) ? 0 : 1
        const bDue = isFollowupDue(b) ? 0 : 1
        return aDue - bDue
      })
    }
    acc[stage] = list
    return acc
  }, {} as Record<PipelineStatus, Lead[]>),
  // isFollowupDue / getNextCallback are pure helpers defined in this component.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [displayLeads, sortMode, visibleStages])

  const activeLead = activeId ? leads.find((l) => l.id === activeId) : null

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id))
  }

  async function handleReassign(leadId: string, agentId: string) {
    const agent = agents.find((a) => a.id === agentId)
    const lead  = leads.find((l) => l.id === leadId)
    if (!agent || !lead) return

    const prevAgentId = (lead as any).assigned_agent_id ?? null
    setLeads((prev) => prev.map((l) => l.id === leadId ? { ...l, assigned_agent_id: agentId } : l))

    const { error: reassignError } = await supabase.from('leads').update({ assigned_agent_id: agentId, updated_at: new Date().toISOString() }).eq('id', leadId)
    if (reassignError) {
      setLeads((prev) => prev.map((l) => l.id === leadId ? { ...l, assigned_agent_id: prevAgentId } : l))
      toast.error('Failed to reassign lead. Change reverted.')
      return
    }

    await supabase.from('activity_logs').insert({
      lead_id: leadId, user_id: userId,
      action: 'Lead Reassigned',
      details: `Reassigned from ${(lead as any).assigned_agent?.full_name ?? 'unassigned'} to ${agent.full_name}`,
    })

    await supabase.from('notifications').insert({
      user_id: agentId,
      lead_id: leadId,
      title: 'Lead Assigned to You',
      message: `"${lead.company_name}" has been assigned to you.`,
      type: 'info',
    })
  }

  // Stable callback for the memoized columns; always runs the latest handler.
  const reassignRef = useRef(handleReassign)
  useEffect(() => { reassignRef.current = handleReassign })
  const onReassign = useCallback((leadId: string, agentId: string) => reassignRef.current(leadId, agentId), [])

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveId(null)

    if (!over) return

    const leadId = String(active.id)
    const overId = String(over.id)

    const lead = leads.find((l) => l.id === leadId)
    if (!lead) return

    // overId can be a stage name (dropped on column) or another lead id
    const targetStatus = PIPELINE_STAGES.includes(overId as PipelineStatus)
      ? (overId as PipelineStatus)
      : leads.find((l) => l.id === overId)?.status

    if (!targetStatus || targetStatus === lead.status) return

    // Role guard: developer cannot move leads
    if (userRole === 'developer') return

    const prevStatus = lead.status
    setLeads((prev) =>
      prev.map((l) => l.id === leadId ? { ...l, status: targetStatus } : l)
    )

    const { error: moveError } = await supabase
      .from('leads')
      .update({ status: targetStatus, updated_at: new Date().toISOString() })
      .eq('id', leadId)

    if (moveError) {
      setLeads((prev) => prev.map((l) => l.id === leadId ? { ...l, status: prevStatus } : l))
      toast.error('Failed to move lead. Card reverted.')
      return
    }

    // Log activity
    await supabase.from('activity_logs').insert({
      lead_id: leadId,
      user_id: userId,
      action: 'Status Changed',
      details: `Status changed from "${lead.status}" to "${targetStatus}"`,
    })

    // Trigger notifications via API
    if (targetStatus === 'Demo Scheduled' || targetStatus === 'Revision') {
      await fetch('/api/notifications/status-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId, newStatus: targetStatus }),
      })
    }
  }

  const totalFiltered = displayLeads.length
  const hasFilter = !!search.trim() || !!filterAgentId || sortMode !== 'smart'

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      {/* ── Search & filter toolbar ── */}
      {/* Phones: search gets its own full-width row; the dropdowns share the next */}
      <div className="flex items-center gap-2 md:gap-3 flex-wrap px-3 md:px-6 py-2.5 border-b border-slate-800 bg-surface shrink-0">
        <div className="relative basis-full md:basis-auto md:flex-1 md:max-w-sm">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search leads by name, company, phone…"
            aria-label="Search leads"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-8 py-2.5 md:py-1.5 text-sm md:text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 focus:border-orange-500"
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
              <X size={12} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Agent filter — admin (all agents) and sales managers (their own team).
            `agents` is already loaded per-role above, and the visible leads are
            RLS-scoped, so a manager only ever sees/filters their own team here. */}
        {(userRole === 'admin' || userRole === 'sales_manager') && agents.length > 0 && (
          <select
            value={filterAgentId}
            onChange={e => setFilterAgentId(e.target.value)}
            aria-label="Filter by agent"
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 focus:border-orange-500 flex-1 min-w-0 max-md:py-2.5 md:flex-none md:min-w-[160px]"
          >
            <option value="">{userRole === 'sales_manager' ? 'All my agents' : 'All agents'}</option>
            {agents.map(a => (
              <option key={a.id} value={a.id}>{a.full_name}</option>
            ))}
          </select>
        )}

        {/* Sort — 'smart' keeps each column's built-in ordering; the rest flatten
            every column to one rule (name or date), same effect PIPELINE_STAGES
            already gets from the per-column logic below. */}
        <select
          value={sortMode}
          onChange={e => setSortMode(e.target.value as SortMode)}
          aria-label="Sort leads"
          className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 focus:border-orange-500 flex-1 min-w-0 max-md:py-2.5 md:flex-none md:min-w-[170px]"
        >
          {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        {/* Clear filters + count */}
        {hasFilter && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{totalFiltered} lead{totalFiltered !== 1 ? 's' : ''}</span>
            <button
              onClick={() => { setSearch(''); setFilterAgentId(''); setSortMode('smart') }}
              className="text-xs text-orange-400 hover:text-orange-300 transition-colors"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      <div className="relative">
        {/* Scroll controls — a sticky overlay pinned to the viewport's vertical
            center, so the arrows stay reachable while scrolling down long columns
            (the page scrolls at the window level, not inside the board). The layer
            is click-through; only the buttons capture clicks. */}
        <div className="pointer-events-none absolute inset-0 z-20">
          <div className="sticky top-[50vh] -translate-y-1/2 flex items-center justify-between px-1">
            <button
              onClick={() => scrollBoard('left')}
              className="pointer-events-auto w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 shadow-lg transition-all"
              aria-label="Scroll left"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              onClick={() => scrollBoard('right')}
              className="pointer-events-auto w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 shadow-lg transition-all"
              aria-label="Scroll right"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="flex gap-3 overflow-x-auto pb-4 px-10 pt-4 scroll-smooth">
          {visibleStages.map((stage) => (
            <KanbanColumn
              key={stage}
              status={stage}
              leads={columns[stage] || []}
              userRole={userRole}
              userId={userId}
              agents={agents}
              onReassign={onReassign}
              activityMap={stage === 'Contacted' ? activityMap : undefined}
            />
          ))}
        </div>
      </div>

      <DragOverlay>
        {activeLead && <LeadCard lead={activeLead} overlay />}
      </DragOverlay>
    </DndContext>
  )
}

