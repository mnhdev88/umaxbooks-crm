import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { Profile } from '@/types'
import { ApprovalsClient } from '@/components/admin/ApprovalsClient'

export default async function ApprovalsPage() {
  const supabase = await createClient()

  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [{ data: profile }, { data: approvals }, { data: salesAgents }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase
      .from('project_approvals')
      .select(`
        *,
        lead:leads(id, company_name, name, website_url, gmb_url, city, status, slug, assigned_agent_id,
          assigned_agent:profiles!leads_assigned_agent_id_fkey(full_name))
      `)
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('*')
      .in('role', ['sales_agent', 'admin'])
      .order('full_name'),
  ])
  // Admins can approve/decline; sales managers get read-only visibility.
  if (!profile || (profile.role !== 'admin' && profile.role !== 'sales_manager')) redirect('/')

  return (
    <>
      <Header title="Demo Approvals" profile={profile as Profile} />
      <ApprovalsClient
        initialApprovals={(approvals || []) as any[]}
        salesAgents={(salesAgents || []) as Profile[]}
        userId={user.id}
        readOnly={profile.role !== 'admin'}
      />
    </>
  )
}
