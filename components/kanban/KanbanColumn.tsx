'use client'

import { useState, memo } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Lead, PipelineStatus, Profile } from '@/types'
import { ActivityMap } from '@/app/(dashboard)/page'
import { LeadCard } from './LeadCard'
import { cn } from '@/lib/utils'
import { STATUS_COLORS } from '@/lib/utils'

const PAGE_SIZE = 20

interface KanbanColumnProps {
  status: PipelineStatus
  leads: Lead[]
  userRole?: string
  userId?: string
  agents?: Profile[]
  onReassign?: (leadId: string, agentId: string) => void
  activityMap?: ActivityMap
}

const STATUS_COLUMN_COLORS: Record<string, string> = {
  New: 'border-slate-600',
  Contacted: 'border-blue-600',
  'Audit Ready': 'border-purple-600',
  'Callback Booked': 'border-cyan-500',
  'Demo Scheduled': 'border-yellow-600',
  'Demo Done': 'border-amber-600',
  'Closed Won': 'border-green-600',
  Revision: 'border-pink-600',
  Live: 'border-teal-600',
  Completed: 'border-emerald-600',
  Lost: 'border-red-700',
  Disqualified: 'border-slate-500',
}

// memo: while searching, columns whose cards didn't change skip re-rendering.
export const KanbanColumn = memo(function KanbanColumn({ status, leads, userRole, userId, agents, onReassign, activityMap }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const visibleLeads = leads.slice(0, visibleCount)
  const hasMore = leads.length > visibleCount

  return (
    <div className={cn(
      'flex flex-col w-64 flex-shrink-0 rounded-xl bg-slate-900/60 border-t-2 transition-all duration-150',
      STATUS_COLUMN_COLORS[status],
      isOver && 'bg-slate-800/80 ring-1 ring-orange-500/30'
    )}>
      {/* Column header */}
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className={cn(
            'text-xs font-semibold px-2 py-0.5 rounded-full',
            STATUS_COLORS[status] || 'bg-slate-700 text-slate-200'
          )}>
            {status}
          </span>
        </div>
        <span className="text-xs text-slate-500 font-mono">{leads.length}</span>
      </div>

      {/* Cards */}
      <SortableContext items={visibleLeads.map((l) => l.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className="flex-1 px-2 pb-2 space-y-2 min-h-[120px]"
        >
          {visibleLeads.map((lead) => {
            let nextCallback: string | null = null
            if (status === 'Callback Booked') {
              const pending = ((lead as any).follow_ups || [])
                .filter((f: any) => f.status === 'pending' && f.scheduled_at)
                .map((f: any) => f.scheduled_at)
                .sort()
              nextCallback = pending[0] ?? null
            }
            return (
              <LeadCard
                key={lead.id}
                lead={lead}
                userRole={userRole}
                userId={userId}
                agents={agents}
                onReassign={onReassign}
                callbackDate={nextCallback}
                emailSent={activityMap?.[lead.id]?.emailSent}
                callLogged={activityMap?.[lead.id]?.callLogged}
              />
            )
          })}
          {leads.length === 0 && (
            <div className={cn(
              'h-20 rounded-lg border-2 border-dashed border-slate-700/50 flex items-center justify-center',
              isOver && 'border-orange-500/40 bg-orange-500/5'
            )}>
              <span className="text-[10px] text-slate-600">Drop here</span>
            </div>
          )}
        </div>
      </SortableContext>

      {/* Load more */}
      {hasMore && (
        <div className="px-2 pb-3">
          <button
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="w-full text-[11px] text-slate-500 hover:text-orange-400 py-1.5 rounded-lg hover:bg-slate-800/60 transition-colors border border-dashed border-slate-700/50 hover:border-orange-500/30"
          >
            Load {Math.min(PAGE_SIZE, leads.length - visibleCount)} more
            <span className="ml-1 text-slate-600">({leads.length - visibleCount} remaining)</span>
          </button>
        </div>
      )}
    </div>
  )
})
