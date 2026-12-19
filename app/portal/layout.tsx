import { redirect } from 'next/navigation'
import { getCurrentProfile, getCurrentUser } from '@/lib/supabase/auth'
import { PortalShell } from '@/components/portal/PortalShell'
import { Profile } from '@/types'
import { getPortalLeadId } from '@/lib/portal-context'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const profile = await getCurrentProfile()

  if (!profile) redirect('/login')

  const { isAdminPreview, leadId } = await getPortalLeadId()

  // Staff without a preview cookie → back to dashboard (middleware already blocks this,
  // but double-check here for safety)
  if (profile.role !== 'client' && !isAdminPreview) redirect('/')

  return (
    <PortalShell profile={profile as Profile} isAdminPreview={isAdminPreview}>
      {children}
    </PortalShell>
  )
}
