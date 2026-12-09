import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { kirimUlangVerifikasi, login } from '../actions'
import AuthShell, { authButton, authInput, authLabel } from '@/components/AuthShell'
import PasswordInput from '@/components/auth/PasswordInput'
import GoogleButton, { Pemisah } from '@/components/auth/GoogleButton'

export const metadata = { title: 'Masuk' }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; email?: string; belum?: string }>
}) {
  const params = await searchParams

  return (
    <AuthShell title="Selamat datang" subtitle="Masuk untuk melanjutkan estimasi proyekmu.">
      {params.message && <p className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{params.message}</p>}
      {params.error && (
        <div className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {params.error}
          {params.belum && params.email && (
            <form action={kirimUlangVerifikasi} className="mt-2">
              <input type="hidden" name="email" value={params.email} />
              <button className="font-semibold underline">Kirim ulang email verifikasi</button>
            </form>
          )}
        </div>
      )}

      <div className="mt-7">
        <GoogleButton label="Masuk dengan Google" />
      </div>
      <Pemisah />

      <form action={login} className="space-y-4">
        <div>
          <label className={authLabel}>Email</label>
          <input name="email" type="email" required autoComplete="email" defaultValue={params.email} placeholder="nama@perusahaan.com" className={authInput} />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className={authLabel}>Password</label>
            <Link href="/lupa-password" className="text-xs font-semibold text-brand-600 hover:underline">
              Lupa password?
            </Link>
          </div>
          <PasswordInput />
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
