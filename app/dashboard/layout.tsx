import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/nav/sidebar'
import type { UserRole } from '@/lib/supabase/client'

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let role: UserRole = 'citizen'
  let fullName: string | null = null

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', user.id)
      .single()

    role = (profile?.role as UserRole) ?? 'citizen'
    fullName = profile?.full_name ?? user.email ?? null
  }

  return (
    <Sidebar role={role} fullName={fullName} isAuthenticated={Boolean(user)}>
      {children}
    </Sidebar>
  )
}
