import type { SupabaseClient } from '@supabase/supabase-js'
import { ensureHttps } from '@/lib/utils'

export interface ShareableDemo {
  url: string
  version: string | null
  uploadedAt: string | null
}

/**
 * The demo a client may be shown on their share link: the newest demo with a
 * URL that is approved, or was never sent for approval (admin-uploaded). Same
 * rule the Demo tab uses for sales agents, so a link can never show a demo the
 * rep themselves can't see. Server-only (expects the service client).
 */
export async function shareableDemo(service: SupabaseClient, leadId: string): Promise<ShareableDemo | null> {
  const [{ data: demos }, { data: approvals }] = await Promise.all([
    service
      .from('demos')
      .select('temp_url, demo_version, upload_date, created_at')
      .eq('lead_id', leadId)
      .not('temp_url', 'is', null)
      .order('created_at', { ascending: false }),
    service
      .from('project_approvals')
      .select('demo_url, status, created_at')
      .eq('lead_id', leadId)
      .not('demo_url', 'is', null)
      .order('created_at', { ascending: false }),
  ])

  // Newest approval per URL wins, matching DemoTab's approvalMap.
  const latest: Record<string, string> = {}
  for (const a of approvals || []) {
    if (a.demo_url && !(a.demo_url in latest)) latest[a.demo_url] = a.status
  }

  const demo = (demos || []).find(d => {
    if (!d.temp_url?.trim()) return false
    const status = latest[d.temp_url]
    return !status || status === 'approved'
  })
  if (!demo) return null

  return {
    url:        ensureHttps(demo.temp_url!.trim()),
    version:    demo.demo_version || null,
    uploadedAt: demo.upload_date || demo.created_at || null,
  }
}
