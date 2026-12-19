import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/supabase/auth'
import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/Header'
import { Profile } from '@/types'
import { AttendanceView } from '@/components/attendance/AttendanceView'

// Attendance: live board (who is working / on break / not in) and timesheet.
// Admins see everyone, sales managers their team, everyone else their own days.
// Data comes from /api/attendance/report, which enforces that scope.
export default async function AttendancePage() {
  const supabase = await createClient()
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile || profile.role === 'client') redirect('/')

  const isLead = profile.role === 'admin' || profile.role === 'sales_manager'
  return (
    <>
      <Header title={isLead ? 'Attendance' : 'My Attendance'} profile={profile as Profile} />
      <AttendanceView />
    </>
  )
}
