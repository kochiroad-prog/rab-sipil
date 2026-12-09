import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { lupaPassword } from '../actions'
import AuthShell, { authButton, authInput, authLabel } from '@/components/AuthShell'

export const metadata = { title: 'Lupa password' }

export default async function LupaPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams
  return (
    <AuthShell title="Lupa password?" subtitle="Masukkan email akun Anda. Kami kirim tautan untuk membuat password baru.">
      {params.error && <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{params.error}</p>}
      <form action={lupaPassword} className="mt-7 space-y-4">
        <div>
          <label className={authLabel}>Email</label>
          <input name="email" type="email" required autoComplete="email" placeholder="nama@perusahaan.com" className={authInput} />
        </div>
        <button type="submit" className={`${authButton} !mt-6`}>
          Kirim tautan reset
          <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>
      <p className="mt-7 text-center text-sm text-slate-500">
        <Link href="/login" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
          <ArrowLeft size={14} /> Kembali ke halaman masuk
        </Link>
      </p>
    </AuthShell>
  )
}
