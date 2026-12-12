'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Award, BookOpenCheck, ChevronDown, ChevronsUpDown, Diff, FileSignature, HardHat, LayoutDashboard, Loader2, Mail,
  NotebookPen, Percent, PlayCircle, Ruler, Search, ShoppingCart, Table2, type LucideIcon,
} from 'lucide-react'
import { useProyekAktif } from './ProyekAktif'
import { LABEL_STATUS_PROYEK, type StatusLangkah } from '@/lib/alur-proyek'
import { daftarProyekNav, type ProyekNav as ItemProyek } from '@/app/(dashboard)/projects/aksi-navigasi'

const IKON: Record<string, LucideIcon> = {
  ruler: Ruler, table: Table2, percent: Percent, book: BookOpenCheck, mail: Mail, contract: FileSignature,
  play: PlayCircle, helmet: HardHat, cart: ShoppingCart, notebook: NotebookPen, diff: Diff, award: Award,
}
const TITIK: Record<StatusLangkah, string> = {
  selesai: 'bg-emerald-500',
  perlu: 'bg-amber-400',
  siap: 'bg-brand-500',
  belum: 'bg-slate-300',
}
const LABEL_TITIK: Record<StatusLangkah, string> = { selesai: 'selesai', perlu: 'perlu tindakan', siap: 'siap dikerjakan', belum: 'belum' }
const KELOMPOK: { s: string; t: string }[] = [
  { s: 'active', t: 'Sedang produksi' },
  { s: 'draft', t: 'Estimasi' },
  { s: 'done', t: 'Selesai' },
  { s: 'archived', t: 'Diarsipkan' },
]

/**
 * Menu proyek di sidebar: pemilih proyek + langkah kerja per fase dengan titik status.
 * Di dalam proyek → terbuka. Di menu global → terlipat jadi satu baris (sekali klik kembali).
 */
