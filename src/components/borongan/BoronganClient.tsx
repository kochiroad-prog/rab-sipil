'use client'

import InputAngka from '@/components/InputAngka'
import { KATEGORI_MATERIAL } from '@/lib/material-konstanta'
import { materialPerZona, type BarisMaterialZona } from '@/lib/borongan'
import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Calculator,
  Check,
  ChevronDown,
  ClipboardList,
  Database,
  FileSignature,
  HardHat,
  ImageIcon,
  Layers,
  Loader2,
  Map as MapIcon,
  PackagePlus,
  Package,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react'
import { inputDasar, rp, rpRingkas, tombolGelap, tombolTerang } from '@/components/harga/ui'
import PhotoUploadInput from '@/components/PhotoUploadInput'
import { LABEL_STATUS, biayaMaterialPerSatuan, cekBaris, kodeZonaBerikut, presetUntuk, ringkasZona, urutKodeZona, type StatusBaris } from '@/lib/borongan'
import {
  buatLembar,
  buatSpkDariBorongan,
  cariMaterial,
  daftarkanMaterial,
  hapusItem,
  hapusMaterial,
  hapusZona,
  simpanItem,
  simpanLembar,
  simpanMaterial,
  simpanZona,
  terapkanSaran,
  terbitkanKeRab,
} from '@/app/(dashboard)/projects/[id]/borongan/actions'

type Sheet = {
  id: string
  judul: string
  worker_name: string | null
  labour_id: string | null
  tanggal: string
  total_tulisan: number | null
  catatan: string | null
  foto_urls: string[]
  spk_id: string | null
  diterbitkan_at: string | null
  termasuk_material?: boolean
}
type Zona = { id: string; sheet_id: string; kode: string; nama: string | null; lantai: string | null; total_tulisan: number | null; catatan: string | null; sort: number }
type Item = {
  id: string
  sheet_id: string
  zona_id: string
  uraian: string
  satuan: string
  volume: number
  harga_upah: number | null
  total_tulisan: number | null
  catatan: string | null
  dicoret: boolean
  sort: number
  ahsp_item_id: string | null
  rab_item_id: string | null
}
type Mat = { id: string; item_id: string; material_id: string | null; nama: string; satuan: string; koef: number; harga: number; sumber: string; sort: number }

export type DataBorongan = {
  sheet: Sheet
  zona: Zona[]
  items: Item[]
  materials: Mat[]
  volumeUkur: Record<string, number>
  adaDenah: boolean
  spk: { id: string; status: string; grand_total: number; spk_number: string | null } | null
}

const fmt = (n: number, d = 2) => n.toLocaleString('id-ID', { maximumFractionDigits: d })
const angka = (s: string) => {
  const t = s.trim()
  if (!t) return null
  // "1.360.000" → 1360000 ; "16,17" → 16.17
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t)
  return Number.isFinite(n) ? n : null
}

const WARNA_STATUS: Record<StatusBaris, string> = {
  cocok: 'bg-emerald-50 text-emerald-700',
  pembulatan: 'bg-slate-100 text-slate-600',
  selisih: 'bg-red-50 text-red-700',
  tanpa_harga: 'bg-amber-50 text-amber-700',
}

