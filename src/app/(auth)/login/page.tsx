import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { login } from '../actions'
import AuthShell, { authButton, authInput, authLabel } from '@/components/AuthShell'

export const metadata = { title: 'Masuk' }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  const params = await searchParams

  return (
    <AuthShell title="Selamat datang" subtitle="Masuk untuk melanjutkan estimasi proyekmu.">
      {params.message && (
        <p className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{params.message}</p>
      )}
      {params.error && <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{params.error}</p>}

      <form action={login} className="mt-7 space-y-4">
        <div>
          <label className={authLabel}>Email</label>
          <input name="email" type="email" required autoComplete="email" placeholder="nama@perusahaan.com" className={authInput} />
        </div>
        <div>
          <label className={authLabel}>Password</label>
          <input name="password" type="password" required autoComplete="current-password" placeholder="••••••••" className={authInput} />
        </div>
        <button type="submit" className={`${authButton} !mt-7`}>
          Masuk
          <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-slate-500">
        Belum punya akun?{' '}
        <Link href="/register" className="font-semibold text-brand-600 hover:underline">
          Daftar sekarang
        </Link>
      </p>
    </AuthShell>
  )
}
