import { redirect } from 'next/navigation'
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
  // Semua halaman di grup ini wajib login — jangan bergantung pada daftar
  // rute di middleware (menu baru seperti /keuangan pernah tidak tercantum).
  if (!user) redirect('/login')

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