export default function BoronganClient({ projectId, data, labours }: { projectId: string; data: DataBorongan | null; labours: { id: string; name: string }[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [itemMaterial, setItemMaterial] = useState<string | null>(null)
  const [editItem, setEditItem] = useState<Partial<Item> | null>(null)
  const [editZona, setEditZona] = useState<Partial<Zona> | null>(null)
  const [tutup, setTutup] = useState<Record<string, boolean>>({})
  const [saring, setSaring] = useState<'semua' | 'masalah' | 'tanpa_material'>('semua')
  const [proses, setProses] = useState<string | null>(null)

  const jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) =>
    start(async () => {
      const r = await fn()
      if (!r.ok) setMsg({ ok: false, t: r.error ?? 'Gagal' })
      else if (sukses || r.pesan) setMsg({ ok: true, t: r.pesan ?? sukses! })
      router.refresh()
    })

  const [matZona, setMatZona] = useState<Record<string, boolean>>({})
  const rekapMat = useMemo(
    () =>
      materialPerZona(
        (data?.items ?? []).map((i) => ({ id: i.id, zona_id: i.zona_id, volume: Number(i.volume), dicoret: i.dicoret })),
        data?.materials ?? [],
      ),
    [data],
  )

  const matByItem = useMemo(() => {
    const m = new Map<string, Mat[]>()
    for (const x of data?.materials ?? []) m.set(x.item_id, [...(m.get(x.item_id) ?? []), x])
    return m
  }, [data])

  if (!data) {
    return (
      <div className="glass flex flex-col items-start gap-4 rounded-[28px] p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500 text-white">
          <HardHat size={22} />
        </span>
        <div>
          <p className="text-lg font-semibold text-slate-900">Belum ada lembar borongan</p>
          <p className="mt-1 max-w-xl text-sm text-slate-500">
            Pakai ini kalau proyek dihitung langsung oleh tukang (harga borongan per item). Masukkan daftarnya per zona/ruang,
            aplikasi memeriksa hitungannya, lalu estimator menambahkan material.
          </p>
        </div>
        <button disabled={pending} onClick={() => jalan(() => buatLembar(projectId))} className={tombolGelap}>
          {pending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Mulai lembar borongan
        </button>
      </div>
    )
  }

  const { sheet, items } = data
  const zona = [...data.zona].sort((a, b) => urutKodeZona(a.kode, b.kode))
  const itemsPer = (zid: string) => items.filter((i) => i.zona_id === zid).sort((a, b) => a.sort - b.sort)

  // ---- angka ringkas ----
  let upahHitung = 0
  let material = 0
  let masalah = 0
  let tanpaHarga = 0
  let sudahMaterial = 0
  let perluMaterial = 0
  let tertautUkur = 0
  for (const i of items) {
    const c = cekBaris(i)
    upahHitung += c.hitung ?? 0
    if (c.status === 'selisih' || i.dicoret) masalah += 1
    if (c.status === 'tanpa_harga') tanpaHarga += 1
    const m = matByItem.get(i.id) ?? []
    material += biayaMaterialPerSatuan(m) * i.volume
    const p = presetUntuk(i.uraian, i.satuan)
    const upahSaja = p && p.material.length === 0
    if (!upahSaja) perluMaterial += 1
    if (!upahSaja && m.length) sudahMaterial += 1
    if (i.ahsp_item_id && data.volumeUkur[i.ahsp_item_id] != null) tertautUkur += 1
  }
  const jumlahZonaTulisan = zona.reduce((t, z) => t + (z.total_tulisan ?? 0), 0)
  const selisihZona = zona.filter((z) => ringkasZona(itemsPer(z.id), z.total_tulisan).selisihJumlah !== 0).length
  const selisihSubtotal = sheet.total_tulisan == null ? 0 : sheet.total_tulisan - jumlahZonaTulisan

  const langkah = [
    { t: 'Input borongan', d: `${items.length} baris · ${zona.length} zona`, ok: items.length > 0, ikon: ClipboardList },
    { t: 'Periksa hitungan', d: masalah + selisihZona + tanpaHarga ? `${masalah + selisihZona} selisih · ${tanpaHarga} tanpa harga` : 'Semua cocok', ok: masalah + selisihZona === 0, ikon: Calculator },
    { t: 'Breakdown material', d: `${sudahMaterial}/${perluMaterial} baris`, ok: perluMaterial > 0 && sudahMaterial === perluMaterial, ikon: Layers },
    { t: 'Verifikasi denah', d: data.adaDenah ? `${tertautUkur} baris terukur` : 'Menunggu denah arsitek', ok: tertautUkur > 0, ikon: MapIcon },
    { t: 'Terbit ke RAB', d: sheet.diterbitkan_at ? 'Sudah diterbitkan' : 'Belum', ok: !!sheet.diterbitkan_at, ikon: Send },
    { t: 'SPK borongan', d: data.spk ? `${data.spk.status} · ${rpRingkas(data.spk.grand_total)}` : 'Belum dibuat', ok: !!data.spk, ikon: FileSignature },
  ]

  const tampil = (i: Item) => {
    if (saring === 'semua') return true
    if (saring === 'masalah') {
      const s = cekBaris(i).status
      return s === 'selisih' || s === 'tanpa_harga' || i.dicoret
    }
    const p = presetUntuk(i.uraian, i.satuan)
    return !(p && p.material.length === 0) && !(matByItem.get(i.id) ?? []).length
  }

  return (
    <div className="space-y-5">
      {pending && (
        <div className="fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl">
          <Loader2 size={15} className="animate-spin" /> Memproses…
        </div>
      )}
      {msg && !pending && (
        <div className={`fixed bottom-6 left-1/2 z-[60] flex w-[min(640px,92vw)] -translate-x-1/2 items-start justify-between gap-3 rounded-2xl px-4 py-3 text-sm shadow-xl ${msg.ok ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
          <span>{msg.t}</span>
          <button onClick={() => setMsg(null)} aria-label="Tutup">
            <X size={15} />
          </button>
        </div>
      )}

      {/* alur */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {langkah.map((l, i) => (
          <div key={l.t} className={`rounded-[20px] border p-3 ${l.ok ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-900/5 bg-white/70'}`}>
            <div className="flex items-center gap-2">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${l.ok ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'}`}>
                {l.ok ? <Check size={14} /> : i + 1}
              </span>
              <l.ikon size={15} className="text-slate-400" />
            </div>
            <p className="mt-2 text-sm font-semibold text-slate-900">{l.t}</p>
            <p className="text-xs text-slate-500">{l.d}</p>
          </div>
        ))}
      </div>

      {/* kepala lembar */}
      <KepalaLembar projectId={projectId} sheet={sheet} labours={labours} jalan={jalan} pending={pending} />

      {/* ringkasan */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Upah borongan (dihitung ulang)" nilai={rp(upahHitung)} catatan={`Tulisan tukang ${sheet.total_tulisan != null ? rp(sheet.total_tulisan) : '—'}`} />
        <Kpi
          label="Selisih vs tulisan tukang"
          nilai={sheet.total_tulisan != null ? rp(sheet.total_tulisan - upahHitung) : '—'}
          catatan={selisihSubtotal ? `Subtotal ditulis ${rp(sheet.total_tulisan!)}, jumlah per zona ${rp(jumlahZonaTulisan)}` : 'Subtotal = jumlah per zona'}
          warna={sheet.total_tulisan != null && Math.abs(sheet.total_tulisan - upahHitung) > 1000 ? 'text-red-600' : undefined}
        />
        {sheet.termasuk_material !== false ? (
          <>
            <Kpi label="Porsi material di dalam harga tukang" nilai={rp(Math.min(material, upahHitung))} catatan={`Perkiraan estimator · ${sudahMaterial}/${perluMaterial} baris — tidak ditambahkan ke harga`} />
            <Kpi label="HPP borongan (harga tukang, all-in)" nilai={rp(upahHitung)} catatan={`Jasa ≈ ${rp(Math.max(0, upahHitung - material))} · material dibeli pemborong, tidak masuk Purchasing`} gelap />
          </>
        ) : (
          <>
            <Kpi label="Material (breakdown estimator)" nilai={rp(material)} catatan={`${sudahMaterial}/${perluMaterial} baris sudah dibreakdown`} />
            <Kpi label="HPP borongan (upah + material)" nilai={rp(upahHitung + material)} catatan="Material kita beli sendiri → masuk Purchasing" gelap />
          </>
        )}
      </div>

      {/* aksi */}
      <div className="glass flex flex-wrap items-center gap-2 rounded-[22px] p-3">
        <div className="mr-auto flex flex-wrap gap-1 rounded-full bg-slate-900/5 p-1 text-xs font-semibold">
          {(
            [
              ['semua', `Semua (${items.length})`],
              ['masalah', `Perlu dicek (${masalah + tanpaHarga})`],
              ['tanpa_material', `Belum ada material (${perluMaterial - sudahMaterial})`],
            ] as const
          ).map(([k, t]) => (
            <button key={k} onClick={() => setSaring(k)} className={`rounded-full px-3 py-1.5 ${saring === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
              {t}
            </button>
          ))}
        </div>
        <button
          disabled={pending}
          onClick={() => {
            const kosong = perluMaterial - sudahMaterial
            let timpa = false
            if (kosong === 0) {
              if (!confirm('Semua baris sudah punya material. Timpa SEMUA material dengan saran otomatis terbaru? Koefisien & harga yang sudah Anda ubah akan hilang.')) return
              timpa = true
            }
            setProses('saran')
            jalan(async () => {
              const r = await terapkanSaran(projectId, sheet.id, undefined, timpa)
              setProses(null)
              return r.ok
                ? {
                    ok: true,
                    pesan: `Material diisi untuk ${r.data!.diisi} baris${r.data!.dilewati ? `, ${r.data!.dilewati} baris dilewati karena sudah punya material` : ''}, ${r.data!.upahSaja} baris upah saja${r.data!.tidakDikenal.length ? `. Belum dikenali: ${r.data!.tidakDikenal.slice(0, 4).join('; ')}` : ''}. Periksa koefisien & harga sebelum terbit.`,
                  }
                : r
            })
          }}
          className={tombolTerang}
        >
          {proses === 'saran' ? <Loader2 size={15} className="animate-spin" /> : <WandSparkles size={15} />}
          {perluMaterial - sudahMaterial === 0 ? 'Isi ulang material (timpa)' : `Isi material otomatis (${perluMaterial - sudahMaterial} baris)`}
        </button>
        <button onClick={() => setEditZona({ sheet_id: sheet.id, kode: kodeZonaBerikut(zona.map((z) => z.kode)), sort: zona.length })} className={tombolTerang}>
          <Plus size={15} /> Zona
        </button>
        <button
          disabled={pending || !items.length}
          onClick={() =>
            jalan(async () => {
              const r = await terbitkanKeRab(projectId, sheet.id)
              return r.ok ? { ok: true, pesan: `${r.data!.baris} baris diterbitkan ke RAB${r.data!.dilewati ? ` (${r.data!.dilewati} dilewati: tanpa harga/dicoret)` : ''}.` } : r
            })
          }
          className={tombolTerang}
        >
          <Send size={15} /> Terbitkan ke RAB
        </button>
        <button
          disabled={pending || !items.length}
          onClick={() =>
            jalan(async () => {
              const r = await buatSpkDariBorongan(projectId, sheet.id)
              return r.ok ? { ok: true, pesan: 'SPK borongan (draft) siap — buka untuk menyusun termin & tanda tangan.' } : r
            })
          }
          className={tombolGelap}
        >
          {pending ? <Loader2 size={15} className="animate-spin" /> : <FileSignature size={15} />} {data.spk ? 'Perbarui SPK' : 'Buat SPK borongan'}
        </button>
        {data.spk && (
          <Link href={`/projects/${projectId}/manpower/spk/${data.spk.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
            Buka SPK →
          </Link>
        )}
      </div>

      {!data.adaDenah && (
        <div className="flex items-start gap-3 rounded-[22px] border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
          <MapIcon size={18} className="mt-0.5 shrink-0" />
          <div>
            <b>Menunggu denah dari arsitek.</b> Setelah diunggah di{' '}
            <Link href={`/projects/${projectId}/takeoff`} className="font-semibold underline">
              Take-off Visual
            </Link>
            : beri nama ruang pada tiap zona di sini, terbitkan ke RAB, lalu di Take-off ukur ruangnya dan tautkan ke item <i>[Borongan] …</i>. Kolom
            &quot;Vol ukur&quot; di bawah akan membandingkan volume tukang dengan ukuran denah.
          </div>
        </div>
      )}

      {/* zona */}
      <div className="space-y-3">
        {zona.map((z) => {
          const baris = itemsPer(z.id)
          const rz = ringkasZona(baris, z.total_tulisan)
          const terlihat = baris.filter(tampil)
          if (saring !== 'semua' && !terlihat.length) return null
          const terlipat = tutup[z.id]
          return (
            <section key={z.id} className="glass overflow-hidden rounded-[24px]">
              <header className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button onClick={() => setTutup((t) => ({ ...t, [z.id]: !t[z.id] }))} className="flex items-center gap-3 text-left">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white">{z.kode}</span>
                  <span>
                    <span className="block font-semibold text-slate-900">
                      {z.nama || <span className="text-slate-400">Nama ruang menunggu denah</span>}
                      {z.lantai && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{z.lantai}</span>}
                    </span>
                    <span className="text-xs text-slate-500">{baris.length} pekerjaan</span>
                  </span>
                  <ChevronDown size={16} className={`text-slate-400 transition ${terlipat ? '-rotate-90' : ''}`} />
                </button>
                <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500">
                    Dihitung <b className="text-slate-900">{rp(rz.hitung)}</b>
                  </span>
                  {z.total_tulisan != null && (
                    <span className="text-slate-500">
                      · Tulisan tukang <b className="text-slate-900">{rp(z.total_tulisan)}</b>
                    </span>
                  )}
                  {rz.selisihJumlah !== 0 ? (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700" title="Total di bawah kolom ≠ jumlah baris yang ditulis tukang">
                      Jumlah kolom selisih {rp(rz.selisihJumlah)}
                    </span>
                  ) : (
                    z.total_tulisan != null && <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">Jumlah cocok</span>
                  )}
                  <button
                    onClick={() => setMatZona((m) => ({ ...m, [z.id]: !m[z.id] }))}
                    className={`rounded-full px-2.5 py-1 font-semibold ${matZona[z.id] ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                    title="Kebutuhan material zona ini"
                  >
                    <Package size={12} className="mr-1 inline" />
                    Material zona · {rekapMat.filter((r) => r.perZona[z.id]).length}
                  </button>
                  <button onClick={() => setEditZona(z)} className="rounded-full p-1.5 text-slate-400 hover:bg-white hover:text-slate-700" title="Ubah zona">
                    <Pencil size={14} />
                  </button>
                </div>
              </header>
              {matZona[z.id] && <TabelMaterialZona baris={rekapMat.filter((r) => r.perZona[z.id])} zonaId={z.id} />}
              {!terlipat && (
                <div className="overflow-x-auto border-t border-slate-900/5 bg-white/60">
                  <table className="w-full min-w-[980px] text-sm">
                    <thead>
                      <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-2">Pekerjaan</th>
                        <th className="px-2 py-2 text-right">Vol</th>
                        <th className="px-2 py-2">Sat</th>
                        <th className="px-2 py-2 text-right">Upah/sat</th>
                        <th className="px-2 py-2 text-right">Total app</th>
                        <th className="px-2 py-2 text-right">Tulisan tukang</th>
                        <th className="px-2 py-2">Cek</th>
                        <th className="px-2 py-2 text-right">Material/sat</th>
                        <th className="px-2 py-2 text-right">Vol ukur</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {terlihat.map((i) => {
                        const c = cekBaris(i)
                        const m = matByItem.get(i.id) ?? []
                        const p = presetUntuk(i.uraian, i.satuan)
                        const upahSaja = p && p.material.length === 0
                        const ukur = i.ahsp_item_id ? data.volumeUkur[i.ahsp_item_id] : undefined
                        const beda = ukur != null && i.volume ? ((ukur - i.volume) / i.volume) * 100 : null
                        return (
                          <tr key={i.id} className={`border-t border-slate-900/5 ${i.dicoret ? 'bg-amber-50/50' : ''}`}>
                            <td className="px-4 py-2.5">
                              <p className={`font-medium text-slate-900 ${i.dicoret ? 'line-through decoration-amber-500' : ''}`}>{i.uraian}</p>
                              {(i.catatan || i.dicoret) && <p className="text-[11px] text-amber-700">{i.dicoret ? 'Dicoret di kertas tukang, tapi harganya masih dijumlahkan. ' : ''}{i.catatan}</p>}
                            </td>
                            <td className="px-2 py-2.5 text-right tabular-nums">{fmt(i.volume)}</td>
                            <td className="px-2 py-2.5 text-slate-500">{i.satuan}</td>
                            <td className="px-2 py-2.5 text-right tabular-nums">{i.harga_upah != null ? rp(i.harga_upah) : '—'}</td>
                            <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{c.hitung != null ? rp(c.hitung) : '—'}</td>
                            <td className="px-2 py-2.5 text-right tabular-nums text-slate-500">{i.total_tulisan != null ? rp(i.total_tulisan) : '—'}</td>
                            <td className="px-2 py-2.5">
                              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${WARNA_STATUS[c.status]}`} title={c.selisih ? `Selisih ${rp(c.selisih)}` : undefined}>
                                {LABEL_STATUS[c.status]}
                                {c.status === 'selisih' && ` ${c.selisih > 0 ? '+' : ''}${rpRingkas(c.selisih)}`}
                              </span>
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              <button onClick={() => setItemMaterial(i.id)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold hover:bg-slate-100">
                                {m.length ? (
                                  <span className="tabular-nums text-slate-900">
                                    {rp(biayaMaterialPerSatuan(m))}
                                    <span className="ml-1 font-normal text-slate-400">({m.length})</span>
                                  </span>
                                ) : upahSaja ? (
                                  <span className="text-slate-400">upah saja</span>
                                ) : (
                                  <span className="text-amber-600">+ material</span>
                                )}
                              </button>
                            </td>
                            <td className="px-2 py-2.5 text-right text-xs tabular-nums">
                              {ukur != null ? (
                                <span className={beda != null && Math.abs(beda) > 10 ? 'font-semibold text-red-600' : 'text-emerald-700'} title="Dari Take-off denah arsitek">
                                  {fmt(ukur)} ({beda! > 0 ? '+' : ''}
                                  {fmt(beda!, 0)}%)
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              <div className="flex justify-end gap-0.5">
                                <button onClick={() => setEditItem(i)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Ubah">
                                  <Pencil size={14} />
                                </button>
                                <button
                                  onClick={() => confirm(`Hapus "${i.uraian}"?`) && jalan(() => hapusItem(projectId, i.id))}
                                  className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  title="Hapus"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  <div className="border-t border-slate-900/5 px-4 py-2">
                    <button
                      onClick={() => setEditItem({ sheet_id: sheet.id, zona_id: z.id, satuan: 'm2', volume: 1, sort: baris.length + 1 })}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                    >
                      <Plus size={13} /> Tambah pekerjaan di zona {z.kode}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )
        })}
      </div>

      {/* rekap material seluruh lembar, kolom per zona */}
      {rekapMat.length > 0 && (
        <section className="glass overflow-hidden rounded-[24px]">
          <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <p className="font-semibold text-slate-900">Rekap material per zona</p>
              <p className="text-xs text-slate-500">
                Kebutuhan = volume pekerjaan × koefisien material. Setelah <b>Terbitkan ke RAB</b>, angka ini yang dibaca Purchasing (dijumlah per proyek).
              </p>
            </div>
            <span className="text-sm font-semibold text-slate-900">{rp(rekapMat.reduce((t, r) => t + r.biaya, 0))}</span>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Material</th>
                  {zona.map((z) => (
                    <th key={z.id} className="px-2 py-2 text-right font-medium" title={z.nama ?? ''}>
                      {z.kode}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                  <th className="px-4 py-2 text-right font-medium">Biaya</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rekapMat.map((r) => (
                  <tr key={r.kunci}>
                    <td className="px-4 py-2 text-slate-800">
                      {r.nama} <span className="text-xs text-slate-400">{r.satuan}</span>
                    </td>
                    {zona.map((z) => (
                      <td key={z.id} className={`px-2 py-2 text-right ${r.perZona[z.id] ? 'text-slate-700' : 'text-slate-300'}`}>
                        {r.perZona[z.id] ? fmt(r.perZona[z.id]) : '·'}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-semibold text-slate-900">{fmt(r.total)}</td>
                    <td className="px-4 py-2 text-right text-slate-700">{rp(r.biaya)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {itemMaterial && (
        <ModalMaterial
          projectId={projectId}
          item={items.find((i) => i.id === itemMaterial)!}
          materials={matByItem.get(itemMaterial) ?? []}
          zona={zona.find((z) => z.id === items.find((i) => i.id === itemMaterial)?.zona_id)}
          onClose={() => setItemMaterial(null)}
          jalan={jalan}
          sheetId={sheet.id}
          pending={pending}
        />
      )}
      {editItem && <ModalItem projectId={projectId} awal={editItem} zona={zona} onClose={() => setEditItem(null)} jalan={jalan} />}
      {editZona && <ModalZona projectId={projectId} awal={editZona} onClose={() => setEditZona(null)} jalan={jalan} />}
    </div>
  )
}

type Jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) => void

function Kpi({ label, nilai, catatan, gelap, warna }: { label: string; nilai: string; catatan?: string; gelap?: boolean; warna?: string }) {
  return (
    <div className={`rounded-[22px] p-4 ${gelap ? 'bg-slate-900 text-white' : 'glass'}`}>
      <p className={`text-xs ${gelap ? 'text-white/60' : 'text-slate-500'}`}>{label}</p>
      <p className={`num-display mt-1 text-xl ${warna ?? (gelap ? 'text-white' : 'text-slate-900')}`}>{nilai}</p>
      {catatan && <p className={`mt-1 text-[11px] ${gelap ? 'text-white/50' : 'text-slate-400'}`}>{catatan}</p>}
    </div>
  )
}

function KepalaLembar({ projectId, sheet, labours, jalan, pending }: { projectId: string; sheet: Sheet; labours: { id: string; name: string }[]; jalan: Jalan; pending: boolean }) {
  const [f, setF] = useState({
    judul: sheet.judul,
    worker_name: sheet.worker_name ?? '',
    tanggal: sheet.tanggal,
    total: sheet.total_tulisan != null ? String(sheet.total_tulisan) : '',
    catatan: sheet.catatan ?? '',
    foto: sheet.foto_urls ?? [],
  })
  const [lihat, setLihat] = useState<string | null>(null)
  const lab = labours.find((l) => l.name.toLowerCase() === f.worker_name.trim().toLowerCase())
  return (
    <div className="glass grid gap-4 rounded-[24px] p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 rounded-[18px] border border-slate-900/10 bg-white/70 p-3">
          <p className="text-xs font-semibold text-slate-700">Siapa yang membeli material?</p>
          <div className="mt-2 flex flex-wrap gap-1 rounded-full bg-slate-900/5 p-1 text-xs font-semibold">
            {(
              [
                [true, 'Pemborong — harga tukang sudah termasuk material'],
                [false, 'Kami beli sendiri — harga tukang jasa saja'],
              ] as const
            ).map(([v, t]) => (
              <button
                key={String(v)}
                disabled={pending}
                onClick={() => jalan(() => simpanLembar(projectId, sheet.id, { termasuk_material: v }), v ? 'Harga tukang dianggap sudah termasuk material. Terbitkan ulang ke RAB supaya HPP ikut berubah.' : 'Material dibeli sendiri: ditambahkan di atas harga tukang & masuk Purchasing. Terbitkan ulang ke RAB.')}
                className={`rounded-full px-3 py-1.5 ${(sheet.termasuk_material !== false) === v ? 'bg-slate-900 text-white' : 'text-slate-500'}`}
              >
                {t}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {sheet.termasuk_material !== false
              ? 'Breakdown material hanya membagi harga tukang jadi porsi material & jasa (untuk analisa), tidak menambah HPP, dan tidak masuk daftar beli.'
              : 'Material dari breakdown ditambahkan di atas harga tukang dan masuk daftar beli Purchasing.'}
          </p>
        </div>
        <label className="col-span-2 block">
          <span className="text-xs font-medium text-slate-600">Judul lembar</span>
          <input value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Tukang pemborong</span>
          <input list="daftar-tukang" value={f.worker_name} onChange={(e) => setF({ ...f, worker_name: e.target.value })} placeholder="Pilih / ketik nama" className={`${inputDasar} mt-1`} />
          <datalist id="daftar-tukang">
            {labours.map((l) => (
              <option key={l.id} value={l.name} />
            ))}
          </datalist>
          {f.worker_name && !lab && <span className="mt-1 block text-[11px] text-brand-600">Nama baru — otomatis didaftarkan ke Tenaga Kerja</span>}
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Tanggal kertas borongan</span>
          <input type="date" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Subtotal yang ditulis tukang</span>
          <input inputMode="decimal" value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} placeholder="mis. 52.701.000" className={`${inputDasar} mt-1`} />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Catatan</span>
          <input value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <div className="col-span-2">
          <button
            disabled={pending}
            onClick={() =>
              jalan(
                () =>
                  simpanLembar(projectId, sheet.id, {
                    judul: f.judul,
                    worker_name: f.worker_name.trim() || null,
                    labour_id: lab?.id ?? null,
                    tanggal: f.tanggal,
                    total_tulisan: angka(f.total),
                    catatan: f.catatan || null,
                    foto_urls: f.foto,
                  }),
                'Lembar disimpan.',
              )
            }
            className={tombolGelap}
          >
            <Check size={15} /> Simpan kepala lembar
          </button>
        </div>
      </div>
      <div>
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <ImageIcon size={14} /> Foto kertas hitungan tukang ({f.foto.length})
        </p>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {f.foto.map((u) => (
            <button key={u} onClick={() => setLihat(u)} className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-slate-900/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
            </button>
          ))}
        </div>
        <div className="mt-2">
          <PhotoUploadInput name="foto_borongan" bucket="project-photos" multiple label="Tambah foto" onChange={(_, all) => setF((x) => ({ ...x, foto: [...new Set([...(sheet.foto_urls ?? []), ...all])] }))} />
        </div>
        <p className="mt-1 text-[11px] text-slate-400">Foto jadi bukti asli: kalau angka di layar dipertanyakan, kertasnya bisa dibuka di sini.</p>
      </div>
      {lihat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" onClick={() => setLihat(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lihat} alt="" className="max-h-[92vh] max-w-full rounded-2xl" />
        </div>
      )}
    </div>
  )
}

function Modal({ onClose, children, judul, sub }: { onClose: () => void; children: React.ReactNode; judul: string; sub?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-[#f7f6f2] shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-slate-900">{judul}</p>
            {sub && <p className="text-sm text-slate-500">{sub}</p>}
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Tutup">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

function ModalMaterial({
  projectId,
  sheetId,
  item,
  materials,
  zona,
  onClose,
  jalan,
  pending,
}: {
  projectId: string
  sheetId: string
  item: Item
  materials: Mat[]
  zona?: Zona
  onClose: () => void
  jalan: Jalan
  pending: boolean
}) {
  const [q, setQ] = useState('')
  const [hasil, setHasil] = useState<{ id: string; name: string; unit: string; price: number; category: string }[]>([])
  const [katCari, setKatCari] = useState('')
  const [manual, setManual] = useState({ nama: '', satuan: '', koef: '', harga: '' })
  const preset = presetUntuk(item.uraian, item.satuan)
  const perSat = biayaMaterialPerSatuan(materials)
  return (
    <Modal onClose={onClose} judul={item.uraian} sub={`Zona ${zona?.kode ?? ''}${zona?.nama ? ` · ${zona.nama}` : ''} · ${fmt(item.volume)} ${item.satuan} · upah ${item.harga_upah != null ? rp(item.harga_upah) : '—'}/${item.satuan}`}>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Kpi label={`Material per ${item.satuan}`} nilai={rp(perSat)} />
        <Kpi label="Material total" nilai={rp(perSat * item.volume)} />
        <Kpi label={`Harga satuan RAB (upah + material)`} nilai={rp((item.harga_upah ?? 0) + perSat)} gelap />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">
          Pola terdeteksi: <b className="text-slate-800">{preset?.label ?? 'tidak dikenali — isi manual'}</b>
        </span>
        {preset && preset.material.length > 0 && (
          <button
            disabled={pending}
            onClick={() => (!materials.length || confirm('Ganti material di baris ini dengan saran otomatis?')) && jalan(() => terapkanSaran(projectId, sheetId, [item.id]), 'Saran material diterapkan.')}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
          >
            <WandSparkles size={13} /> {materials.length ? 'Ganti dengan saran' : 'Isi dari saran'}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {materials.map((m) => (
          <BarisMaterial key={m.id} projectId={projectId} m={m} volume={item.volume} satuanItem={item.satuan} jalan={jalan} />
        ))}
        {!materials.length && <p className="rounded-2xl bg-white p-4 text-sm text-slate-500">Belum ada material. Pakai saran, cari dari database, atau ketik manual.</p>}
      </div>

      <div className="mt-5 rounded-[20px] bg-white p-4">
        <p className="text-sm font-semibold text-slate-900">Tambah dari database Material</p>
        <div className="mt-2 flex gap-2">
          <label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-900/10 px-3">
            <Search size={14} className="text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={async (e) => e.key === 'Enter' && setHasil(await cariMaterial(q, katCari || null))}
              placeholder="mis. cat tembok, kalsiboard, kabel…"
              className="w-full border-0 bg-transparent py-2 text-sm outline-none focus:ring-0"
            />
          </label>
          <select
            value={katCari}
            onChange={async (e) => {
              setKatCari(e.target.value)
              setHasil(await cariMaterial(q, e.target.value || null))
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
          <button onClick={async () => setHasil(await cariMaterial(q, katCari || null))} className={tombolTerang}>
            Cari
          </button>
        </div>
        {hasil.length > 0 && (
          <ul className="mt-2 max-h-48 divide-y divide-slate-900/5 overflow-y-auto rounded-xl border border-slate-900/5">
            {hasil.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">
                  {h.name} <span className="text-slate-400">· {KATEGORI_MATERIAL[h.category] ?? h.category} · {h.unit} · {rp(h.price)}</span>
                </span>
                <button
                  onClick={() =>
                    jalan(() => simpanMaterial(projectId, { item_id: item.id, material_id: h.id, nama: h.name, satuan: h.unit, koef: 1, harga: h.price, sumber: 'database' }), `${h.name} ditambahkan — sesuaikan koefisien per ${item.satuan}.`)
                  }
                  className="shrink-0 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
                >
                  Tambah
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm font-semibold text-slate-900">Atau ketik manual</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <input value={manual.nama} onChange={(e) => setManual({ ...manual, nama: e.target.value })} placeholder="Nama material" className={`${inputDasar} sm:col-span-2`} />
          <input value={manual.satuan} onChange={(e) => setManual({ ...manual, satuan: e.target.value })} placeholder="Satuan" className={inputDasar} />
          <input value={manual.koef} onChange={(e) => setManual({ ...manual, koef: e.target.value })} placeholder={`Koef/${item.satuan}`} className={inputDasar} />
          <InputAngka value={manual.harga} onNilai={(v) => setManual({ ...manual, harga: v })} placeholder="Harga" className={inputDasar} />
        </div>
        <button
          disabled={!manual.nama || !manual.satuan}
          onClick={() => {
            jalan(() => simpanMaterial(projectId, { item_id: item.id, material_id: null, nama: manual.nama, satuan: manual.satuan, koef: angka(manual.koef) ?? 0, harga: angka(manual.harga) ?? 0, sumber: 'manual' }))
            setManual({ nama: '', satuan: '', koef: '', harga: '' })
          }}
          className={`${tombolTerang} mt-2`}
        >
          <PackagePlus size={15} /> Tambah
        </button>
      </div>
    </Modal>
  )
}

function BarisMaterial({ projectId, m, volume, satuanItem, jalan }: { projectId: string; m: Mat; volume: number; satuanItem: string; jalan: Jalan }) {
  const [koef, setKoef] = useState(String(m.koef).replace('.', ','))
  const [harga, setHarga] = useState(String(m.harga))
  const simpan = () => {
    const k = angka(koef)
    const h = angka(harga)
    if (k == null || h == null || (k === m.koef && h === m.harga)) return
    jalan(() => simpanMaterial(projectId, { ...m, koef: k, harga: h, sumber: m.sumber as 'manual' | 'saran' | 'database' }))
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-[18px] bg-white p-3 sm:grid-cols-[minmax(0,1.6fr)_90px_110px_minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{m.nama}</p>
        <p className="text-[11px] text-slate-400">
          {m.material_id ? (
            <span className="text-emerald-600">● database</span>
          ) : (
            <button onClick={() => jalan(() => daftarkanMaterial(projectId, m.id), `${m.nama} didaftarkan ke database Material.`)} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
              <Database size={11} /> Daftarkan ke database
            </button>
          )}
        </p>
      </div>
      <label className="hidden text-[11px] text-slate-400 sm:block">
        {m.satuan}/{satuanItem}
        <input value={koef} onChange={(e) => setKoef(e.target.value)} onBlur={simpan} className="mt-0.5 w-full rounded-lg border border-slate-900/10 px-2 py-1 text-sm text-slate-900" />
      </label>
      <label className="hidden text-[11px] text-slate-400 sm:block">
        Harga/{m.satuan}
        <InputAngka value={harga} onNilai={(v) => setHarga(v)} onBlur={simpan} className="mt-0.5 w-full rounded-lg border border-slate-900/10 px-2 py-1 text-sm text-slate-900" />
      </label>
      <p className="hidden text-right text-xs text-slate-500 sm:block">
        <span className="block font-semibold text-slate-900">{rp(m.koef * m.harga)}/{satuanItem}</span>
        butuh {fmt(m.koef * volume)} {m.satuan}
      </p>
      <button onClick={() => jalan(() => hapusMaterial(projectId, m.id))} className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Hapus">
        <Trash2 size={14} />
      </button>
    </div>
  )
}

function ModalItem({ projectId, awal, zona, onClose, jalan }: { projectId: string; awal: Partial<Item>; zona: Zona[]; onClose: () => void; jalan: Jalan }) {
  const [f, setF] = useState({
    zona_id: awal.zona_id ?? zona[0]?.id ?? '',
    uraian: awal.uraian ?? '',
    satuan: awal.satuan ?? 'm2',
    volume: awal.volume != null ? String(awal.volume).replace('.', ',') : '',
    harga: awal.harga_upah != null ? String(awal.harga_upah) : '',
    tulisan: awal.total_tulisan != null ? String(awal.total_tulisan) : '',
    catatan: awal.catatan ?? '',
    dicoret: !!awal.dicoret,
  })
  const vol = angka(f.volume) ?? 0
  const hg = angka(f.harga)
  return (
    <Modal onClose={onClose} judul={awal.id ? 'Ubah pekerjaan' : 'Tambah pekerjaan'} sub="Salin persis dari kertas tukang; aplikasi yang memeriksa hitungannya.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="col-span-2 sm:col-span-4">
          <span className="text-xs font-medium text-slate-600">Uraian</span>
          <input value={f.uraian} onChange={(e) => setF({ ...f, uraian: e.target.value })} className={`${inputDasar} mt-1`} autoFocus />
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Zona</span>
          <select value={f.zona_id} onChange={(e) => setF({ ...f, zona_id: e.target.value })} className={`${inputDasar} mt-1`}>
            {zona.map((z) => (
              <option key={z.id} value={z.id}>
                {z.kode} {z.nama ?? ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Satuan</span>
          <input list="satuan-borongan" value={f.satuan} onChange={(e) => setF({ ...f, satuan: e.target.value })} className={`${inputDasar} mt-1`} />
          <datalist id="satuan-borongan">
            {['m2', 'm', 'unit', 'titik', 'ls', 'm3'].map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Volume</span>
          <input inputMode="decimal" value={f.volume} onChange={(e) => setF({ ...f, volume: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Upah / satuan</span>
          <InputAngka value={f.harga} onNilai={(v) => setF({ ...f, harga: v })} placeholder="kosong = belum ada harga" className={`${inputDasar} mt-1`} />
        </label>
        <label className="col-span-2">
          <span className="text-xs font-medium text-slate-600">Total yang ditulis tukang (opsional)</span>
          <input inputMode="decimal" value={f.tulisan} onChange={(e) => setF({ ...f, tulisan: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <div className="col-span-2 flex items-end">
          <p className="w-full rounded-xl bg-white px-3 py-2.5 text-sm">
            Dihitung aplikasi: <b>{hg != null ? rp(Math.round(vol * hg)) : '—'}</b>
          </p>
        </div>
        <label className="col-span-2 sm:col-span-3">
          <span className="text-xs font-medium text-slate-600">Catatan</span>
          <input value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.dicoret} onChange={(e) => setF({ ...f, dicoret: e.target.checked })} /> Dicoret di kertas
        </label>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className={tombolTerang}>
          Batal
        </button>
        <button
          disabled={!f.uraian.trim()}
          onClick={() => {
            jalan(() =>
              simpanItem(projectId, {
                id: awal.id,
                sheet_id: awal.sheet_id!,
                zona_id: f.zona_id,
                uraian: f.uraian.trim(),
                satuan: f.satuan.trim() || 'ls',
                volume: vol,
                harga_upah: hg,
                total_tulisan: angka(f.tulisan),
                catatan: f.catatan || null,
                dicoret: f.dicoret,
                sort: awal.sort ?? 0,
              }),
            )
            onClose()
          }}
          className={tombolGelap}
        >
          <Check size={15} /> Simpan
        </button>
      </div>
    </Modal>
  )
}

function ModalZona({ projectId, awal, onClose, jalan }: { projectId: string; awal: Partial<Zona>; onClose: () => void; jalan: Jalan }) {
  const [f, setF] = useState({ kode: awal.kode ?? '', nama: awal.nama ?? '', lantai: awal.lantai ?? '', total: awal.total_tulisan != null ? String(awal.total_tulisan) : '', catatan: awal.catatan ?? '' })
  return (
    <Modal onClose={onClose} judul={awal.id ? `Zona ${awal.kode}` : 'Zona baru'} sub="Zona = huruf di kertas tukang. Nama ruang diisi setelah denah arsitek diterima.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label>
          <span className="text-xs font-medium text-slate-600">Kode</span>
          <input value={f.kode} onChange={(e) => setF({ ...f, kode: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <label className="sm:col-span-2">
          <span className="text-xs font-medium text-slate-600">Nama ruang</span>
          <input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} placeholder="mis. Dapur, Kamar utama" className={`${inputDasar} mt-1`} />
        </label>
        <label>
          <span className="text-xs font-medium text-slate-600">Lantai</span>
          <input value={f.lantai} onChange={(e) => setF({ ...f, lantai: e.target.value })} placeholder="Lantai 1" className={`${inputDasar} mt-1`} />
        </label>
        <label className="col-span-2">
          <span className="text-xs font-medium text-slate-600">Total zona yang ditulis tukang</span>
          <input inputMode="decimal" value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
        <label className="col-span-2">
          <span className="text-xs font-medium text-slate-600">Catatan</span>
          <input value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} className={`${inputDasar} mt-1`} />
        </label>
      </div>
      <div className="mt-5 flex justify-between gap-2">
        {awal.id ? (
          <button onClick={() => confirm(`Hapus zona ${awal.kode} beserta seluruh pekerjaannya?`) && (jalan(() => hapusZona(projectId, awal.id!)), onClose())} className="inline-flex items-center gap-1 text-sm font-semibold text-red-600">
            <Trash2 size={14} /> Hapus zona
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button onClick={onClose} className={tombolTerang}>
            Batal
          </button>
          <button
            onClick={() => {
              jalan(() =>
                simpanZona(projectId, {
                  id: awal.id,
                  sheet_id: awal.sheet_id!,
                  kode: f.kode,
                  nama: f.nama || null,
                  lantai: f.lantai || null,
                  total_tulisan: angka(f.total),
                  catatan: f.catatan || null,
                  sort: awal.sort ?? 0,
                }),
              )
              onClose()
            }}
            className={tombolGelap}
          >
            <Check size={15} /> Simpan
          </button>
        </div>
      </div>
    </Modal>
  )
}


function TabelMaterialZona({ baris, zonaId }: { baris: BarisMaterialZona[]; zonaId: string }) {
  if (!baris.length)
    return <p className="border-t border-slate-900/5 bg-amber-50/60 px-4 py-2.5 text-xs text-amber-800">Belum ada material di zona ini — buka tombol material di tiap pekerjaan, atau pakai “Isi material otomatis”.</p>
  const total = baris.reduce((t, r) => t + (r.perZona[zonaId] ?? 0) * r.harga, 0)
  return (
    <div className="border-t border-slate-900/5 bg-white/60 px-4 py-2.5">
      <table className="w-full text-xs">
        <tbody className="divide-y divide-slate-900/5">
          {baris.map((r) => (
            <tr key={r.kunci}>
              <td className="py-1.5 text-slate-700">{r.nama}</td>
              <td className="py-1.5 text-right font-semibold text-slate-900">
                {fmt(r.perZona[zonaId] ?? 0)} <span className="font-normal text-slate-400">{r.satuan}</span>
              </td>
              <td className="py-1.5 text-right text-slate-500">{rp((r.perZona[zonaId] ?? 0) * r.harga)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="pt-2 font-semibold text-slate-600">Total material zona</td>
            <td />
            <td className="pt-2 text-right font-semibold text-slate-900">{rp(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
