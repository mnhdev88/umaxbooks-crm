'use client'

/**
 * Attendance state for the signed-in user, mounted once in the dashboard shell
 * (above the dialer, which reads it to block calls while on break).
 *
 * - Loads /api/attendance/me on mount and refreshes it every 2 minutes while the
 *   tab is visible (picks up a clock-in/out done in another tab).
 * - While clocked in, pings every 60s *whether or not the tab is visible*: the
 *   ping says "the CRM is open on this computer", so a developer working in
 *   another window isn't counted idle; a closed laptop or browser is.
 */

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { usePoll } from '@/lib/use-poll'
import type { AttendanceStatus } from '@/lib/attendance-server'

type Action = 'clock_in' | 'clock_out' | 'break_start' | 'break_end'

interface AttendanceContextValue {
  status: AttendanceStatus | null
  /** Date.now() at which `status` was received, adjusted to server time. */
  receivedAt: number
  /** serverTime - localTime, ms. */
  offset: number
  busy: boolean
  enabled: boolean
  clockedIn: boolean
  onBreak: boolean
  act: (action: Action, breakType?: string) => Promise<boolean>
  refresh: () => void
}

const AttendanceContext = createContext<AttendanceContextValue | null>(null)

/** Safe outside the provider (returns a disabled stub). */
export function useAttendance(): AttendanceContextValue {
  return useContext(AttendanceContext) ?? STUB
}

const STUB: AttendanceContextValue = {
  status: null, receivedAt: 0, offset: 0, busy: false, enabled: false,
  clockedIn: false, onBreak: false, act: async () => false, refresh: () => {},
}

export function AttendanceProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus]   = useState<AttendanceStatus | null>(null)
  const [receivedAt, setRecv] = useState(0)
  const [offset, setOffset]   = useState(0)
  const [busy, setBusy]       = useState(false)
  const inflight = useRef(false)

  const accept = useCallback((s: AttendanceStatus) => {
    const local = Date.now()
    const off = new Date(s.now).getTime() - local
    setOffset(off)
    setRecv(local + off)
    setStatus(s)
  }, [])

  const refresh = useCallback(() => {
    fetch('/api/attendance/me')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.status) accept(d.status) })
      .catch(() => { /* try again on the next poll */ })
  }, [accept])

  useEffect(() => { refresh() }, [refresh])
  usePoll(refresh, 2 * 60_000, !!status?.enabled)

  const clockedIn = !!status?.session

  // Idle ping: a plain interval so it keeps running in a background tab.
  useEffect(() => {
    if (!clockedIn) return
    const id = window.setInterval(() => {
      fetch('/api/attendance/me', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ping' }),
      })
        .then(r => (r.ok ? r.json() : null))
        .then(d => { if (d?.status) accept(d.status) })
        .catch(() => {})
    }, 60_000)
    return () => window.clearInterval(id)
  }, [clockedIn, accept])

  const act = useCallback(async (action: Action, breakType?: string) => {
    if (inflight.current) return false
    inflight.current = true
    setBusy(true)
    try {
      const res = await fetch('/api/attendance/me', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, breakType }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(d.error || 'Could not update attendance.')
        refresh()
        return false
      }
      if (d.status) accept(d.status)
      if (d.warning) toast.warning(d.warning)
      return true
    } catch {
      toast.error('Could not reach the server. Check your connection.')
      return false
    } finally {
      inflight.current = false
      setBusy(false)
    }
  }, [accept, refresh])

  // One toast when the current break runs past its allowance.
  const warnedBreak = useRef<string | null>(null)
  const openBreak = status?.open_break ?? null
  useEffect(() => {
    if (!openBreak || warnedBreak.current === openBreak.id) return
    const endsAt = new Date(openBreak.started_at).getTime() + openBreak.allowed_minutes * 60_000
    const fire = () => {
      warnedBreak.current = openBreak.id
      toast.warning(`Your ${openBreak.break_label.toLowerCase()} break is over its ${openBreak.allowed_minutes} minutes. The extra time is recorded.`, { duration: 15_000 })
    }
    const wait = endsAt - (Date.now() + offset)
    if (wait <= 0) { fire(); return }
    const id = window.setTimeout(fire, wait)
    return () => window.clearTimeout(id)
  }, [openBreak, offset])

  return (
    <AttendanceContext.Provider value={{
      status, receivedAt, offset, busy,
      enabled: !!status?.enabled,
      clockedIn,
      onBreak: !!status?.open_break,
      act, refresh,
    }}>
      {children}
    </AttendanceContext.Provider>
  )
}
