'use client'

import InputAngka from '@/components/InputAngka'
import { Fragment, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronRight, Loader2, Search, Tag, Trash2, X } from 'lucide-react'
import type { BarisRincianMaterial } from '@/lib/rincian-material'
import {
  cariMaterialReferensi,
  hapusSpekMaterial,
  simpanSpekMaterial,
  type MaterialPilihan,
} from '@/app/(dashboard)/projects/[id]/harga/actions'
import { Panel, inputDasar, rp, tombolGelap, tombolTerang } from './ui'
import { KATEGORI_MATERIAL } from '@/lib/material-konstanta'
import UnduhPdf from '@/components/pdf/UnduhPdf'
import type { Perusahaan } from '@/lib/pdf-gostruc'
import { dokumenPermohonanHarga } from '@/lib/pdf-permohonan-harga'

const angka = (n: number, d = 2) => n.toLocaleString('id-ID', { maximumFractionDigits: d })

export default function RincianMaterialPanel({
  projectId,
  rincian,
  suppliers,
  kop,
  proyek,
  pemohon,
}: {
  projectId: string
  rincian: BarisRincianMaterial[]
  suppliers: { id: string; name: string }[]
  kop: Perusahaan
  proyek: { nama: string; lokasi: string | null }
  pemohon: { nama: string; kontak: string | null }
}) {
  const [denganQty, setDenganQty] = useState(true)
  const [q, setQ] = useState('')
  const [hanyaBelum, setHanyaBelum] = useState(false)
  const [buka, setBuka] = useState<string | null>(null)
  const [edit, setEdit] = useState<BarisRincianMaterial | null>(null)

  const tampil = useMemo(() => {
    const k = q.trim().toLowerCase()
    return rincian.filter(
      (r) =>
        (!hanyaBelum || !r.spek) &&
        (!k || `${r.nama} ${r.spek?.merk ?? ''} ${r.spek?.spesifikasi ?? ''}`.toLowerCase().includes(k)),
    )
  }, [rincian, q, hanyaBelum])

  const total = rincian.reduce(
    (a, r) => ({ ahsp: a.ahsp + r.biaya_ahsp, pakai: a.pakai + r.biaya_pakai, klien: a.klien + r.biaya_klien }),
    { ahsp: 0, pakai: 0, klien: 0 },
  )
  const selisih = total.pakai - total.ahsp
  const jmlSpek = rincian.filter((r) => r.spek).length
  const supplierNama = new Map(suppliers.map((s) => [s.id, s.name]))

  return (
    <Panel
      title="Rincian material & spesifikasi"
      subtitle="Angka Material di atas = komponen material AHSP tiap baris RAB × volume. Klik sebuah material untuk melihat baris RAB asalnya, lalu tetapkan merk, tipe, harga, atau koreksi jumlah kebutuhannya — semuanya langsung masuk HPP, penawaran, dan Purchasing, dan tercatat untuk cek cek HPP oleh PM."
      aksi={
        <div className="text-right text-xs text-slate-500">
          <div>
            {rincian.length} material · <b className="text-slate-800">{jmlSpek}</b> sudah berspesifikasi
          </div>
          {selisih !== 0 && (
            <div className={selisih > 0 ? 'text-amber-700' : 'text-emerald-700'}>
              spesifikasi {selisih > 0 ? 'menambah' : 'menghemat'} {rp(Math.abs(selisih))} dari harga AHSP
            </div>
          )}
        </div>
      }
    >
      {rincian.length === 0 ? (
        <p className="text-sm text-slate-500">
          Belum ada baris RAB yang memakai AHSP dengan komponen material. Item tanpa AHSP tidak punya rincian material.
        </p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="relative w-full max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari material / merk…" className={`${inputDasar} pl-8`} />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={hanyaBelum} onChange={(e) => setHanyaBelum(e.target.checked)} />
              Hanya yang belum berspesifikasi
            </label>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-600" title="Cantumkan jumlah kebutuhan supaya toko bisa memberi harga grosir">
                <input type="checkbox" checked={denganQty} onChange={(e) => setDenganQty(e.target.checked)} />
                Cantumkan jumlah
              </label>
              <UnduhPdf
                label={`PDF permohonan harga (${tampil.length})`}
                disabled={!tampil.length}
                dokumen={dokumenPermohonanHarga({
                  kop,
                  proyek,
                  pemohon,
                  denganQty,
                  baris: tampil.map((r) => ({ nama: r.nama, satuan: r.satuan, qty: r.qty, merk: r.spek?.merk ?? null, spesifikasi: r.spek?.spesifikasi ?? null })),
                })}
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-900/10 bg-white/80">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Material</th>
                  <th className="px-3 py-2.5 text-right font-medium">Kebutuhan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Harga AHSP</th>
                  <th className="px-3 py-2.5 text-right font-medium">Harga dipakai</th>
                  <th className="px-3 py-2.5 text-right font-medium">Biaya</th>
                  <th className="px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tampil.map((r) => {
                  const terbuka = buka === r.kunci
                  const beda = r.spek?.harga !== null && r.spek?.harga !== undefined && Math.abs(r.harga_pakai - r.harga_ahsp) > 0.5
                  return (
                    <Fragment key={r.kunci}>
                      <tr className="cursor-pointer hover:bg-slate-50/80" onClick={() => setBuka(terbuka ? null : r.kunci)}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-start gap-2">
                            {terbuka ? <ChevronDown size={15} className="mt-0.5 text-slate-400" /> : <ChevronRight size={15} className="mt-0.5 text-slate-400" />}
                            <div>
                              <div className="font-medium text-slate-900">{r.nama}</div>
                              {r.spek ? (
                                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
                                  {r.spek.merk && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                                      <Tag size={10} /> {r.spek.merk}
                                    </span>
                                  )}
                                  {r.spek.spesifikasi && <span className="text-slate-500">{r.spek.spesifikasi}</span>}
                                  {r.spek.supplier_id && supplierNama.get(r.spek.supplier_id) && (
                                    <span className="text-blue-700">· {supplierNama.get(r.spek.supplier_id)}</span>
                                  )}
                                </div>
                              ) : (
                                <div className="mt-0.5 text-[11px] text-slate-400">belum ada merk/spesifikasi · {r.sumber.length} baris RAB</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          <span className={r.koreksi ? 'font-semibold text-slate-900' : ''}>{angka(r.qty)}</span> <span className="text-xs text-slate-400">{r.satuan}</span>
                          {r.koreksi !== 0 && (
                            <div
                              className={`text-[10px] font-semibold ${r.koreksi > 0 ? 'text-amber-700' : 'text-emerald-700'}`}
                              title={r.spek?.alasan_koreksi ?? ''}
                            >
                              AHSP {angka(r.qty_ahsp)} {r.koreksi > 0 ? '+' : '−'} {angka(Math.abs(r.koreksi))} koreksi
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-500">{rp(r.harga_ahsp)}</td>
                        <td className={`px-3 py-2.5 text-right ${beda ? 'font-semibold text-amber-700' : 'text-slate-700'}`}>{rp(r.harga_pakai)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                          {rp(r.biaya_pakai)}
                          {r.biaya_klien > 0 && <div className="text-[10px] font-normal text-brand-700">{rp(r.biaya_klien)} dibeli klien</div>}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setEdit(r)
                            }}
                            className="rounded-full border border-slate-900/10 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {r.spek ? 'Ubah' : 'Atur merk / koreksi'}
                          </button>
                        </td>
                      </tr>
                      {terbuka && (
                        <tr className="bg-slate-50/60">
                          <td colSpan={6} className="px-3 pb-3 pt-1">
                            <p className="mb-1.5 pl-6 text-[11px] font-medium uppercase tracking-wide text-slate-400">Asal angka — baris RAB yang memakai material ini</p>
                            <table className="ml-6 w-[calc(100%-1.5rem)] text-xs">
                              <thead className="text-left text-slate-400">
                                <tr>
                                  <th className="py-1 font-medium">Pekerjaan</th>
                                  <th className="py-1 text-right font-medium">Volume</th>
                                  <th className="py-1 text-right font-medium">Koefisien</th>
                                  <th className="py-1 text-right font-medium">Kebutuhan</th>
                                </tr>
                              </thead>
                              <tbody>
                                {r.sumber.map((s, i) => (
                                  <tr key={`${s.rab_id}-${i}`} className="border-t border-slate-200/70">
                                    <td className="py-1 text-slate-700">
                                      {s.rab_nama}
                                      {s.material_klien && <span className="ml-1 rounded bg-brand-100 px-1 text-[10px] text-brand-700">dibeli klien</span>}
                                    </td>
                                    <td className="py-1 text-right text-slate-600">{angka(s.volume)} {s.satuan_rab}</td>
                                    <td className="py-1 text-right text-slate-600">× {angka(s.koefisien, 4)}</td>
                                    <td className="py-1 text-right font-medium text-slate-800">{angka(s.qty)} {r.satuan}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            {r.koreksi !== 0 && (
                              <p className="ml-6 mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                                Koreksi {r.koreksi > 0 ? '+' : '−'}
                                {angka(Math.abs(r.koreksi))} {r.satuan}
                                {r.spek?.alasan_koreksi && <> — “{r.spek.alasan_koreksi}”</>}
                                {r.spek?.koreksi_oleh && <span className="text-amber-700"> · {r.spek.koreksi_oleh}</span>}
                              </p>
                            )}
                            {r.spek?.catatan && <p className="ml-6 mt-2 text-xs text-slate-500">Catatan: {r.spek.catatan}</p>}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot className="bg-slate-50 text-sm">
                <tr>
                  <td colSpan={4} className="px-3 py-2.5 text-right text-slate-500">Total material (sebelum markup)</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{rp(total.pakai)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}

      {edit && <ModalSpek projectId={projectId} baris={edit} suppliers={suppliers} onTutup={() => setEdit(null)} />}
    </Panel>
  )
}

function ModalSpek({
  projectId,
  baris,
  suppliers,
  onTutup,
}: {
  projectId: string
  baris: BarisRincianMaterial
  suppliers: { id: string; name: string }[]
  onTutup: () => void
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({
    material_id: baris.spek?.material_id ?? baris.material_id ?? null,
    merk: baris.spek?.merk ?? '',
    spesifikasi: baris.spek?.spesifikasi ?? '',
    harga: baris.spek?.harga !== null && baris.spek?.harga !== undefined ? String(baris.spek.harga) : '',
    supplier_id: baris.spek?.supplier_id ?? '',
    catatan: baris.spek?.catatan ?? '',
    koreksi: baris.koreksi ? String(baris.koreksi) : '',
    alasan: baris.spek?.alasan_koreksi ?? '',
  })
  const koreksiAngka = Number(f.koreksi.replace(',', '.')) || 0
  const qtyAkhir = Math.max(0, baris.qty_ahsp + koreksiAngka)
  const [cari, setCari] = useState(baris.nama.split(/\s+/).slice(0, 2).join(' '))
  const [hasilCari, setHasilCari] = useState<MaterialPilihan[] | null>(null)
  const [mencari, startCari] = useTransition()
  const [kat, setKat] = useState('')

  const jalankanCari = (k = kat) =>
    startCari(async () => {
      setHasilCari(await cariMaterialReferensi(cari, baris.satuan, k || null))
    })

  const pilih = (m: MaterialPilihan) => {
    setF((s) => ({
      ...s,
      material_id: m.id,
      merk: m.brand ?? s.merk,
      spesifikasi: m.specification ?? (s.spesifikasi || m.name),
      harga: m.unit.toLowerCase().trim() === baris.satuan.toLowerCase().trim() ? String(m.price) : s.harga,
      supplier_id: m.supplier_id ?? s.supplier_id,
    }))
    if (m.unit.toLowerCase().trim() !== baris.satuan.toLowerCase().trim())
      setErr(`Satuan material terpilih (${m.unit}) beda dengan satuan AHSP (${baris.satuan}) — isi harga per ${baris.satuan} secara manual.`)
    else setErr(null)
  }

  const hargaBaru = f.harga === '' ? baris.harga_ahsp : Number(f.harga)
  const biayaBaru = baris.qty_ahsp > 0 ? (baris.biaya_ahsp / Math.max(baris.harga_ahsp, 1e-9)) * hargaBaru * (qtyAkhir / baris.qty_ahsp) : 0

  const simpan = () =>
    start(async () => {
      const r = await simpanSpekMaterial(projectId, {
        kunci: baris.kunci,
        nama_komponen: baris.nama,
        satuan: baris.satuan,
        material_id: f.material_id,
        merk: f.merk,
        spesifikasi: f.spesifikasi,
        harga: f.harga === '' ? null : Number(f.harga),
        supplier_id: f.supplier_id || null,
        catatan: f.catatan,
        koreksi_qty: koreksiAngka,
        alasan_koreksi: f.alasan,
      })
      if (!r.ok) return setErr(r.error)
      router.refresh()
      onTutup()
    })

  const hapus = () =>
    start(async () => {
      const r = await hapusSpekMaterial(projectId, baris.kunci)
      if (!r.ok) return setErr(r.error)
      router.refresh()
      onTutup()
    })

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={onTutup}>
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">Spesifikasi material proyek</p>
            <h3 className="text-lg font-semibold text-slate-900">{baris.nama}</h3>
            <p className="text-xs text-slate-500">
              Kebutuhan hitungan AHSP {angka(baris.qty_ahsp)} {baris.satuan} · harga AHSP {rp(baris.harga_ahsp)}/{baris.satuan}
            </p>
          </div>
          <button onClick={onTutup} aria-label="Tutup" className="rounded-full p-1.5 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
          <p className="text-xs font-semibold text-amber-900">Koreksi kebutuhan</p>
          <p className="mt-0.5 text-[11px] text-amber-800">
            Kalau menurut penilaian estimator kebutuhannya kurang/lebih dari hitungan AHSP, isi selisihnya (+ tambah, − kurangi). Koreksi masuk HPP,
            penawaran, dan daftar belanja Purchasing, dan tercatat untuk dicek PM saat cek HPP.
          </p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[10rem_1fr]">
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600">± {baris.satuan}</span>
              <input
                value={f.koreksi}
                onChange={(e) => setF({ ...f, koreksi: e.target.value.replace(/[^0-9.,-]/g, '') })}
                placeholder="mis. 2 atau -1,5"
                inputMode="decimal"
                className={`${inputDasar} mt-1`}
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600">Alasan (wajib bila diubah)</span>
              <input
                value={f.alasan}
                onChange={(e) => setF({ ...f, alasan: e.target.value })}
                placeholder="mis. thinner kurang untuk 3 lapis + cuci alat"
                className={`${inputDasar} mt-1`}
              />
            </label>
          </div>
          {koreksiAngka !== 0 && (
            <p className="mt-2 text-xs text-amber-900">
              Kebutuhan dipakai: {angka(baris.qty_ahsp)} {koreksiAngka > 0 ? '+' : '−'} {angka(Math.abs(koreksiAngka))} = <b>{angka(qtyAkhir)} {baris.satuan}</b>
            </p>
          )}
        </div>

        <div className="mt-4 rounded-2xl bg-slate-50 p-3">
          <p className="text-xs font-medium text-slate-600">Ambil dari Database Material (opsional)</p>
          <div className="mt-2 flex gap-2">
            <input
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), jalankanCari())}
              placeholder="mis. semen tiga roda, keramik roman 40x40"
              className={inputDasar}
            />
            <select
              value={kat}
              onChange={(e) => {
                setKat(e.target.value)
                jalankanCari(e.target.value)
              }}
              className={`${inputDasar} max-w-[11rem]`}
              title="Kategori material"
            >
              <option value="">Semua kategori</option>
              {Object.entries(KATEGORI_MATERIAL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => jalankanCari()} className={tombolTerang} disabled={mencari}>
              {mencari ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
            </button>
          </div>
          {hasilCari && (
            <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {hasilCari.length === 0 && <p className="p-3 text-xs text-slate-500">Tidak ada yang cocok. Isi merk & harga manual di bawah.</p>}
              {hasilCari.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => pilih(m)}
                  className={`flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs last:border-0 hover:bg-brand-50 ${
                    f.material_id === m.id ? 'bg-brand-50' : ''
                  }`}
                >
                  <span>
                    <span className="font-medium text-slate-800">{m.name}</span>
                    {m.brand && <span className="ml-1 text-brand-700">· {m.brand}</span>}
                    {m.category && <span className="ml-1 text-slate-400">· {KATEGORI_MATERIAL[m.category] ?? m.category}</span>}
                  </span>
                  <span className="shrink-0 text-slate-600">
                    {rp(m.price)}/{m.unit}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Merk</span>
            <input value={f.merk} onChange={(e) => setF({ ...f, merk: e.target.value })} placeholder="mis. Tiga Roda, Roman, Wavin" className={`${inputDasar} mt-1`} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Harga per {baris.satuan}</span>
            <InputAngka
              value={f.harga}
              onNilai={(v) => setF({ ...f, harga: v })}
              placeholder={`kosong = harga AHSP ${Math.round(baris.harga_ahsp)}`}
              className={`${inputDasar} mt-1`}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-600">Tipe / spesifikasi</span>
            <input value={f.spesifikasi} onChange={(e) => setF({ ...f, spesifikasi: e.target.value })} placeholder="mis. PCC 50 kg, KW1 40×40 putih polos" className={`${inputDasar} mt-1`} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Supplier</span>
            <select value={f.supplier_id} onChange={(e) => setF({ ...f, supplier_id: e.target.value })} className={`${inputDasar} mt-1`}>
              <option value="">— belum ditentukan —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Catatan</span>
            <input value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} placeholder="mis. permintaan klien, warna" className={`${inputDasar} mt-1`} />
          </label>
        </div>

        <div className="mt-4 rounded-2xl bg-slate-900/[0.04] p-3 text-xs text-slate-600">
          Biaya material ini: <b>{rp(baris.biaya_ahsp)}</b> (hitungan AHSP) → <b className="text-slate-900">{rp(biayaBaru)}</b>
          {Math.abs(biayaBaru - baris.biaya_ahsp) > 1 && (
            <span className={biayaBaru > baris.biaya_ahsp ? ' text-amber-700' : ' text-emerald-700'}>
              {' '}
              ({biayaBaru > baris.biaya_ahsp ? '+' : '−'}
              {rp(Math.abs(biayaBaru - baris.biaya_ahsp))} sebelum markup)
            </span>
          )}
        </div>

        {err && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{err}</p>}

        <div className="mt-5 flex flex-wrap justify-between gap-2">
          {baris.spek ? (
            <button onClick={hapus} disabled={pending} className="inline-flex items-center gap-1.5 text-sm text-red-600 hover:underline">
              <Trash2 size={14} /> Hapus spesifikasi
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button onClick={onTutup} className={tombolTerang}>
              Batal
            </button>
            <button onClick={simpan} disabled={pending} className={tombolGelap}>
              {pending && <Loader2 size={15} className="animate-spin" />} Simpan
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
