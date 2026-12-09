import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { register } from '../actions'
import AuthShell, { authButton, authInput, authLabel } from '@/components/AuthShell'

export const metadata = { title: 'Daftar' }

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams

  return (
    <AuthShell title="Buat akun GoStruc" subtitle="Mulai hitung RAB proyek konstruksi dalam hitungan menit.">
      {params.error && <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{params.error}</p>}

      <form action={register} className="mt-7 space-y-4">
        <div>
          <label className={authLabel}>Nama Lengkap</label>
          <input name="full_name" type="text" required autoComplete="name" placeholder="Nama kamu" className={authInput} />
        </div>
        <div>
          <label className={authLabel}>Email</label>
          <input name="email" type="email" required autoComplete="email" placeholder="nama@perusahaan.com" className={authInput} />
        </div>
        <div>
          <label className={authLabel}>Password</label>
          <input
            name="password"
            type="password"
            minLength={6}
            required
            autoComplete="new-password"
            placeholder="Minimal 6 karakter"
            className={authInput}
          />
        </div>
        <button type="submit" className={`${authButton} !mt-7`}>
          Daftar
          <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-slate-500">
        Sudah punya akun?{' '}
        <Link href="/login" className="font-semibold text-brand-600 hover:underline">
          Masuk
        </Link>
      </p>
    </AuthShell>
  )
}
