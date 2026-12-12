import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { langkahBerikutnya, ringkasFase, type AlurProyek } from '@/lib/alur-proyek'

/** Bilah 4 fase di atas setiap halaman proyek (pengganti stepper 12 tahap). */
export default function FaseProyek({ alur }: { alur: AlurProyek }) {
  const lanjut = langkahBerikutnya(alur)
  return (
    <nav className="glass flex flex-col gap-2 rounded-[22px] p-2 sm:flex-row sm:items-center print:hidden" aria-label="Fase proyek">
      <ol className="grid flex-1 grid-cols-2 gap-1.5 md:grid-cols-4">
        {alur.fase.map((f, i) => {
          const r = ringkasFase(f)
          const penuh = r.total > 0 && r.selesai === r.total
          const warna = penuh ? 'bg-emerald-50 text-emerald-800' : r.perlu ? 'bg-amber-50 text-amber-900' : r.selesai ? 'bg-white/80 text-slate-800' : 'bg-white/50 text-slate-500'
          const bar = penuh ? 'bg-emerald-500' : r.perlu ? 'bg-amber-400' : 'bg-brand-500'
          const tujuan = f.langkah.find((l) => l.status === 'perlu') ?? f.langkah.find((l) => l.status !== 'selesai') ?? f.langkah[0]
          return (
            <li key={f.kunci}>
              <Link href={tujuan.href} className={`block rounded-2xl px-3 py-2 transition hover:brightness-[0.98] ${warna}`}>
                <span className="flex items-center justify-between text-[11px] font-semibold">
                  <span>{i + 1} · {f.judul}</span>
                  <span>{r.selesai}/{r.total}</span>
                </span>
                <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-slate-900/[0.07]">
                  <span className={`block h-full rounded-full ${bar}`} style={{ width: `${r.total ? (r.selesai / r.total) * 100 : 0}%` }} />
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
      {lanjut && (
        <Link href={lanjut.href} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-brand-500 px-4 py-2.5 text-xs font-semibold text-white shadow-[var(--shadow-glow)] hover:bg-brand-600">
          Lanjut: {lanjut.judul} <ArrowRight size={14} />
        </Link>
      )}
    </nav>
  )
}
