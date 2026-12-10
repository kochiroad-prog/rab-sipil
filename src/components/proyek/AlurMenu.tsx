import Link from 'next/link'

/** Satu baris kecil di bawah judul menu database: data ini mengalir ke mana. */
export default function AlurMenu({ langkah }: { langkah: { t: string; href?: string; ini?: boolean }[] }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px]">
      <span className="mr-1 font-semibold uppercase tracking-wider text-slate-400">Alur</span>
      {langkah.map((l, i) => (
        <span key={l.t} className="flex items-center gap-1">
          {l.href && !l.ini ? (
            <Link href={l.href} className="rounded-full bg-white/80 px-2.5 py-1 font-medium text-slate-600 hover:bg-white hover:text-slate-900">
              {l.t}
            </Link>
          ) : (
            <span className={`rounded-full px-2.5 py-1 font-semibold ${l.ini ? 'bg-slate-900 text-white' : 'bg-white/60 text-slate-500'}`}>{l.t}</span>
          )}
          {i < langkah.length - 1 && <span className="text-slate-300">→</span>}
        </span>
      ))}
    </div>
  )
}
