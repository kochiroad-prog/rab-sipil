'use client'

import InputAngka from '@/components/InputAngka'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDownLeft, Banknote, BrickWall, Check, ChevronRight, Copy, HandCoins, Lock, Phone, Plus, Receipt, X } from 'lucide-react'
import type { ItemBayar } from '@/lib/antrean-bayar'
import { bayarPo, bayarTermin } from '@/app/(dashboard)/purchasing/bayar-actions'
import { tambahUangMasuk } from '@/app/(dashboard)/projects/[id]/produksi/actions'
import PhotoUploadInput from '@/components/PhotoUploadInput'
import { rp, rpRingkas } from '@/components/harga/ui'

type Riwayat = { id: string; judul: string; sub: string; amount: number; at: string; bukti: string | null; jenis: string }

/**
 * Layar Keuangan untuk HP — finance yang sedang di jalan cukup buka, lihat yang siap dibayar,
 * salin rekening, transfer, foto bukti, selesai. Penjaga gerbang & urutan termin sama dengan desktop.
 */
export default function KeuanganHp({
  item,
  ringkas,
  projects,
  riwayat,
}: {
  item: ItemBayar[]
  ringkas: { siap: number; siapN: number; terkunci: number; terkunciN: number }
  projects: { id: string; name: string; status: string }[]
  riwayat: Riwayat[]
}) {
  const [filter, setFilter] = useState<'siap' | 'po' | 'termin' | 'kunci'>('siap')
  const [buka, setBuka] = useState<ItemBayar | null>(null)
  const [masuk, setMasuk] = useState(false)

  const tampil = useMemo(() => {
    if (filter === 'siap') return item.filter((i) => !i.kunci)
    if (filter === 'kunci') return item.filter((i) => i.kunci)
    return item.filter((i) => i.jenis === filter)
  }, [item, filter])

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-24">
      <section className="relative overflow-hidden rounded-[28px] bg-slate-900 p-5 text-white">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-brand-500/40 blur-3xl" />
        <p className="relative text-sm text-white/60">Siap dibayar</p>
        <p className="num-display relative text-4xl">{rp(ringkas.siap)}</p>
        <p className="relative mt-1 text-sm text-white/60">
          {ringkas.siapN} tagihan · {ringkas.terkunciN} terkunci ({rpRingkas(ringkas.terkunci)})
        </p>
        <button onClick={() => setMasuk(true)} className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900">
          <ArrowDownLeft size={16} /> Catat uang masuk
        </button>
      </section>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['siap', `Siap (${ringkas.siapN})`],
            ['termin', 'Upah'],
            ['po', 'Material'],
            ['kunci', `Terkunci (${ringkas.terkunciN})`],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${filter === k ? 'bg-slate-900 text-white' : 'glass text-slate-600'}`}
          >
            {l}
          </button>
        ))}
      </div>

      <ul className="space-y-2">
        {tampil.length === 0 && <li className="glass rounded-[22px] p-6 text-center text-sm text-slate-500">Tidak ada tagihan di sini.</li>}
        {tampil.map((i) => (
          <li key={`${i.jenis}-${i.id}`}>
            <button
              onClick={() => !i.kunci && setBuka(i)}
              className={`glass flex w-full items-center gap-3 rounded-[22px] p-4 text-left ${i.kunci ? 'opacity-70' : 'active:scale-[0.99]'}`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${i.jenis === 'po' ? 'bg-sky-100 text-sky-700' : 'bg-brand-100 text-brand-700'}`}>
                {i.jenis === 'po' ? <BrickWall size={19} /> : <HandCoins size={19} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-slate-900">
                  {i.judul} {i.bonus && <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">bonus</span>}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {i.sub} · {i.proyek}
                </span>
                {i.kunci && (
                  <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Lock size={11} /> {i.kunci}
                  </span>
                )}
              </span>
              <span className="text-right">
                <span className="block text-sm font-bold text-slate-900">{rpRingkas(i.amount)}</span>
                {!i.kunci && <ChevronRight size={16} className="ml-auto mt-1 text-slate-400" />}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <section>
        <p className="px-1 pb-2 pt-4 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">Baru dibayar</p>
        <ul className="space-y-1.5">
          {riwayat.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/60 px-4 py-3 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-800">{r.judul}</span>
                <span className="block text-xs text-slate-500">
                  {r.jenis} · {new Date(r.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })}
                  {r.bukti && (
                    <a href={r.bukti} target="_blank" rel="noreferrer" className="ml-2 text-brand-600">
                      bukti
                    </a>
                  )}
                </span>
              </span>
              <span className="shrink-0 font-semibold text-slate-700">{rpRingkas(r.amount)}</span>
            </li>
          ))}
        </ul>
      </section>

      {buka && <LembarBayar item={buka} semua={item} tutup={() => setBuka(null)} />}
      {masuk && <LembarMasuk projects={projects} tutup={() => setMasuk(false)} />}

      <button
        onClick={() => setMasuk(true)}
        className="fixed bottom-5 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand-500 text-white shadow-[var(--shadow-glow)] md:hidden"
        aria-label="Catat uang masuk"
      >
        <Plus size={24} />
      </button>
    </div>
  )
}

