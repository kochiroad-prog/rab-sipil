import Link from 'next/link'
import { MailCheck } from 'lucide-react'
import { kirimUlangVerifikasi } from '../actions'
import AuthShell from '@/components/AuthShell'

export const metadata = { title: 'Cek email' }

export default async function CekEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; jenis?: string; terkirim?: string; error?: string }>
}) {
  const p = await searchParams
  const reset = p.jenis === 'reset'
  return (
    <AuthShell
      title="Cek email Anda"
      subtitle={reset ? 'Tautan untuk membuat password baru sudah dikirim.' : 'Satu langkah lagi: verifikasi email untuk mengaktifkan akun.'}
    >
      <div className="mt-7 flex flex-col items-center rounded-[24px] bg-white/70 p-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <MailCheck size={26} />
        </span>
        <p className="mt-4 text-sm text-slate-600">
          {reset ? 'Jika ' : 'Kami mengirim tautan verifikasi ke '}
          <b className="text-slate-900">{p.email ?? 'email Anda'}</b>
          {reset ? ' terdaftar, tautan reset password sudah kami kirim.' : '.'} Buka inbox (cek juga folder Spam/Promosi), lalu klik tautannya.
        </p>
        <p className="mt-2 text-xs text-slate-400">Tautan berlaku 1 jam.</p>
      </div>
      {p.terkirim && <p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">Email verifikasi dikirim ulang.</p>}
      {p.error && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{p.error}</p>}
      {!reset && p.email && (
        <form action={kirimUlangVerifikasi} className="mt-5 text-center text-sm text-slate-500">
          <input type="hidden" name="email" value={p.email} />
          Belum menerima email? <button className="font-semibold text-brand-600 hover:underline">Kirim ulang</button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-semibold text-brand-600 hover:underline">
          Ke halaman masuk
        </Link>
      </p>
    </AuthShell>
  )
}
