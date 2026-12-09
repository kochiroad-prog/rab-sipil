import { createClient } from '@/lib/supabase/server'
import { logout } from '../(auth)/actions'
import AppShell from '@/components/AppShell'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <AppShell
      userEmail={user?.email}
      userName={(user?.user_metadata?.full_name as string | undefined) ?? null}
      logoutAction={logout}
    >
      {children}
    </AppShell>
  )
}
