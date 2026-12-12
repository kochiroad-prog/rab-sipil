'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Camera, Check, Loader2, Search, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { kompresGambar, uploadToBucket } from '@/lib/upload-client'
import type { HasilSurvei, TokoSurvei } from '@/lib/survei-toko'
import { JENIS_SUPPLIER } from '@/lib/supplier-konstanta'
import {
  cariMaterialSurvei,
  cariSupplierSerupa,
  cocokkanMaterial,
  simpanHasilSurvei,
  type KandidatMaterial,
} from '@/app/(dashboard)/suppliers/survei-actions'

const inp = 'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900'
const rp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`

type Baris = HasilSurvei['items'][number] & { kandidat: KandidatMaterial[]; pilih: KandidatMaterial | null; simpan: boolean; utama: boolean }

/** Foto formulir survei toko → AI membaca → cek → masuk database Supplier + harga material. */
export default function SurveiTokoModal({ onTutup }: { onTutup: () => void }) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [foto, setFoto] = useState<string[]>([])
  const [sibuk, setSibuk] = useState<'' | 'unggah' | 'baca' | 'simpan'>('')
  const [err, setErr] = useState<string | null>(null)
  const [toko, setToko] = useState<TokoSurvei | null>(null)
  const [ketentuan, setKetentuan] = useState<HasilSurvei['ketentuan'] | null>(null)
  const [baris, setBaris] = useState<Baris[]>([])
  const [serupa, setSerupa] = useState<{ id: string; name: string; city: string | null; phone: string | null }[]>([])
  const [tujuan, setTujuan] = useState<string>('baru')
  const [model, setModel] = useState<string | null>(null)
  const [catatanAi, setCatatanAi] = useState('')
  const [selesai, setSelesai] = useState<string | null>(null)

  async function unggah(files: FileList | null) {
    if (!files?.length) return
    setSibuk('unggah')
    setErr(null)
    try {
      const baru: string[] = []
      for (const f of Array.from(files)) baru.push(await uploadToBucket('project-photos', await kompresGambar(f), 'jpg'))
      setFoto((x) => [...x, ...baru])
    } catch (e) {
      setErr('Unggah gagal: ' + (e instanceof Error ? e.message : ''))
    } finally {
      setSibuk('')
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function baca() {
    setSibuk('baca')
    setErr(null)
    try {
      const r = await fetch('/api/ai/survei-toko', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls: foto }) })
      const j = await r.json().catch(() => ({ error: `Server ${r.status}` }))
      if (!r.ok) throw new Error(j.error)
      const h = j.hasil as HasilSurvei
      const [kand, mirip] = await Promise.all([cocokkanMaterial(h.items.map((i) => i.material)), cariSupplierSerupa(h.toko.name, h.toko.phone)])
      setToko(h.toko)
      setKetentuan(h.ketentuan)
      setCatatanAi(h.catatan)
      setModel(j.model)
      setSerupa(mirip)
      setTujuan(mirip[0]?.id ?? 'baru')
      setBaris(h.items.map((i, k) => ({ ...i, kandidat: kand[k], pilih: kand[k][0] && kand[k][0].skor >= 0.55 ? kand[k][0] : null, simpan: !!i.harga, utama: false })))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal membaca')
    } finally {
      setSibuk('')
    }
  }

  async function simpan() {
    if (!toko || !ketentuan) return
    setSibuk('simpan')
    setErr(null)
    const r = await simpanHasilSurvei({
      supplierId: tujuan === 'baru' ? null : tujuan,
      toko,
      ketentuan,
      fotoUrls: foto,
      model,
      items: baris
        .filter((b) => b.simpan && b.pilih && b.harga)
        .map((b) => ({ material_id: b.pilih!.id, harga: b.harga!, merk: b.merk_tersedia ?? b.merk_diminta, satuan_jual: b.satuan_jual, keterangan: b.keterangan, jadikan_utama: b.utama })),
    })
    setSibuk('')
    if (!r.ok) return setErr(r.error)
    setSelesai(r.pesan ?? 'Tersimpan.')
    router.refresh()
  }

  const ubah = (i: number, patch: Partial<Baris>) => setBaris((x) => x.map((b, k) => (k === i ? { ...b, ...patch } : b)))
  const siap = baris.filter((b) => b.simpan && b.pilih && b.harga).length
  const setT = (patch: Partial<TokoSurvei>) => setToko((t) => (t ? { ...t, ...patch } : t))

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onClick={onTutup}>
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-[#f7f6f2] shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 bg-white px-5 py-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">Impor hasil survei toko dari foto</p>
            <p className="text-sm text-slate-500">Foto formulir &ldquo;Permohonan Penawaran Harga&rdquo; yang sudah diisi toko (atau nota/daftar harga toko). AI membaca, Anda cek, lalu masuk ke Supplier &amp; harga material.</p>
          </div>
          <button onClick={onTutup} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Tutup"><X size={18} /></button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {selesai ? (
            <div className="rounded-2xl bg-emerald-50 p-6 text-center text-emerald-800 ring-1 ring-emerald-200">
              <Check className="mx-auto" />
              <p className="mt-2 font-semibold">{selesai}</p>
              <p className="mt-1 text-sm">Harga tampil di Material › detail material (pembanding per supplier) dan riwayat harga.</p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/5">
                <div className="flex flex-wrap items-center gap-2">
                  {foto.map((u) => (
                    <div key={u} className="group relative h-20 w-16 overflow-hidden rounded-lg border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="h-full w-full object-cover" />
                      <button onClick={() => setFoto((x) => x.filter((y) => y !== u))} className="absolute right-0.5 top-0.5 rounded bg-black/60 p-0.5 text-white opacity-0 group-hover:opacity-100"><Trash2 size={11} /></button>
                    </div>
                  ))}
                  <button onClick={() => fileRef.current?.click()} disabled={sibuk === 'unggah'} className="flex h-20 w-28 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-brand-400">
                    {sibuk === 'unggah' ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />} {foto.length ? 'Tambah halaman' : 'Foto / pilih file'}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => unggah(e.target.files)} />
                  <button onClick={baca} disabled={!foto.length || !!sibuk} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                    {sibuk === 'baca' ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {sibuk === 'baca' ? 'Membaca… (±30–60 dtk)' : toko ? 'Baca ulang' : 'Baca dengan AI'}
                  </button>
                </div>
              </div>

              {toko && ketentuan && (
                <>
                  {catatanAi && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Catatan AI: {catatanAi}</p>}
                  <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/5">
                    <p className="mb-2 text-sm font-semibold text-slate-800">Data toko</p>
                    <div className="mb-3 flex flex-wrap gap-2 text-xs">
                      <label className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 ring-1 ${tujuan === 'baru' ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white ring-slate-200'}`}>
                        <input type="radio" className="hidden" checked={tujuan === 'baru'} onChange={() => setTujuan('baru')} /> Simpan sebagai supplier baru
                      </label>
                      {serupa.map((s) => (
                        <label key={s.id} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 ring-1 ${tujuan === s.id ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white ring-slate-200'}`}>
                          <input type="radio" className="hidden" checked={tujuan === s.id} onChange={() => setTujuan(s.id)} /> Perbarui: {s.name}{s.city ? ` (${s.city})` : ''}
                        </label>
                      ))}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      <F l="Nama toko *"><input className={inp} value={toko.name} onChange={(e) => setT({ name: e.target.value })} /></F>
                      <F l="Jenis toko">
                        <input className={inp} list="jenis-toko" value={toko.supplier_type ?? ''} onChange={(e) => setT({ supplier_type: e.target.value || null })} />
                        <datalist id="jenis-toko">{JENIS_SUPPLIER.map((j) => <option key={j} value={j} />)}</datalist>
                      </F>
                      <F l="Kanal">
                        <select className={inp} value={toko.channel ?? ''} onChange={(e) => setT({ channel: (e.target.value || null) as TokoSurvei['channel'] })}>
                          <option value="">—</option><option value="offline">Offline (toko fisik)</option><option value="online">Online</option>
                        </select>
                      </F>
                      <F l="Nama kontak / sales"><input className={inp} value={toko.kontak_nama ?? ''} onChange={(e) => setT({ kontak_nama: e.target.value || null })} /></F>
                      <F l="No. WhatsApp"><input className={inp} value={toko.phone ?? ''} onChange={(e) => setT({ phone: e.target.value || null })} /></F>
                      <F l="Email"><input className={inp} value={toko.email ?? ''} onChange={(e) => setT({ email: e.target.value || null })} /></F>
                      <F l="Alamat" span><input className={inp} value={toko.address ?? ''} onChange={(e) => setT({ address: e.target.value || null })} /></F>
                      <F l="Kota"><input className={inp} value={toko.city ?? ''} onChange={(e) => setT({ city: e.target.value || null })} /></F>
                      <F l="Link Google Maps"><input className={inp} value={toko.maps_link ?? ''} onChange={(e) => setT({ maps_link: e.target.value || null })} /></F>
                      <F l="Link toko online"><input className={inp} value={toko.store_link ?? ''} onChange={(e) => setT({ store_link: e.target.value || null })} /></F>
                      <F l="Bank"><input className={inp} value={toko.bank_name ?? ''} onChange={(e) => setT({ bank_name: e.target.value || null })} /></F>
                      <F l="Nama pemilik rekening"><input className={inp} value={toko.account_name ?? ''} onChange={(e) => setT({ account_name: e.target.value || null })} /></F>
                      <F l="No. rekening"><input className={inp} value={toko.account_number ?? ''} onChange={(e) => setT({ account_number: e.target.value || null })} /></F>
                      <F l="Harga berlaku sampai"><input type="date" className={inp} value={ketentuan.berlaku_sampai ?? ''} onChange={(e) => setKetentuan({ ...ketentuan, berlaku_sampai: e.target.value || null })} /></F>
                      <F l="Termasuk PPN?">
                        <select className={inp} value={ketentuan.termasuk_ppn == null ? '' : ketentuan.termasuk_ppn ? 'ya' : 'tidak'} onChange={(e) => setKetentuan({ ...ketentuan, termasuk_ppn: e.target.value === '' ? null : e.target.value === 'ya' })}>
                          <option value="">—</option><option value="ya">Ya</option><option value="tidak">Tidak</option>
                        </select>
                      </F>
                      <F l="Ongkir / cara bayar"><input className={inp} value={[ketentuan.ongkir, ketentuan.cara_bayar].filter(Boolean).join(' · ')} readOnly /></F>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5">
                    <p className="border-b border-slate-100 px-4 py-2 text-sm font-semibold text-slate-800">Harga material ({baris.length} baris terbaca)</p>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[860px] text-xs">
                        <thead className="bg-slate-50 text-left text-slate-500">
                          <tr><th className="w-8 px-3 py-2">Simpan</th><th className="px-2">Tertulis di formulir</th><th className="px-2">Cocok ke material database</th><th className="px-2">Merk tersedia</th><th className="px-2 text-right">Harga</th><th className="px-2">Satuan jual</th><th className="px-2" title="Ganti harga utama material dengan harga toko ini">Jadi harga utama</th></tr>
                        </thead>
                        <tbody>
                          {baris.map((b, i) => (
                            <tr key={i} className="border-t border-slate-100 align-top">
                              <td className="px-3 py-2"><input type="checkbox" checked={b.simpan} onChange={(e) => ubah(i, { simpan: e.target.checked })} /></td>
                              <td className="px-2 py-2 text-slate-700">{b.material}{b.keterangan && <span className="block text-[10px] text-slate-400">{b.keterangan}</span>}</td>
                              <td className="px-2 py-2"><PilihMaterial b={b} onPilih={(m) => ubah(i, { pilih: m, simpan: !!m && !!b.harga })} /></td>
                              <td className="px-2 py-2"><input className={inp} value={b.merk_tersedia ?? ''} onChange={(e) => ubah(i, { merk_tersedia: e.target.value || null })} placeholder={b.merk_diminta ?? ''} /></td>
                              <td className="px-2 py-2"><input className={`${inp} text-right`} value={b.harga ?? ''} onChange={(e) => ubah(i, { harga: Number(e.target.value.replace(/\D/g, '')) || null })} />{b.pilih && b.harga ? <span className="block text-right text-[10px] text-slate-400">database {rp(b.pilih.price)}{b.pilih.price > 0 ? ` (${b.harga >= b.pilih.price ? '+' : ''}${(((b.harga - b.pilih.price) / b.pilih.price) * 100).toFixed(0)}%)` : ''}</span> : null}</td>
                              <td className="px-2 py-2"><input className={inp} value={b.satuan_jual ?? ''} onChange={(e) => ubah(i, { satuan_jual: e.target.value || null })} placeholder={b.pilih?.unit} /></td>
                              <td className="px-2 py-2 text-center"><input type="checkbox" checked={b.utama} onChange={(e) => ubah(i, { utama: e.target.checked })} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="px-4 py-2 text-[11px] text-slate-400">Harga selalu disimpan sebagai harga pembanding toko ini. Centang &ldquo;Jadi harga utama&rdquo; hanya bila harga ini mau dipakai untuk RAB/HPP. Periksa satuannya: harga per zak tidak sama dengan per kg.</p>
                  </div>
                </>
              )}
            </>
          )}
          {err && <p className="flex items-start gap-1.5 rounded-xl bg-red-50 p-3 text-sm text-red-700"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{err}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button onClick={onTutup} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">{selesai ? 'Tutup' : 'Batal'}</button>
          {toko && !selesai && (
            <button onClick={simpan} disabled={!!sibuk || !toko.name.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {sibuk === 'simpan' ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} Simpan toko + {siap} harga
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function F({ l, span, children }: { l: string; span?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block ${span ? 'sm:col-span-2' : ''}`}>
      <span className="text-[11px] font-medium text-slate-500">{l}</span>
      <div className="mt-0.5">{children}</div>
    </label>
  )
}

function PilihMaterial({ b, onPilih }: { b: Baris; onPilih: (m: KandidatMaterial | null) => void }) {
  const [cari, setCari] = useState(false)
  const [q, setQ] = useState('')
  const [hasil, setHasil] = useState<KandidatMaterial[]>([])
  if (cari)
    return (
      <div className="relative">
        <div className="flex items-center gap-1">
          <Search size={12} className="text-slate-400" />
          <input
            autoFocus
            className={inp}
            value={q}
            placeholder="Cari material…"
            onChange={async (e) => {
              setQ(e.target.value)
              setHasil(await cariMaterialSurvei(e.target.value))
            }}
          />
          <button onClick={() => setCari(false)} className="text-slate-400"><X size={13} /></button>
        </div>
        {hasil.length > 0 && (
          <div className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-lg bg-white shadow-xl ring-1 ring-slate-200">
            {hasil.map((m) => (
              <button key={m.id} onClick={() => { onPilih(m); setCari(false) }} className="block w-full px-2 py-1.5 text-left hover:bg-slate-50">{m.name} <span className="text-slate-400">· {m.unit}</span></button>
            ))}
          </div>
        )}
      </div>
    )
  return (
    <div className="space-y-1">
      <select
        className={`${inp} ${b.pilih ? '' : 'border-amber-300 bg-amber-50'}`}
        value={b.pilih?.id ?? ''}
        onChange={(e) => onPilih(b.kandidat.find((k) => k.id === e.target.value) ?? (b.pilih?.id === e.target.value ? b.pilih : null))}
      >
        <option value="">— belum dicocokkan —</option>
        {b.pilih && !b.kandidat.some((k) => k.id === b.pilih!.id) && <option value={b.pilih.id}>{b.pilih.name} · {b.pilih.unit}</option>}
        {b.kandidat.map((k) => <option key={k.id} value={k.id}>{k.name} · {k.unit} ({Math.round(k.skor * 100)}%)</option>)}
      </select>
      <button onClick={() => setCari(true)} className="text-[10px] font-semibold text-brand-600">cari material lain</button>
    </div>
  )
}
