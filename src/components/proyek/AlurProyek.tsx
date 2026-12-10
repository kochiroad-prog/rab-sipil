'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Check } from 'lucide-react'

export type LangkahAlur = {
  kunci: string
  judul: string
  href: string
  /** akhiran path yang dianggap "sedang di langkah ini"; '__rab' = halaman proyek utama */
  cocok: string[]
  status: 'selesai' | 'perlu' | 'siap' | 'belum'
  ket: string
}

/**
 * Penunjuk alur kerja proyek di atas setiap halaman proyek. Menjawab dua pertanyaan
 * yang paling sering muncul: "saya sedang di tahap mana?" dan "habis ini apa?".
 */
export default function AlurProyek({ projectId, langkah }: { projectId: string; langkah: LangkahAlur[] }) {
  const path = usePathname()
  const sisa = path.replace(`/projects/${projectId}`, '')
  const aktif = langkah.findIndex((l) => (sisa === '' ? l.cocok.includes('__rab') : l.cocok.some((c) => sisa.startsWith(c))))
  // berikutnya = langkah pertama yang belum beres; kalau yang aktif sendiri belum beres, tetap tunjuk sesudahnya
  const berikut =
    langkah.find((l, i) => i > aktif && l.status !== 'selesai') ?? langkah.find((l) => l.status !== 'selesai' && l.status !== 'perlu')
  const selesai = langkah.filter((l) => l.status === 'selesai').length

  return (
    <nav className="glass rounded-[22px] p-2 print:hidden" aria-label="Alur kerja proyek">
      <div className="flex items-center gap-2">
        <ol className="flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {langkah.map((l, i) => {
            const isAktif = i === aktif
            const warna =
              l.status === 'selesai'
                ? 'bg-emerald-500 text-white'
                : l.status === 'perlu'
                  ? 'bg-amber-400 text-amber-950'
                  : l.status === 'siap'
                    ? 'bg-brand-500 text-white'
                    : 'bg-slate-200 text-slate-500'
            return (
              <li key={l.kunci} className="shrink-0">
                <Link
                  href={l.href}
                  title={l.ket}
                  className={`flex items-center gap-2 rounded-2xl px-2.5 py-1.5 transition ${isAktif ? 'bg-slate-900 text-white' : 'hover:bg-white/80'}`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${warna}`}>
                    {l.status === 'selesai' ? <Check size={13} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="leading-tight">
                    <span className={`block text-xs font-semibold ${isAktif ? 'text-white' : 'text-slate-800'}`}>{l.judul}</span>
                    <span className={`block max-w-[150px] truncate text-[10.5px] ${isAktif ? 'text-white/60' : 'text-slate-400'}`}>{l.ket}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
        {berikut && (
          <Link
            href={berikut.href}
            className="hidden shrink-0 items-center gap-1.5 rounded-full bg-brand-500 px-4 py-2 text-xs font-semibold text-white shadow-[var(--shadow-glow)] hover:bg-brand-600 md:inline-flex"
          >
            Berikutnya: {berikut.judul} <ArrowRight size={14} />
          </Link>
        )}
      </div>
      <div className="mt-1.5 flex items-center gap-2 px-2.5 pb-0.5">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-900/[0.06]">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(selesai / langkah.length) * 100}%` }} />
        </div>
        <span className="text-[10.5px] font-medium text-slate-400">
          {selesai}/{langkah.length} tahap
        </span>
        {berikut && (
          <Link href={berikut.href} className="text-[11px] font-semibold text-brand-600 md:hidden">
            Berikutnya: {berikut.judul} →
          </Link>
        )}
      </div>
    </nav>
  )
}
