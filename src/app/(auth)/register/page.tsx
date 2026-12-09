import Link from 'next/link'
import { ArrowRight, MailCheck } from 'lucide-react'
import { register } from '../actions'
import AuthShell, { authButton, authInput, authLabel } from '@/components/AuthShell'
import PasswordInput from '@/components/auth/PasswordInput'
import GoogleButton, { Pemisah } from '@/components/auth/GoogleButton'

export const metadata = { title: 'Daftar' }

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams

  return (
    <AuthShell title="Buat akun GoStruc" subtitle="Mulai hitung RAB proyek konstruksi dalam hitungan menit.">
      {params.error && <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{params.error}</p>}

      <div className="mt-7">
        <GoogleButton label="Daftar dengan Google" />
      </div>
      <Pemisah />

      <form action={register} className="space-y-4">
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
          <PasswordInput autoComplete="new-password" placeholder="Minimal 8 karakter" minLength={8} />
        </div>
        <div>
          <label className={authLabel}>Ulangi Password</label>
          <PasswordInput name="password_ulang" autoComplete="new-password" placeholder="Ketik ulang password" minLength={8} />
        </div>
        <p className="flex items-start gap-2 rounded-2xl bg-slate-900/[0.04] px-3.5 py-2.5 text-xs text-slate-500">
          <MailCheck size={15} className="mt-0.5 shrink-0 text-brand-600" />
          Kami akan mengirim tautan verifikasi ke email Anda. Akun aktif setelah tautan itu dibuka.
        </p>
        <button type="submit" className={`${authButton} !mt-6`}>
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
