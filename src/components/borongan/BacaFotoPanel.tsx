'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Check, ImageIcon, Loader2, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { kompresGambar, uploadToBucket } from '@/lib/upload-client'
import { ringkasHasilFoto, type HasilFotoBorongan } from '@/lib/borongan-foto'
import { imporHasilFoto, simpanFotoLembar } from '@/app/(dashboard)/projects/[id]/borongan/actions'
import { rp, tombolGelap, tombolTerang } from '@/components/harga/ui'

const fmt = (n: number | null, d = 2) => (n == null ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: d }))

/**
 * Foto kertas hitungan tukang: unggah (otomatis tersimpan) → "Baca dengan AI" → pratinjau →
 * masukkan ke lembar. Foto tetap disimpan sebagai bukti asli.
 */
export default function BacaFotoPanel({ projectId, sheetId, foto, adaBaris }: { projectId: string; sheetId: string; foto: string[]; adaBaris: boolean }) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [daftar, setDaftar] = useState<string[]>(foto)
  const [pilih, setPilih] = useState<Set<string>>(new Set(foto))
  const [unggah, setUnggah] = useState(false)
  const [baca, setBaca] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lihat, setLihat] = useState<string | null>(null)
  const [hasil, setHasil] = useState<{ h: HasilFotoBorongan; model: string } | null>(null)
  const [petunjuk, setPetunjuk] = useState('')

  async function simpan(urls: string[]) {
    setDaftar(urls)
    const r = await simpanFotoLembar(projectId, sheetId, urls)
    if (!r.ok) setErr(r.error ?? 'Foto gagal disimpan')
    router.refresh()
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setUnggah(true)
    setErr(null)
    const baru: string[] = []
    for (const f of Array.from(files)) {
      try {
        const kecil = await kompresGambar(f)
        baru.push(await uploadToBucket('project-photos', kecil, 'jpg'))
      } catch (e) {
        setErr('Unggah gagal: ' + (e instanceof Error ? e.message : 'tidak diketahui'))
      }
    }
    if (baru.length) {
      await simpan([...daftar, ...baru])
      setPilih((p) => new Set([...p, ...baru]))
    }
    setUnggah(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function bacaAi() {
    const urls = daftar.filter((u) => pilih.has(u))
    if (!urls.length) return setErr('Centang foto yang mau dibaca.')
    setBaca(true)
    setErr(null)
    try {
      const r = await fetch('/api/ai/borongan-foto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls, petunjuk }) })
      const j = await r.json().catch(() => ({ error: `Server ${r.status}` }))
      if (!r.ok) throw new Error(j.error ?? 'Gagal membaca foto')
      setHasil({ h: j.hasil, model: j.model })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal membaca foto')
    } finally {
      setBaca(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <ImageIcon size={14} /> Foto kertas hitungan tukang ({daftar.length})
        </p>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={unggah} className={tombolTerang}>
            {unggah ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {unggah ? 'Mengunggah…' : 'Tambah foto'}
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
        </div>
      </div>

      {daftar.length > 0 ? (
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
          {daftar.map((u) => (
            <div key={u} className={`group relative aspect-[3/4] overflow-hidden rounded-xl border-2 ${pilih.has(u) ? 'border-brand-500' : 'border-transparent'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" onClick={() => setLihat(u)} className="h-full w-full cursor-zoom-in object-cover" />
              <label className="absolute left-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-white/90 shadow">
                <input
                  type="checkbox"
                  checked={pilih.has(u)}
                  onChange={(e) => setPilih((p) => { const n = new Set(p); if (e.target.checked) n.add(u); else n.delete(u); return n })}
                />
              </label>
              <button
                type="button"
                title="Hapus foto"
                onClick={() => { if (confirm('Hapus foto ini dari lembar?')) simpan(daftar.filter((x) => x !== u)) }}
                className="absolute right-1 top-1 rounded-md bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => fileRef.current?.click()} className="mt-2 flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-slate-300 bg-white/60 p-6 text-sm text-slate-500 hover:border-brand-400">
          <Upload size={20} /> Foto kertas tukang di sini — tersimpan otomatis
        </button>
      )}

      {daftar.length > 0 && (
        <div className="mt-3 rounded-2xl bg-gradient-to-br from-brand-50 to-white p-3 ring-1 ring-brand-200">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-700">
            <Sparkles size={14} /> Baca otomatis dengan AI
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">AI menyalin zona, uraian, volume, harga & jumlah tulisan tukang. Hasilnya tampil dulu untuk dicek sebelum masuk lembar.</p>
          <input value={petunjuk} onChange={(e) => setPetunjuk(e.target.value)} placeholder="Petunjuk opsional, mis. 'halaman 2 lanjutan zona C'" className="mt-2 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-xs" />
          <button type="button" onClick={bacaAi} disabled={baca || !pilih.size} className={`${tombolGelap} mt-2`}>
            {baca ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {baca ? 'Membaca kertas… (±20–60 detik)' : `Baca ${pilih.size} foto terpilih`}
          </button>
        </div>
      )}
      {err && <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-red-50 p-2 text-xs text-red-700"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}
      <p className="mt-1 text-[11px] text-slate-400">Foto jadi bukti asli: kalau angka di layar dipertanyakan, kertasnya bisa dibuka di sini.</p>

      {lihat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" onClick={() => setLihat(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lihat} alt="" className="max-h-[92vh] max-w-full rounded-2xl" />
        </div>
      )}
      {hasil && <PratinjauHasil projectId={projectId} sheetId={sheetId} hasil={hasil.h} model={hasil.model} adaBaris={adaBaris} onClose={() => setHasil(null)} onSelesai={() => { setHasil(null); router.refresh() }} />}
    </div>
  )
}

function PratinjauHasil({ projectId, sheetId, hasil, model, adaBaris, onClose, onSelesai }: { projectId: string; sheetId: string; hasil: HasilFotoBorongan; model: string; adaBaris: boolean; onClose: () => void; onSelesai: () => void }) {
  const [h, setH] = useState(hasil)
  const [mode, setMode] = useState<'tambah' | 'ganti'>(adaBaris ? 'tambah' : 'ganti')
  const [kirim, setKirim] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const r = ringkasHasilFoto(h)
  const ubahItem = (zi: number, ii: number, patch: Partial<HasilFotoBorongan['zona'][number]['items'][number]>) =>
    setH((x) => ({ ...x, zona: x.zona.map((z, a) => (a !== zi ? z : { ...z, items: z.items.map((it, b) => (b !== ii ? it : { ...it, ...patch })) })) }))
  const hapusZona = (zi: number) => setH((x) => ({ ...x, zona: x.zona.filter((_, a) => a !== zi) }))
  const hapusItem = (zi: number, ii: number) => setH((x) => ({ ...x, zona: x.zona.map((z, a) => (a !== zi ? z : { ...z, items: z.items.filter((_, b) => b !== ii) })).filter((z) => z.items.length) }))

  async function masukkan() {
    setKirim(true)
    setErr(null)
    const res = await imporHasilFoto(projectId, sheetId, h, mode)
    setKirim(false)
    if (!res.ok) return setErr(res.error)
    onSelesai()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[28px] bg-[#f7f6f2] shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 bg-white px-5 py-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">Hasil baca foto — cek dulu</p>
            <p className="text-sm text-slate-500">
              {r.zona} zona · {r.baris} baris · hitungan {rp(r.hitung)}
              {h.total_tulisan != null && <> · tulisan tukang {rp(h.total_tulisan)}</>} · <span className="text-slate-400">{model}</span>
            </p>
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Tutup"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {h.catatan && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Catatan AI: {h.catatan}</p>}
          {h.zona.map((z, zi) => (
            <div key={zi} className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5">
              <div className="flex items-center justify-between gap-2 bg-slate-900 px-4 py-2 text-white">
                <p className="text-sm font-semibold">{z.kode}{z.nama ? ` · ${z.nama}` : ''}{z.lantai ? ` · ${z.lantai}` : ''}</p>
                <div className="flex items-center gap-3 text-xs">
                  {z.total_tulisan != null && <span className="text-white/70">subtotal tulisan {rp(z.total_tulisan)}</span>}
                  <button onClick={() => hapusZona(zi)} className="text-white/60 hover:text-white"><Trash2 size={14} /></button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-xs">
                  <thead className="bg-slate-50 text-left text-slate-500">
                    <tr><th className="px-3 py-2">Uraian</th><th className="px-2 py-2 text-right">Volume</th><th className="px-2 py-2">Sat</th><th className="px-2 py-2 text-right">Harga upah</th><th className="px-2 py-2 text-right">Tulisan</th><th className="px-2 py-2 text-right">Hitung app</th><th /></tr>
                  </thead>
                  <tbody>
                    {z.items.map((it, ii) => {
                      const hit = it.harga_upah == null ? null : Math.round(it.volume * it.harga_upah)
                      const beda = hit != null && it.total_tulisan != null && Math.abs(hit - it.total_tulisan) > 1000
                      return (
                        <tr key={ii} className={`border-t border-slate-100 ${it.dicoret ? 'text-slate-400 line-through' : ''}`}>
                          <td className="px-3 py-1.5"><input value={it.uraian} onChange={(e) => ubahItem(zi, ii, { uraian: e.target.value })} className="w-full rounded border border-transparent px-1 py-0.5 hover:border-slate-200" />{it.catatan && <span className="block px-1 text-[10px] text-amber-600">{it.catatan}</span>}</td>
                          <td className="px-2 py-1.5 text-right"><input value={String(it.volume)} onChange={(e) => ubahItem(zi, ii, { volume: Number(e.target.value.replace(',', '.')) || 0 })} className="w-20 rounded border border-slate-200 px-1 py-0.5 text-right" /></td>
                          <td className="px-2 py-1.5"><input value={it.satuan} onChange={(e) => ubahItem(zi, ii, { satuan: e.target.value })} className="w-14 rounded border border-slate-200 px-1 py-0.5" /></td>
                          <td className="px-2 py-1.5 text-right"><input value={it.harga_upah == null ? '' : String(it.harga_upah)} onChange={(e) => ubahItem(zi, ii, { harga_upah: e.target.value ? Number(e.target.value.replace(/\./g, '')) || 0 : null })} className="w-24 rounded border border-slate-200 px-1 py-0.5 text-right" /></td>
                          <td className="px-2 py-1.5 text-right">{fmt(it.total_tulisan, 0)}</td>
                          <td className={`px-2 py-1.5 text-right ${beda ? 'font-semibold text-red-600' : ''}`}>{fmt(hit, 0)}</td>
                          <td className="px-2 py-1.5"><button onClick={() => hapusItem(zi, ii)} className="text-slate-300 hover:text-red-500"><X size={13} /></button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/5 bg-white px-5 py-3">
          <div className="flex gap-1 rounded-full bg-slate-900/5 p-1 text-xs font-semibold">
            {([['tambah', 'Tambahkan ke lembar'], ['ganti', 'Ganti baris lama (yang belum terbit)']] as const).map(([v, t]) => (
              <button key={v} onClick={() => setMode(v)} className={`rounded-full px-3 py-1.5 ${mode === v ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>{t}</button>
            ))}
          </div>
          {err && <p className="text-xs text-red-600">{err}</p>}
          <button onClick={masukkan} disabled={kirim || !r.baris} className={tombolGelap}>
            {kirim ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Masukkan {r.baris} baris
          </button>
        </div>
      </div>
    </div>
  )
}
