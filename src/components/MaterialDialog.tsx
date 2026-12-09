'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Crown, ExternalLink, History, Loader2, RotateCcw, Store, Trash2, X } from 'lucide-react'
import type { Material, MaterialKind, Supplier } from '@/types/database'
import {
  detailMaterial,
  hapusTagSupplier,
  jadikanUtama,
  kembalikanKeBawaan,
  simpanMaterial,
  simpanTagSupplier,
  type RiwayatHarga,
  type TagSupplier,
} from '@/app/(dashboard)/materials/actions'
import { JENIS_HITUNG, KATEGORI_MATERIAL, SATUAN_UMUM, labelKategori } from '@/lib/material-konstanta'
import PhotoUploadInput from '@/components/PhotoUploadInput'

const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const lbl = 'text-xs font-medium text-slate-600'
const rp = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
const tgl = (s: string) => new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })

type Tab = 'data' | 'supplier' | 'riwayat'

export default function MaterialDialog({
  material,
  milik,
  suppliers,
  kategoriLain,
  onTutup,
  onTersimpan,
}: {
  material: Material | null
  milik: boolean
  suppliers: Supplier[]
  kategoriLain: string[]
  onTutup: () => void
  onTersimpan: (pesan: string) => void
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('data')
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [kind, setKind] = useState<MaterialKind>(material?.kind ?? 'bulk')
  const [katBaru, setKatBaru] = useState(false)
  const [detail, setDetail] = useState<{ tag: TagSupplier[]; riwayat: RiwayatHarga[] } | null>(null)

  const daftarKategori = useMemo(() => [...new Set([...Object.keys(KATEGORI_MATERIAL), ...kategoriLain])], [kategoriLain])
  const namaSupplier = useMemo(() => new Map(suppliers.map((s) => [s.id, s.name])), [suppliers])

  const muatDetail = () => material && detailMaterial(material.id).then(setDetail)
  useEffect(() => {
    if (material) detailMaterial(material.id).then(setDetail)
  }, [material])

  const kirim = (fd: FormData) =>
    start(async () => {
      const r = await simpanMaterial(fd)
      if (!r.ok) return setErr(r.error)
      onTersimpan(r.catatan ?? (material ? 'Material diperbarui.' : 'Material ditambahkan.'))
      router.refresh()
      onTutup()
    })

  const reset = () => {
    if (!material || !confirm('Buang semua penyesuaian Anda dan kembali ke data bawaan?')) return
    start(async () => {
      const r = await kembalikanKeBawaan(material.id)
      if (!r.ok) return setErr(r.error)
      onTersimpan('Material dikembalikan ke data bawaan.')
      router.refresh()
      onTutup()
    })
  }

  const m = material
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onClick={onTutup}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pb-3 pt-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{m ? m.name : 'Tambah material'}</h3>
            {m && (
              <p className="text-xs text-slate-500">
                {labelKategori(m.category)} · {milik ? 'buatan Anda' : m.disesuaikan ? 'bawaan, sudah Anda sesuaikan' : 'material bawaan — perubahan disimpan sebagai penyesuaian Anda'}
              </p>
            )}
          </div>
          <button onClick={onTutup} aria-label="Tutup" className="rounded-full p-1.5 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        {m && (
          <div className="flex gap-1 border-b border-slate-100 px-5 pt-2 text-sm">
            {(
              [
                ['data', 'Data material'],
                ['supplier', `Supplier & harga${detail ? ` (${detail.tag.length})` : ''}`],
                ['riwayat', 'Riwayat harga'],
              ] as [Tab, string][]
            ).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 ${tab === k ? 'border-brand-500 font-semibold text-slate-900' : 'border-transparent text-slate-500'}`}>
                {l}
              </button>
            ))}
          </div>
        )}

        <div className="overflow-y-auto px-5 py-4">
          {tab === 'data' && (
            <form id="form-material" action={kirim} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              {m && <input type="hidden" name="id" value={m.id} />}
              <label className="block sm:col-span-4">
                <span className={lbl}>Nama material *</span>
                <input name="name" required defaultValue={m?.name} className={`${input} mt-1`} placeholder="mis. Semen Portland 50 kg" />
              </label>
              <label className="block sm:col-span-2">
                <span className={lbl}>Kode</span>
                <input name="code" defaultValue={m?.code ?? ''} className={`${input} mt-1`} />
              </label>

              <label className="block sm:col-span-3">
                <span className={lbl}>Kategori</span>
                {katBaru ? (
                  <div className="mt-1 flex gap-2">
                    <input name="category_baru" autoFocus className={input} placeholder="Nama kategori baru" />
                    <button type="button" onClick={() => setKatBaru(false)} className="text-xs text-slate-500 underline">
                      daftar
                    </button>
                  </div>
                ) : (
                  <select
                    name="category"
                    defaultValue={m?.category ?? 'lainnya'}
                    onChange={(e) => e.target.value === '__baru' && setKatBaru(true)}
                    className={`${input} mt-1`}
                  >
                    {daftarKategori.map((k) => (
                      <option key={k} value={k}>
                        {labelKategori(k)}
                      </option>
                    ))}
                    <option value="__baru">+ Kategori lain…</option>
                  </select>
                )}
              </label>
              <label className="block sm:col-span-3">
                <span className={lbl}>Cara hitung kebutuhan</span>
                <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as MaterialKind)} className={`${input} mt-1`}>
                  {Object.entries(JENIS_HITUNG).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className={lbl}>Merk</span>
                <input name="brand" defaultValue={m?.brand ?? ''} className={`${input} mt-1`} placeholder="mis. Tiga Roda" />
              </label>
              <label className="block sm:col-span-4">
                <span className={lbl}>Spesifikasi / tipe</span>
                <input name="specification" defaultValue={m?.specification ?? ''} className={`${input} mt-1`} placeholder="mis. PCC 50 kg SNI 7064" />
              </label>

              <label className="block sm:col-span-2">
                <span className={lbl}>Satuan *</span>
                <input name="unit" required list="satuan-umum" defaultValue={m?.unit ?? ''} className={`${input} mt-1`} placeholder="sak / kg / m3" />
                <datalist id="satuan-umum">
                  {SATUAN_UMUM.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>
              <label className="block sm:col-span-2">
                <span className={lbl}>Harga per satuan *</span>
                <input name="price" type="number" step="any" required defaultValue={m ? Number(m.price) : ''} className={`${input} mt-1`} />
              </label>
              <label className="block sm:col-span-1">
                <span className={lbl}>Waste %</span>
                <input name="waste_pct" type="number" step="0.1" defaultValue={m ? Number(m.waste_pct) : 0} className={`${input} mt-1`} />
              </label>
              <label className="block sm:col-span-1">
                <span className={lbl}>TKDN %</span>
                <input name="tkdn_percent" type="number" step="0.1" min={0} max={100} defaultValue={m ? Number(m.tkdn_percent) : 0} className={`${input} mt-1`} />
              </label>

              {kind === 'linear' && (
                <>
                  <Angka name="length_mm" label="Panjang batang (mm)" v={m?.length_mm} ph="12000" />
                  <Angka name="diameter_mm" label="Diameter (mm)" v={m?.diameter_mm} />
                  <Angka name="thickness_mm" label="Tebal (mm)" v={m?.thickness_mm} />
                </>
              )}
              {kind === 'sheet' && (
                <>
                  <Angka name="sheet_width_mm" label="Lebar lembar (mm)" v={m?.sheet_width_mm} ph="1220" />
                  <Angka name="sheet_height_mm" label="Panjang lembar (mm)" v={m?.sheet_height_mm} ph="2440" />
                  <Angka name="thickness_mm" label="Tebal (mm)" v={m?.thickness_mm} ph="9" />
                </>
              )}
              {kind === 'coverage' && <Angka name="coverage_per_unit" label="Daya sebar (m² / satuan)" v={m?.coverage_per_unit} />}
              {kind === 'count' && <Angka name="consumption_per_m2" label="Kebutuhan per m²" v={m?.consumption_per_m2} ph="70" />}
              <Angka name="minimum_stock" label="Stok minimum gudang" v={m?.minimum_stock} ph="0" />

              <label className="block sm:col-span-3">
                <span className={lbl}>Supplier utama</span>
                <select name="supplier_id" defaultValue={m?.supplier_id ?? ''} className={`${input} mt-1`}>
                  <option value="">— belum ada —</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.city ? ` · ${s.city}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-3">
                <span className={lbl}>Link pembelian</span>
                <input name="purchase_url" type="url" defaultValue={m?.purchase_url ?? ''} className={`${input} mt-1`} placeholder="https://…" />
              </label>
              <label className="block sm:col-span-6">
                <span className={lbl}>Alias (pisahkan koma) — membantu pencocokan AHSP & Purchasing</span>
                <input name="aliases" defaultValue={(m?.aliases ?? []).join(', ')} className={`${input} mt-1`} placeholder="mis. PC, semen abu" />
              </label>
              <PhotoUploadInput name="image_url" bucket="material-images" label="Foto material" defaultUrl={m?.image_url} className="sm:col-span-6" />
            </form>
          )}

          {tab === 'supplier' && m && (
            <TabSupplier material={m} detail={detail} suppliers={suppliers} namaSupplier={namaSupplier} onBerubah={() => (muatDetail(), router.refresh())} />
          )}

          {tab === 'riwayat' && (
            <div>
              {!detail ? (
                <Loader2 className="animate-spin text-slate-400" />
              ) : detail.riwayat.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada perubahan harga tercatat. Riwayat mulai tercatat sejak fitur ini aktif.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-slate-400">
                    <tr>
                      <th className="py-1.5 font-medium">Tanggal</th>
                      <th className="py-1.5 text-right font-medium">Dari</th>
                      <th className="py-1.5 text-right font-medium">Menjadi</th>
                      <th className="py-1.5 font-medium">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.riwayat.map((r) => {
                      const naik = r.harga_lama !== null && r.harga_baru > r.harga_lama
                      return (
                        <tr key={r.id}>
                          <td className="py-1.5 text-slate-600">{tgl(r.dicatat_at)}</td>
                          <td className="py-1.5 text-right text-slate-500">{r.harga_lama === null ? '-' : rp(r.harga_lama)}</td>
                          <td className={`py-1.5 text-right font-medium ${r.harga_lama === null ? 'text-slate-900' : naik ? 'text-red-600' : 'text-emerald-700'}`}>{rp(r.harga_baru)}</td>
                          <td className="py-1.5 text-xs text-slate-500">
                            {r.sumber}
                            {r.supplier_id && namaSupplier.get(r.supplier_id) ? ` · ${namaSupplier.get(r.supplier_id)}` : ''}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {err && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        </div>

        {tab === 'data' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
            {m && !milik && m.disesuaikan ? (
              <button type="button" onClick={reset} disabled={pending} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:underline">
                <RotateCcw size={14} /> Kembalikan ke data bawaan
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onTutup} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
                Batal
              </button>
              <button form="form-material" disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
                {pending && <Loader2 size={14} className="animate-spin" />} Simpan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Angka({ name, label, v, ph }: { name: string; label: string; v?: number | null; ph?: string }) {
  return (
    <label className="block sm:col-span-2">
      <span className={lbl}>{label}</span>
      <input name={name} type="number" step="any" defaultValue={v ?? ''} placeholder={ph} className={`${input} mt-1`} />
    </label>
  )
}

function TabSupplier({
  material,
  detail,
  suppliers,
  namaSupplier,
  onBerubah,
}: {
  material: Material
  detail: { tag: TagSupplier[] } | null
  suppliers: Supplier[]
  namaSupplier: Map<string, string>
  onBerubah: () => void
}) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [baru, setBaru] = useState({ supplier_id: '', harga: '', catatan: '' })

  const jalankan = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn()
      if (!r.ok) setErr(r.error ?? 'Gagal')
      else {
        setErr(null)
        onBerubah()
      }
    })

  if (!detail) return <Loader2 className="animate-spin text-slate-400" />
  const termurah = detail.tag.filter((t) => t.harga !== null).sort((a, b) => a.harga! - b.harga!)[0]
  const sudah = new Set(detail.tag.map((t) => t.supplier_id))

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Catat harga <b>{material.name}</b> per {material.unit} dari beberapa toko. Yang termurah ditandai; tekan mahkota untuk menjadikannya harga & supplier utama.
        Harga utama saat ini: <b>{rp(Number(material.price))}</b>
        {material.supplier_id && namaSupplier.get(material.supplier_id) ? ` dari ${namaSupplier.get(material.supplier_id)}` : ''}.
      </p>

      {detail.tag.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-400">
            <tr>
              <th className="py-1.5 font-medium">Supplier</th>
              <th className="py-1.5 text-right font-medium">Harga / {material.unit}</th>
              <th className="py-1.5 font-medium">Catatan</th>
              <th className="py-1.5"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {detail.tag.map((t) => {
              const utama = material.supplier_id === t.supplier_id && t.harga === Number(material.price)
              return (
                <tr key={t.id}>
                  <td className="py-2 text-slate-800">
                    <Store size={12} className="mr-1 inline text-slate-400" />
                    {namaSupplier.get(t.supplier_id) ?? 'supplier terhapus'}
                    {termurah?.id === t.id && <span className="ml-1 rounded-full bg-emerald-50 px-1.5 text-[10px] font-semibold text-emerald-700">termurah</span>}
                    {utama && <span className="ml-1 rounded-full bg-brand-50 px-1.5 text-[10px] font-semibold text-brand-700">utama</span>}
                  </td>
                  <td className="py-2 text-right font-medium text-slate-900">{t.harga === null ? '-' : rp(t.harga)}</td>
                  <td className="py-2 text-xs text-slate-500">
                    {t.catatan}
                    <div className="text-[10px] text-slate-400">diperbarui {tgl(t.diperbarui_at)}</div>
                  </td>
                  <td className="py-2">
                    <div className="flex justify-end gap-1">
                      {t.harga !== null && !utama && (
                        <button
                          title="Jadikan harga & supplier utama"
                          disabled={pending}
                          onClick={() => jalankan(() => jadikanUtama(material.id, t.supplier_id, t.harga!))}
                          className="rounded-md p-1.5 text-amber-600 hover:bg-amber-50"
                        >
                          <Crown size={14} />
                        </button>
                      )}
                      <button
                        title="Edit"
                        onClick={() => setBaru({ supplier_id: t.supplier_id, harga: t.harga === null ? '' : String(t.harga), catatan: t.catatan ?? '' })}
                        className="rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                      >
                        ubah
                      </button>
                      <button title="Hapus" disabled={pending} onClick={() => jalankan(() => hapusTagSupplier(t.id))} className="rounded-md p-1.5 text-slate-400 hover:text-red-600">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <div className="rounded-xl bg-slate-50 p-3">
        <p className="text-xs font-medium text-slate-700">{sudah.has(baru.supplier_id) ? 'Perbarui harga supplier' : 'Tambah supplier pembanding'}</p>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_140px_1fr_auto]">
          <select value={baru.supplier_id} onChange={(e) => setBaru({ ...baru, supplier_id: e.target.value })} className={input}>
            <option value="">— pilih supplier —</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input type="number" step="any" value={baru.harga} onChange={(e) => setBaru({ ...baru, harga: e.target.value })} placeholder={`Harga/${material.unit}`} className={input} />
          <input value={baru.catatan} onChange={(e) => setBaru({ ...baru, catatan: e.target.value })} placeholder="Catatan (min. order, ongkir…)" className={input} />
          <button
            disabled={pending || !baru.supplier_id}
            onClick={() =>
              jalankan(async () => {
                const r = await simpanTagSupplier(material.id, baru.supplier_id, baru.harga === '' ? null : Number(baru.harga), baru.catatan)
                if (r.ok) setBaru({ supplier_id: '', harga: '', catatan: '' })
                return r
              })
            }
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Simpan
          </button>
        </div>
        {suppliers.length === 0 && (
          <p className="mt-2 text-xs text-slate-500">
            Belum ada supplier.{' '}
            <a href="/suppliers" className="inline-flex items-center gap-0.5 text-blue-700 underline">
              Tambah di Database Supplier <ExternalLink size={10} />
            </a>
          </p>
        )}
      </div>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <p className="flex items-center gap-1 text-[11px] text-slate-400">
        <History size={11} /> Setiap perubahan harga supplier ikut tercatat di Riwayat harga.
      </p>
    </div>
  )
}
