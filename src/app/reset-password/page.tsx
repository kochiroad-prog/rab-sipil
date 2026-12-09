import { redirect } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { gantiPassword } from '../(auth)/actions'
import { createClient } from '@/lib/supabase/server'
import AuthShell, { authButton, authLabel } from '@/components/AuthShell'
import PasswordInput from '@/components/auth/PasswordInput'

export const metadata = { title: 'Buat password baru' }

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const p = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/lupa-password?error=' + encodeURIComponent('Tautan reset sudah habis atau belum dibuka. Minta tautan baru.'))
  return (
    <AuthShell title="Buat password baru" subtitle={`Untuk akun ${user.email}`}>
      {p.error && <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{p.error}</p>}
      <form action={gantiPassword} className="mt-7 space-y-4">
        <div>
          <label className={authLabel}>Password baru</label>
          <PasswordInput autoComplete="new-password" placeholder="Minimal 8 karakter" minLength={8} />
        </div>
        <div>
          <label className={authLabel}>Ulangi password baru</label>
          <PasswordInput name="password_ulang" autoComplete="new-password" placeholder="Ketik ulang" minLength={8} />
        </div>
        <button type="submit" className={`${authButton} !mt-6`}>
          Simpan password
          <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>
    </AuthShell>
  )
}
