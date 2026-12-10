'use client'

import InputAngka from '@/components/InputAngka'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDownUp, Eye, EyeOff, ImageIcon, Loader2, Pencil, Plus, Search, Store, Trash2, X } from 'lucide-react'
import type { Material, Supplier } from '@/types/database'
import { hapusMaterial, tampilkanLagi, ubahHargaMaterial } from '@/app/(dashboard)/materials/actions'
import { labelKategori } from '@/lib/material-konstanta'
import MaterialDialog from '@/components/MaterialDialog'

const rp = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0)

const PER_HALAMAN = 50
type Urut = 'nama' | 'harga_naik' | 'harga_turun' | 'terbaru'

export default function MaterialsBrowser({
  materials,
  suppliers,
  pembanding,
  userId,
  kategoriAwal = '',
  cariAwal = '',
}: {
  materials: Material[]
  suppliers: Supplier[]
  pembanding: Record<string, { n: number; termurah: number | null }>
  userId?: string
  kategoriAwal?: string
  cariAwal?: string
}) {
  const router = useRouter()
  const [q, setQ] = useState(cariAwal)
  const [kategori, setKategori] = useState(kategoriAwal)
  const [asal, setAsal] = useState<'' | 'milik' | 'disesuaikan' | 'bawaan'>('')
  const [tersembunyi, setTersembunyi] = useState(false)
  const [urut, setUrut] = useState<Urut>('nama')
  const [hal, setHal] = useState(1)
  const [dialog, setDialog] = useState<Material | 'baru' | null>(null)
  const [foto, setFoto] = useState<Material | null>(null)
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null)

  const namaSupplier = useMemo(() => new Map(suppliers.map((s) => [s.id, s.name])), [suppliers])

  const jumlahKategori = useMemo(() => {
    const c: Record<string, number> = {}
    for (const m of materials) if (!m.disembunyikan) c[m.category] = (c[m.category] ?? 0) + 1
    return c
  }, [materials])

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const out = materials.filter((m) => {
      if (!!m.disembunyikan !== tersembunyi) return false
      if (kategori && m.category !== kategori) return false
      if (asal === 'milik' && m.owner_id !== userId) return false
      if (asal === 'disesuaikan' && !m.disesuaikan) return false
      if (asal === 'bawaan' && (m.owner_id === userId || m.disesuaikan)) return false
      if (!kata.length) return true
      const teks = `${m.code ?? ''} ${m.name} ${m.brand ?? ''} ${m.specification ?? ''} ${(m.aliases ?? []).join(' ')} ${
        m.supplier_id ? namaSupplier.get(m.supplier_id) ?? '' : ''
      }`.toLowerCase()
      return kata.every((k) => teks.includes(k))
    })
    const s = [...out]
    if (urut === 'harga_naik') s.sort((a, b) => a.price - b.price)
    else if (urut === 'harga_turun') s.sort((a, b) => b.price - a.price)
    else if (urut === 'terbaru') s.sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))
    return s
  }, [materials, q, kategori, asal, tersembunyi, urut, userId, namaSupplier])

  useEffect(() => setHal(1), [q, kategori, asal, tersembunyi, urut])
  const jmlHal = Math.max(1, Math.ceil(tampil.length / PER_HALAMAN))
  const halaman = tampil.slice((hal - 1) * PER_HALAMAN, hal * PER_HALAMAN)

  const jalankan = (fn: () => Promise<{ ok: boolean; error?: string }>, sukses: string) =>
    start(async () => {
      const r = await fn()
      setPesan(r.ok ? { ok: true, t: sukses } : { ok: false, t: r.error ?? 'Gagal' })
      if (r.ok) router.refresh()
    })

  const hapus = (m: Material) => {
    const milik = m.owner_id === userId
    if (!confirm(milik ? `Hapus "${m.name}" permanen?` : `Sembunyikan "${m.name}" dari daftar Anda? (material bawaan tidak dihapus)`)) return
    jalankan(() => hapusMaterial(m.id), milik ? 'Material dihapus.' : 'Material disembunyikan.')
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative w-full sm:w-72">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, merk, kode, alias, supplier…"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm"
          />
        </label>
        <select value={kategori} onChange={(e) => setKategori(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">Semua kategori ({materials.filter((m) => !m.disembunyikan).length})</option>
          {Object.entries(jumlahKategori)
            .sort((a, b) => labelKategori(a[0]).localeCompare(labelKategori(b[0])))
            .map(([k, n]) => (
              <option key={k} value={k}>
                {labelKategori(k)} ({n})
              </option>
            ))}
        </select>
        <select value={asal} onChange={(e) => setAsal(e.target.value as typeof asal)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">Semua sumber</option>
          <option value="milik">Buatan saya</option>
          <option value="disesuaikan">Bawaan yang saya sesuaikan</option>
          <option value="bawaan">Bawaan (belum disentuh)</option>
        </select>
        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600">
          <ArrowDownUp size={14} />
          <select value={urut} onChange={(e) => setUrut(e.target.value as Urut)} className="bg-transparent outline-none">
            <option value="nama">Nama A–Z</option>
            <option value="harga_naik">Harga termurah</option>
            <option value="harga_turun">Harga termahal</option>
            <option value="terbaru">Terakhir diubah</option>
          </select>
        </label>
        <button
          onClick={() => setTersembunyi(!tersembunyi)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm ${tersembunyi ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
        >
          {tersembunyi ? <EyeOff size={14} /> : <Eye size={14} />} {tersembunyi ? 'Tersembunyi' : 'Aktif'}
        </button>
        <button onClick={() => setDialog('baru')} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
          <Plus size={15} /> Tambah Material
        </button>
      </div>

      {pesan && (
        <div className={`mt-3 flex items-center justify-between rounded-lg px-3 py-2 text-sm ${pesan.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {pesan.t}
          <button onClick={() => setPesan(null)} aria-label="Tutup">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-3 py-3 font-medium">Material</th>
              <th className="px-3 py-3 font-medium">Kategori</th>
              <th className="px-3 py-3 font-medium">Satuan</th>
              <th className="px-3 py-3 text-right font-medium">Harga</th>
              <th className="px-3 py-3 font-medium">Supplier</th>
              <th className="px-3 py-3 text-right font-medium">Waste</th>
              <th className="px-3 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {halaman.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  {materials.length === 0 ? 'Belum ada material.' : 'Tidak ada yang cocok.'}
                </td>
              </tr>
            )}
            {halaman.map((m) => {
              const pb = pembanding[m.id]
              const milik = m.owner_id === userId
              return (
                <tr key={m.id} className="align-top hover:bg-slate-50/60">
                  <td className="px-3 py-2.5">
                    <div className="flex items-start gap-2.5">
                      <button
                        onClick={() => m.image_url && setFoto(m)}
                        className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-300 ${m.image_url ? 'cursor-zoom-in' : 'cursor-default'}`}
                        aria-label="Lihat foto"
                      >
                        {m.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.image_url} alt={m.name} className="h-full w-full object-cover" />
                        ) : (
                          <ImageIcon size={16} />
                        )}
                      </button>
                      <div className="min-w-0">
                        <button onClick={() => setDialog(m)} className="text-left font-medium text-slate-900 hover:text-brand-700 hover:underline">
                          {m.name}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
                          {m.brand && <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">{m.brand}</span>}
                          {m.code && <span className="text-slate-400">{m.code}</span>}
                          {milik ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">buatan saya</span>
                          ) : m.disesuaikan ? (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">disesuaikan</span>
                          ) : null}
                        </div>
                        {m.specification && <p className="mt-0.5 line-clamp-2 max-w-md text-xs text-slate-500">{m.specification}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{labelKategori(m.category)}</td>
                  <td className="px-3 py-2.5 text-slate-600">{m.unit}</td>
                  <td className="px-3 py-2.5 text-right">
                    <HargaSel material={m} onSimpan={(h) => jalankan(() => ubahHargaMaterial(m.id, h), `Harga ${m.name} diperbarui.`)} />
                    {pb?.termurah !== null && pb?.termurah !== undefined && pb.termurah < m.price && (
                      <div className="text-[10px] text-emerald-700">ada {rp(pb.termurah)}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {m.supplier_id && namaSupplier.get(m.supplier_id) ? <div className="text-blue-700">{namaSupplier.get(m.supplier_id)}</div> : <span className="text-slate-300">-</span>}
                    {pb && pb.n > 0 && (
                      <button onClick={() => setDialog(m)} className="mt-0.5 inline-flex items-center gap-1 text-slate-500 hover:underline">
                        <Store size={11} /> {pb.n} toko dibandingkan
                      </button>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{Number(m.waste_pct)}%</td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      {tersembunyi ? (
                        <button onClick={() => jalankan(() => tampilkanLagi(m.id), 'Material ditampilkan lagi.')} className="rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-slate-100">
                          Tampilkan
                        </button>
                      ) : (
                        <>
                          <button onClick={() => setDialog(m)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Edit">
                            <Pencil size={15} />
                          </button>
                          <button
                            onClick={() => hapus(m)}
                            disabled={pending}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label={milik ? 'Hapus' : 'Sembunyikan'}
                            title={milik ? 'Hapus' : 'Sembunyikan dari daftar saya'}
                          >
                            {milik ? <Trash2 size={15} /> : <EyeOff size={15} />}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
        <span>
          {tampil.length === 0 ? 0 : (hal - 1) * PER_HALAMAN + 1}–{Math.min(hal * PER_HALAMAN, tampil.length)} dari {tampil.length} material
        </span>
        <div className="flex items-center gap-1">
          <button disabled={hal <= 1} onClick={() => setHal(hal - 1)} className="rounded-md border border-slate-300 bg-white px-3 py-1 disabled:opacity-40">
            ‹
          </button>
          <span className="px-2">
            {hal} / {jmlHal}
          </span>
          <button disabled={hal >= jmlHal} onClick={() => setHal(hal + 1)} className="rounded-md border border-slate-300 bg-white px-3 py-1 disabled:opacity-40">
            ›
          </button>
        </div>
      </div>

      {dialog && (
        <MaterialDialog
          material={dialog === 'baru' ? null : dialog}
          milik={dialog !== 'baru' && dialog.owner_id === userId}
          suppliers={suppliers}
          kategoriLain={Object.keys(jumlahKategori)}
          onTutup={() => setDialog(null)}
          onTersimpan={(t) => setPesan({ ok: true, t })}
        />
      )}

      {foto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4" onClick={() => setFoto(null)}>
          <div className="relative max-h-full max-w-3xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={foto.image_url!} alt={foto.name} className="max-h-[85vh] rounded-xl object-contain" />
            <p className="mt-2 text-center text-sm text-white">{foto.name}</p>
          </div>
        </div>
      )}
      {pending && (
        <div className="fixed bottom-4 left-1/2 z-50 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          <Loader2 size={14} className="animate-spin" /> Menyimpan…
        </div>
      )}
    </>
  )
}

function HargaSel({ material, onSimpan }: { material: Material; onSimpan: (h: number) => void }) {
  const [edit, setEdit] = useState(false)
  const [v, setV] = useState(String(material.price))
  if (!edit)
    return (
      <button onClick={() => (setV(String(material.price)), setEdit(true))} className="font-medium text-slate-800 hover:underline" title="Klik untuk ubah harga">
        {rp(Number(material.price))}
      </button>
    )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setEdit(false)
        if (Number(v) !== Number(material.price)) onSimpan(Number(v))
      }}
      className="flex items-center justify-end gap-1"
    >
      <InputAngka autoFocus value={v} onNilai={setV} onKeyDown={(e) => e.key === 'Escape' && setEdit(false)} className="w-28 rounded border border-slate-300 px-1.5 py-1 text-right text-xs" />
      <button className="rounded bg-slate-900 px-2 py-1 text-xs text-white">OK</button>
    </form>
  )
}
