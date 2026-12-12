'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Search, TrendingUp, X } from 'lucide-react'
import { daftarHargaSupplier, naikkanHargaSupplier, type ItemHargaSupplier } from '@/app/(dashboard)/suppliers/survei-actions'

const rp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`
const bulatkan = (n: number) => (n >= 10000 ? Math.round(n / 100) * 100 : Math.round(n))

/** Toko mengabarkan kenaikan: masukkan persen, untuk semua material toko ini atau beberapa saja. */
export default function KenaikanHargaModal({ supplier, onTutup }: { supplier: { id: string; name: string }; onTutup: () => void }) {
  const router = useRouter()
  const [daftar, setDaftar] = useState<ItemHargaSupplier[] | null>(null)
  const [pilih, setPilih] = useState<Set<string>>(new Set())
  const [mode, setMode] = useState<'semua' | 'pilih'>('semua')
  const [persen, setPersen] = useState('5')
  const [ikutUtama, setIkutUtama] = useState(true)
  const [catatan, setCatatan] = useState('')
  const [q, setQ] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)

  useEffect(() => {
    daftarHargaSupplier(supplier.id).then((d) => setDaftar(d))
  }, [supplier.id])

  const p = Number(persen.replace(',', '.'))
  const sasaran = useMemo(() => (daftar ?? []).filter((d) => mode === 'semua' || pilih.has(d.material_id)), [daftar, mode, pilih])
  const tampil = (daftar ?? []).filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase()))

  async function terapkan() {
    if (!Number.isFinite(p) || p === 0) return setMsg({ ok: false, t: 'Isi persen kenaikan, mis. 5 (atau -3 untuk turun).' })
    if (!sasaran.length) return setMsg({ ok: false, t: 'Pilih minimal satu material.' })
    if (!confirm(`${p > 0 ? 'Naikkan' : 'Turunkan'} ${sasaran.length} harga material ${supplier.name} sebesar ${Math.abs(p)}%?`)) return
    setSibuk(true)
    const r = await naikkanHargaSupplier({ supplierId: supplier.id, persen: p, materialIds: sasaran.map((s) => s.material_id), ikutUtama, catatan: catatan.trim() || null })
    setSibuk(false)
    if (!r.ok) return setMsg({ ok: false, t: r.error })
    setMsg({ ok: true, t: r.pesan ?? 'Tersimpan.' })
    setDaftar(await daftarHargaSupplier(supplier.id))
    router.refresh()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onClick={onTutup}>
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-lg font-semibold text-slate-900"><TrendingUp size={18} className="text-brand-600" /> Kenaikan harga — {supplier.name}</p>
            <p className="text-sm text-slate-500">Toko mengabarkan harga naik? Masukkan persennya. Riwayat harga lama tetap tersimpan.</p>
          </div>
          <button onClick={onTutup} className="rounded-full p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="space-y-3 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-xs text-slate-500">Kenaikan (%)</span>
              <div className="mt-1 flex items-center gap-1">
                <input value={persen} onChange={(e) => setPersen(e.target.value)} inputMode="decimal" className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-right text-lg font-semibold" />
                <span className="text-lg text-slate-500">%</span>
              </div>
            </label>
            <div className="flex rounded-lg border border-slate-300 p-0.5 text-sm">
              <button onClick={() => setMode('semua')} className={`rounded-md px-3 py-1.5 ${mode === 'semua' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Semua material ({daftar?.length ?? 0})</button>
              <button onClick={() => setMode('pilih')} className={`rounded-md px-3 py-1.5 ${mode === 'pilih' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Pilih beberapa ({pilih.size})</button>
            </div>
            <label className="block min-w-[180px] flex-1">
              <span className="text-xs text-slate-500">Catatan (opsional)</span>
              <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="mis. info sales 12 Des, semen naik" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="flex items-start gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={ikutUtama} onChange={(e) => setIkutUtama(e.target.checked)} className="mt-0.5" />
            Ikut naikkan harga utama material bila toko ini supplier utamanya (harga yang dipakai RAB/HPP). Proyek yang sudah dicek HPP-nya akan ditandai &ldquo;berubah&rdquo;.
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {daftar === null ? (
            <p className="flex items-center gap-2 text-sm text-slate-400"><Loader2 size={14} className="animate-spin" /> Memuat…</p>
          ) : daftar.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada material berharga dari toko ini. Tag supplier di menu Material atau impor hasil survei toko dulu.</p>
          ) : (
            <>
              <label className="relative mb-2 block max-w-xs">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari material…" className="w-full rounded-lg border border-slate-300 py-1.5 pl-7 pr-2 text-sm" />
              </label>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-400"><tr>{mode === 'pilih' && <th className="w-8" />}<th>Material</th><th className="text-right">Harga sekarang</th><th className="text-right">Jadi</th></tr></thead>
                <tbody>
                  {tampil.map((d) => {
                    const kena = mode === 'semua' || pilih.has(d.material_id)
                    return (
                      <tr key={d.material_id} className="border-t border-slate-100">
                        {mode === 'pilih' && (
                          <td className="py-1.5"><input type="checkbox" checked={pilih.has(d.material_id)} onChange={(e) => setPilih((s) => { const n = new Set(s); if (e.target.checked) n.add(d.material_id); else n.delete(d.material_id); return n })} /></td>
                        )}
                        <td className="py-1.5">{d.name} <span className="text-xs text-slate-400">/{d.unit}</span>{d.utama && <span className="ml-1.5 rounded bg-slate-100 px-1.5 text-[10px] text-slate-600">supplier utama</span>}{d.merk && <span className="ml-1 text-[10px] text-slate-400">{d.merk}</span>}</td>
                        <td className="py-1.5 text-right">{rp(d.harga)}</td>
                        <td className={`py-1.5 text-right font-medium ${kena && Number.isFinite(p) && p ? (p > 0 ? 'text-red-600' : 'text-emerald-700') : 'text-slate-300'}`}>{kena && Number.isFinite(p) && p ? rp(bulatkan(d.harga * (1 + p / 100))) : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          {msg && <p className={`mr-auto text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.t}</p>}
          <button onClick={onTutup} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">Tutup</button>
          <button onClick={terapkan} disabled={sibuk || !daftar?.length} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {sibuk ? <Loader2 size={15} className="animate-spin" /> : <TrendingUp size={15} />} Terapkan ke {sasaran.length} material
          </button>
        </div>
      </div>
    </div>
  )
}