function Lembar({ judul, tutup, children }: { judul: string; tutup: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 animate-fade bg-slate-900/40 backdrop-blur-sm" onClick={tutup} />
      <div className="relative max-h-[92vh] w-full max-w-lg animate-rise overflow-auto rounded-t-[32px] bg-[#f6f6f3] p-5 pb-8 md:rounded-[32px]">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 md:hidden" />
        <div className="flex items-center justify-between">
          <p className="text-lg font-semibold text-slate-900">{judul}</p>
          <button onClick={tutup} className="rounded-full p-2 text-slate-500 hover:bg-slate-900/5" aria-label="Tutup">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function LembarBayar({ item, semua, tutup }: { item: ItemBayar; semua: ItemBayar[]; tutup: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [bukti, setBukti] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [salin, setSalin] = useState(false)
  // PO dibayar per supplier: semua PO invoiced dari supplier yang sama ikut terpilih
  const grupPo = item.jenis === 'po' ? semua.filter((x) => x.jenis === 'po' && !x.kunci && x.supplier === item.supplier) : [item]
  const [pilih, setPilih] = useState<Record<string, boolean>>(() => Object.fromEntries(grupPo.map((p) => [p.id, p.id === item.id])))
  const total = item.jenis === 'po' ? grupPo.filter((p) => pilih[p.id]).reduce((a, p) => a + p.amount, 0) : item.amount

  const bayar = () =>
    start(async () => {
      const r =
        item.jenis === 'termin'
          ? await bayarTermin(item.id, bukti, note)
          : await bayarPo(grupPo.filter((p) => pilih[p.id]).map((p) => p.id), item.supplier ?? '', total, bukti, note)
      if (!r.ok) return setErr(r.error)
      tutup()
      router.refresh()
    })

  return (
    <Lembar judul={item.jenis === 'po' ? 'Bayar material' : 'Bayar upah'} tutup={tutup}>
      <div className="mt-3 rounded-[22px] bg-slate-900 p-4 text-white">
        <p className="text-sm text-white/60">{item.judul}</p>
        <p className="num-display text-3xl">{rp(total)}</p>
        <p className="text-xs text-white/60">
          {item.sub} · {item.proyek}
        </p>
      </div>

      {item.jenis === 'po' && grupPo.length > 1 && (
        <div className="mt-3 space-y-1">
          {grupPo.map((p) => (
            <label key={p.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm">
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={!!pilih[p.id]} onChange={(e) => setPilih({ ...pilih, [p.id]: e.target.checked })} />
                {p.sub}
              </span>
              <span className="font-semibold">{rpRingkas(p.amount)}</span>
            </label>
          ))}
        </div>
      )}

      {(item.rekening || item.telepon) && (
        <div className="mt-3 space-y-2 rounded-[22px] bg-white p-4 text-sm">
          {item.rekening && (
            <div className="flex items-center justify-between gap-2">
              <span>
                <span className="block text-[11px] text-slate-500">Rekening</span>
                <b className="text-slate-900">{item.rekening}</b>
              </span>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(item.rekening!.replace(/[^\d]/g, '') || item.rekening!)
                  setSalin(true)
                }}
                className="inline-flex items-center gap-1 rounded-full bg-slate-900/5 px-3 py-1.5 text-xs font-semibold"
              >
                {salin ? <Check size={13} /> : <Copy size={13} />} {salin ? 'Tersalin' : 'Salin'}
              </button>
            </div>
          )}
          {item.telepon && (
            <a href={`tel:${item.telepon}`} className="flex items-center gap-2 text-xs font-semibold text-brand-600">
              <Phone size={13} /> {item.telepon}
            </a>
          )}
        </div>
      )}
      {!item.rekening && item.jenis === 'termin' && (
        <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-2.5 text-xs text-amber-800">Rekening tukang belum ada — lengkapi di menu Tenaga Kerja.</p>
      )}

      <div className="mt-3 rounded-[22px] bg-white p-4">
        <PhotoUploadInput name="bukti" bucket="payment-proofs" accept="image/*,.pdf" label="Foto bukti transfer" onChange={(u) => setBukti(u)} />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan (opsional)" className="mt-3 w-full rounded-xl border border-slate-900/10 px-3 py-2.5 text-sm" />
      </div>
      {err && <p className="mt-3 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{err}</p>}
      <button
        disabled={pending || total <= 0}
        onClick={bayar}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 py-4 text-base font-semibold text-white disabled:opacity-50"
      >
        <Banknote size={19} /> {pending ? 'Menyimpan…' : `Tandai lunas ${rpRingkas(total)}`}
      </button>
      {!bukti && <p className="mt-2 text-center text-[11px] text-slate-400">Bukti boleh menyusul, tapi sebaiknya difoto sekarang.</p>}
    </Lembar>
  )
}

function LembarMasuk({ projects, tutup }: { projects: { id: string; name: string; status: string }[]; tutup: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [f, setF] = useState({ projectId: projects[0]?.id ?? '', jenis: 'dp', amount: '', note: '', bukti: null as string | null })
  const [err, setErr] = useState<string | null>(null)
  return (
    <Lembar judul="Uang masuk dari klien" tutup={tutup}>
      <div className="mt-3 space-y-3 rounded-[22px] bg-white p-4">
        <select value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })} className="w-full rounded-xl border border-slate-900/10 px-3 py-2.5 text-sm">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          {['dp', 'termin', 'pelunasan', 'lainnya'].map((j) => (
            <button key={j} onClick={() => setF({ ...f, jenis: j })} className={`flex-1 rounded-full py-2 text-xs font-semibold capitalize ${f.jenis === j ? 'bg-slate-900 text-white' : 'bg-slate-900/5 text-slate-600'}`}>
              {j === 'dp' ? 'DP' : j}
            </button>
          ))}
        </div>
        <InputAngka placeholder="Nominal (Rp)" value={f.amount} onNilai={(v) => setF({ ...f, amount: v.replace(/[^\d]/g, '') })} className="w-full rounded-xl border border-slate-900/10 px-3 py-3 text-lg font-semibold" />
        {f.amount && <p className="-mt-2 text-xs text-slate-500">{rp(Number(f.amount))}</p>}
        <input placeholder="Catatan" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className="w-full rounded-xl border border-slate-900/10 px-3 py-2.5 text-sm" />
        <PhotoUploadInput name="bukti" bucket="payment-proofs" accept="image/*,.pdf" label="Bukti (opsional)" onChange={(u) => setF((x) => ({ ...x, bukti: u }))} />
      </div>
      {err && <p className="mt-3 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{err}</p>}
      <button
        disabled={pending || !f.projectId || !Number(f.amount)}
        onClick={() =>
          start(async () => {
            const r = await tambahUangMasuk(f.projectId, { tanggal: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), jenis: f.jenis, amount: Number(f.amount), note: f.note, proof_url: f.bukti })
            if (!r.ok) return setErr(r.error)
            tutup()
            router.refresh()
          })
        }
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 py-4 text-base font-semibold text-white disabled:opacity-50"
      >
        <Receipt size={18} /> Simpan uang masuk
      </button>
    </Lembar>
  )
}