export default function ProyekNav({ pathname, collapsed, onNavigate }: { pathname: string; collapsed: boolean; onNavigate?: () => void }) {
  const { alur } = useProyekAktif()
  const router = useRouter()
  const diProyek = !!alur && (pathname === `/projects/${alur.id}` || pathname.startsWith(`/projects/${alur.id}/`))
  const [buka, setBuka] = useState(false)
  const [pilih, setPilih] = useState(false)
  const terbuka = diProyek || buka
  const tutupPilih = useCallback(() => setPilih(false), [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBuka(false)
    setPilih(false)
  }, [pathname])

  const sisa = alur ? pathname.replace(`/projects/${alur.id}`, '') : ''
  const aktifKunci = useMemo(() => {
    if (!alur || !diProyek) return null
    if (sisa === '' || sisa === '/') return '__ringkasan'
    for (const f of alur.fase) for (const l of f.langkah) if (l.cocok.some((c) => sisa.startsWith(c))) return l.kunci
    return null
  }, [alur, diProyek, sisa])

  function keProyek(id: string) {
    setPilih(false)
    onNavigate?.()
    // Di dalam proyek: tetap di menu yang sama (mis. Harga) tapi untuk proyek lain.
    router.push(diProyek && sisa.startsWith('/') && sisa.length > 1 ? `/projects/${id}${sisa.split('/').slice(0, 2).join('/')}` : `/projects/${id}`)
  }

  if (collapsed) {
    if (!alur) return null
    return (
      <div className="flex flex-col items-center gap-1 border-b border-slate-900/[0.06] pb-3">
        <Link href={`/projects/${alur.id}`} onClick={onNavigate} title={alur.nama} className={`flex h-10 w-10 items-center justify-center rounded-full ${aktifKunci === '__ringkasan' ? 'bg-slate-900 text-white' : 'bg-brand-50 text-brand-700'}`}>
          <LayoutDashboard size={17} />
        </Link>
        {diProyek &&
          alur.fase.flatMap((f) => f.langkah).map((l) => {
            const Ikon = IKON[l.ikon] ?? Ruler
            return (
              <Link key={l.kunci} href={l.href} onClick={onNavigate} title={`${l.judul} — ${LABEL_TITIK[l.status]}`} className={`relative flex h-9 w-9 items-center justify-center rounded-full ${aktifKunci === l.kunci ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-white/70'}`}>
                <Ikon size={16} />
                <span className={`absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-white ${TITIK[l.status]}`} />
              </Link>
            )
          })}
      </div>
    )
  }

  return (
    <div className="border-b border-slate-900/[0.06] pb-3">
      {/* kartu proyek aktif + pemilih */}
      <div className="relative">
        <div className="flex items-stretch gap-1 rounded-[20px] bg-white/90 p-1 ring-1 ring-slate-900/[0.06]">
          <button type="button" onClick={() => setPilih((v) => !v)} className="min-w-0 flex-1 rounded-2xl px-2.5 py-1.5 text-left hover:bg-slate-900/[0.03]" aria-expanded={pilih}>
            <span className="block text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">{alur ? 'Proyek aktif' : 'Proyek'}</span>
            <span className="flex items-center gap-1">
              <span className="truncate text-[13px] font-semibold text-slate-900">{alur ? alur.nama : 'Pilih proyek…'}</span>
              <ChevronsUpDown size={13} className="shrink-0 text-slate-400" />
            </span>
            {alur && (
              <span className={`mt-0.5 inline-block rounded-full px-2 py-px text-[10px] font-semibold ${(LABEL_STATUS_PROYEK[alur.statusProyek] ?? LABEL_STATUS_PROYEK.draft).c}`}>
                {(LABEL_STATUS_PROYEK[alur.statusProyek] ?? LABEL_STATUS_PROYEK.draft).t}
              </span>
            )}
          </button>
          {alur && !diProyek && (
            <button type="button" onClick={() => setBuka((v) => !v)} title={terbuka ? 'Lipat menu proyek' : 'Buka menu proyek'} className="flex w-8 items-center justify-center rounded-2xl text-slate-400 hover:bg-slate-900/[0.04] hover:text-slate-900">
              <ChevronDown size={15} className={`transition ${terbuka ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
        {pilih && <PemilihProyek aktifId={alur?.id ?? null} onPilih={keProyek} onTutup={tutupPilih} />}
      </div>

      {alur && !terbuka && (
        <Link href={`/projects/${alur.id}`} onClick={onNavigate} className="mt-1.5 flex items-center justify-between rounded-full px-3 py-1.5 text-[12px] font-medium text-brand-700 hover:bg-white/70">
          Kembali ke proyek <span aria-hidden>→</span>
        </Link>
      )}

      {alur && terbuka && (
        <div className="mt-2 flex flex-col gap-0.5">
          <Baris href={`/projects/${alur.id}`} ikon={LayoutDashboard} judul="Ringkasan proyek" aktif={aktifKunci === '__ringkasan'} onNavigate={onNavigate} />
          {alur.fase.map((f, i) => (
            <div key={f.kunci}>
              <p className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                {i + 1} · {f.judul}
              </p>
              {f.langkah.map((l) => (
                <Baris key={l.kunci} href={l.href} ikon={IKON[l.ikon] ?? Ruler} judul={l.judul} ket={l.ket} status={l.status} aktif={aktifKunci === l.kunci} onNavigate={onNavigate} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Baris({ href, ikon: Ikon, judul, ket, status, aktif, onNavigate }: { href: string; ikon: LucideIcon; judul: string; ket?: string; status?: StatusLangkah; aktif: boolean; onNavigate?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      title={ket ? `${judul} — ${ket}` : judul}
      aria-current={aktif ? 'page' : undefined}
      className={`group flex items-center gap-2.5 rounded-full p-1 pr-3 text-[13px] transition ${aktif ? 'bg-white font-semibold text-slate-900 shadow-[0_6px_20px_-10px_rgba(20,20,18,0.35)]' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}
    >
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${aktif ? 'bg-slate-900 text-white' : 'bg-slate-900/[0.05] text-slate-600'}`}>
        <Ikon size={14} />
      </span>
      <span className="truncate">{judul}</span>
      {status && <span title={LABEL_TITIK[status]} className={`ml-auto h-2 w-2 shrink-0 rounded-full ${TITIK[status]}`} />}
    </Link>
  )
}

function PemilihProyek({ aktifId, onPilih, onTutup }: { aktifId: string | null; onPilih: (id: string) => void; onTutup: () => void }) {
  const [daftar, setDaftar] = useState<ItemProyek[] | null>(null)
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let hidup = true
    daftarProyekNav().then((d) => hidup && setDaftar(d))
    const luar = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onTutup()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onTutup()
    document.addEventListener('mousedown', luar)
    document.addEventListener('keydown', esc)
    return () => {
      hidup = false
      document.removeEventListener('mousedown', luar)
      document.removeEventListener('keydown', esc)
    }
  }, [onTutup])
  const saring = (daftar ?? []).filter((p) => `${p.name} ${p.client_name ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div ref={ref} className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-[60vh] overflow-y-auto rounded-[20px] bg-white p-2 shadow-[0_20px_50px_-20px_rgba(20,20,18,0.45)] ring-1 ring-slate-900/[0.08]">
      <div className="flex items-center gap-2 rounded-xl bg-slate-900/[0.04] px-2.5">
        <Search size={13} className="text-slate-400" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari proyek atau klien" className="h-8 w-full bg-transparent text-[12.5px] outline-none" />
      </div>
      {daftar === null && <p className="flex items-center gap-2 p-3 text-xs text-slate-400"><Loader2 size={13} className="animate-spin" /> Memuat…</p>}
      {daftar && !saring.length && <p className="p-3 text-xs text-slate-400">Tidak ada proyek.</p>}
      {KELOMPOK.map((k) => {
        const isi = saring.filter((p) => p.status === k.s)
        if (!isi.length) return null
        return (
          <div key={k.s}>
            <p className="px-2 pb-0.5 pt-2 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">{k.t}</p>
            {isi.map((p) => (
              <button key={p.id} onClick={() => onPilih(p.id)} className={`block w-full rounded-xl px-2.5 py-1.5 text-left text-[12.5px] ${p.id === aktifId ? 'bg-brand-50 font-semibold text-brand-800' : 'text-slate-700 hover:bg-slate-900/[0.04]'}`}>
                <span className="block truncate">{p.name}</span>
                {p.client_name && <span className="block truncate text-[10.5px] text-slate-400">{p.client_name}</span>}
              </button>
            ))}
          </div>
        )
      })}
      <Link href="/projects" onClick={onTutup} className="mt-1 block rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-slate-500 hover:bg-slate-900/[0.04]">Lihat semua proyek →</Link>
    </div>
  )
}
