import Link from 'next/link'
import { Check } from 'lucide-react'

export type LangkahSiap = { judul: string; ket: string; href: string; beres: boolean }

/** Kartu "siapkan akun" di dashboard — hilang sendiri setelah semua beres. */
export default function MulaiDariSini({ langkah }: { langkah: LangkahSiap[] }) {
  const beres = langkah.filter((l) => l.beres).length
  if (beres === langkah.length) return null
  const berikut = langkah.find((l) => !l.beres)!
  return (
    <section className="glass rounded-[28px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-600">Mulai dari sini</p>
          <h2 className="text-lg font-semibold text-slate-900">Siapkan GoStruc sekali, lalu tiap proyek tinggal jalan</h2>
          <p className="text-sm text-slate-500">
            {beres} dari {langkah.length} beres. Berikutnya: <b className="text-slate-800">{berikut.judul}</b>.
          </p>
        </div>
        <Link href={berikut.href} className="rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-glow)] hover:bg-brand-600">
          {berikut.judul} →
        </Link>
      </div>
      <ol className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {langkah.map((l, i) => (
          <li key={l.judul}>
            <Link
              href={l.href}
              className={`flex h-full items-start gap-3 rounded-2xl p-3 transition ${l.beres ? 'bg-emerald-50/70' : l === berikut ? 'bg-white shadow-sm ring-2 ring-brand-200' : 'bg-white/60 hover:bg-white'}`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${l.beres ? 'bg-emerald-500 text-white' : 'bg-slate-900/[0.06] text-slate-600'}`}
              >
                {l.beres ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900">{l.judul}</span>
                <span className="block text-xs text-slate-500">{l.ket}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
