'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  BrickWall,
  CheckCircle2,
  ClipboardList,
  Drill,
  FileBadge,
  HandCoins,
  Package,
  Pencil,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import {
  hitungHarga,
  markupUntukTarget,
  diskonMaksimum,
  nilaiRisiko,
  biayaSatuan,
  KATEGORI_EXTRA,
  KELOMPOK_LABEL,
  TINGKAT_RISIKO,
  VARIABEL_RISIKO,
  type BarisRabInput,
  type ExtraInput,
  type HasilHarga,
  type KategoriExtra,
  type KelompokRingkas,
  type PengaturanHarga,
} from '@/lib/mesin-harga'
import type { NegotiationNote, ProjectCostExtra } from '@/types/database'
import {
  catatNegosiasi,
  hapusExtra,
  setMaterialKlien,
  simpanExtra,
  simpanPengaturanHarga,
  simpanRisiko,
} from '@/app/(dashboard)/projects/[id]/harga/actions'
import { AngkaInput, Panel, inputDasar, pctFmt, rp, rpRingkas, tombolGelap, tombolTerang } from './ui'

const IKON: Record<KelompokRingkas, React.ElementType> = {
  material: BrickWall,
  upah: HandCoins,
  alat: Drill,
  manajerial: ClipboardList,
  perijinan: FileBadge,
  lainnya: Package,
}

const STATUS_UI = {
  aman: { label: 'Margin aman', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30', icon: CheckCircle2 },
  di_bawah_target: { label: 'Di bawah target', cls: 'bg-amber-500/15 text-amber-300 ring-amber-400/30', icon: AlertTriangle },
  di_bawah_batas: { label: 'Di bawah batas bawah', cls: 'bg-red-500/20 text-red-300 ring-red-400/40', icon: ShieldAlert },
} as const

export default function MesinHargaClient({
  projectId,
  baris,
  extras,
  extrasRaw,
  pengaturan,
  risiko,
  notes,
  peralatan = [],
  rincianMaterial,
}: {
  rincianMaterial?: React.ReactNode
  peralatan?: { id: string; name: string; tarif: number; kondisi: string }[]
  projectId: string
  baris: BarisRabInput[]
  extras: ExtraInput[]
  extrasRaw: ProjectCostExtra[]
  pengaturan: PengaturanHarga
  risiko: Record<string, number>
  notes: NegotiationNote[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null)

  const [set, setSet] = useState<PengaturanHarga>(pengaturan)
  const [mk, setMk] = useState<Record<string, boolean>>(() => Object.fromEntries(baris.map((b) => [b.id, b.material_klien])))

  const barisEfektif = useMemo(() => baris.map((b) => ({ ...b, material_klien: !!mk[b.id] })), [baris, mk])
  const hasil = useMemo(() => hitungHarga(barisEfektif, extras, set), [barisEfektif, extras, set])

  const kotor = (Object.keys(pengaturan) as (keyof PengaturanHarga)[]).some((k) => pengaturan[k] !== set[k])
  const ubah = (k: keyof PengaturanHarga) => (v: number) => setSet((s) => ({ ...s, [k]: v }))

  const jalankan = (fn: () => Promise<{ ok: boolean; error?: string }>, sukses: string) =>
    start(async () => {
      const r = await fn()
      setPesan(r.ok ? { ok: true, text: sukses } : { ok: false, text: r.error ?? 'Gagal menyimpan' })
      if (r.ok) router.refresh()
    })

  const simpan = () =>
    jalankan(() => simpanPengaturanHarga(projectId, set), 'Pengaturan harga tersimpan.')

  const isiOtomatis = () => {
    const m = markupUntukTarget(barisEfektif, extras, set, set.target_margin_pct)
    if (!m) {
      setPesan({ ok: false, text: 'Target margin tidak bisa dicapai dengan struktur biaya ini.' })
      return
    }
    setSet((s) => ({ ...s, ...m }))
    setPesan({ ok: true, text: `Markup disesuaikan ke target ${pctFmt(set.target_margin_pct)} — tekan Simpan untuk menetapkan.` })
  }

  const toggleMk = (ids: string[], v: boolean) => {
    setMk((m) => ({ ...m, ...Object.fromEntries(ids.map((id) => [id, v])) }))
    start(async () => {
      const r = await setMaterialKlien(projectId, ids, v)
      if (!r.ok) {
        setMk((m) => ({ ...m, ...Object.fromEntries(ids.map((id) => [id, !v])) }))
        setPesan({ ok: false, text: r.error })
      } else router.refresh()
    })
  }

  const kosong = baris.length === 0 && extras.length === 0

  return (
    <div className="space-y-6">
      {pesan && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm ${
            pesan.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
          }`}
        >
          {pesan.text}
          <button onClick={() => setPesan(null)} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>
      )}

      {kosong && (
        <div className="glass rounded-[28px] p-6 text-sm text-slate-600">
          Belum ada baris RAB maupun biaya non-AHSP. Isi RAB di halaman proyek dulu, lalu kembali ke sini untuk
          menyusun harga jual.
        </div>
      )}

      <Ringkasan hasil={hasil} set={set} />

      <KartuKomponen hasil={hasil} set={set} />

      {rincianMaterial}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Panel
          title="Markup & beban"
          subtitle="Markup adalah laba per komponen. Overhead kantor & cadangan risiko dihitung dari HPP langsung dan ikut terbebankan ke tiap baris penawaran."
          aksi={
            <div className="flex flex-wrap gap-2">
              <button onClick={isiOtomatis} className={tombolTerang} disabled={pending}>
                <Wand2 size={15} /> Isi dari target {pctFmt(set.target_margin_pct)}
              </button>
              <button onClick={simpan} className={tombolGelap} disabled={pending || !kotor}>
                <Save size={15} /> {kotor ? 'Simpan' : 'Tersimpan'}
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <AngkaInput label="Markup material" value={set.markup_material} onChange={ubah('markup_material')} />
            <AngkaInput label="Markup upah" value={set.markup_upah} onChange={ubah('markup_upah')} />
            <AngkaInput label="Markup sewa alat (AHSP)" value={set.markup_alat} onChange={ubah('markup_alat')} />
            <AngkaInput label="Markup item tanpa AHSP" value={set.markup_lainnya} onChange={ubah('markup_lainnya')} />
            <AngkaInput label="Overhead kantor" value={set.overhead_kantor_pct} onChange={ubah('overhead_kantor_pct')} hint="dari HPP langsung" />
            <AngkaInput label="Cadangan risiko" value={set.contingency_pct} onChange={ubah('contingency_pct')} hint="dari HPP langsung" />
            <AngkaInput
              label="Fee material klien"
              value={set.fee_material_klien_pct}
              onChange={ubah('fee_material_klien_pct')}
              hint="% dari nilai material yg dibeli klien"
            />
            <AngkaInput label="PPN" value={set.ppn_percent} onChange={() => {}} hint="diatur di Pengaturan Proyek" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-[22px] bg-slate-900/[0.035] p-3 md:grid-cols-4">
            <AngkaInput label="Batas bawah margin" value={set.margin_floor_pct} onChange={ubah('margin_floor_pct')} hint="tidak boleh ditembus" />
            <AngkaInput label="Target margin" value={set.target_margin_pct} onChange={ubah('target_margin_pct')} hint="harga pembuka" />
            <div className="col-span-2 flex items-end text-xs leading-relaxed text-slate-500">
              Margin dihitung dari harga jual sebelum PPN. Overhead kantor sudah termasuk biaya, jadi batas bawah{' '}
              {pctFmt(set.margin_floor_pct)} berarti laba bersih setelah overhead.
            </div>
          </div>
        </Panel>

        <RisikoPanel projectId={projectId} awal={risiko} set={set} onTerapkan={(t, c) => setSet((s) => ({ ...s, target_margin_pct: t, contingency_pct: c }))} />
      </div>

      <ExtrasPanel projectId={projectId} extrasRaw={extrasRaw} set={set} hasil={hasil} peralatan={peralatan} />

      <MaterialKlienPanel baris={barisEfektif} mk={mk} onToggle={toggleMk} set={set} hasil={hasil} pending={pending} />

      <NegosiasiPanel
        projectId={projectId}
        baris={barisEfektif}
        extras={extras}
        set={set}
        hasil={hasil}
        notes={notes}
      />
    </div>
  )
}

// ------------------------------------------------------------------
function Ringkasan({ hasil, set }: { hasil: HasilHarga; set: PengaturanHarga }) {
  const st = STATUS_UI[hasil.status]
  const skala = Math.max(50, set.target_margin_pct + 15, Math.ceil(hasil.margin_pct / 10) * 10)
  const posisi = (v: number) => `${Math.min(100, Math.max(0, (v / skala) * 100))}%`

  return (
    <section className="relative overflow-hidden rounded-[32px] bg-slate-900 p-6 text-white shadow-[0_30px_60px_-30px_rgba(20,20,18,0.8)] md:p-8">
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand-500/35 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px]" />
      <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${st.cls}`}>
            <st.icon size={14} /> {st.label}
          </span>
          <p className="mt-5 text-sm text-white/60">Harga jual sebelum PPN</p>
          <p className="num-display mt-1 text-4xl md:text-5xl">{rp(hasil.harga_jual)}</p>
          <p className="mt-2 text-sm text-white/60">
            + PPN {pctFmt(set.ppn_percent)} = <span className="font-semibold text-white">{rp(hasil.total_dengan_ppn)}</span>
          </p>

          <div className="mt-8">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs text-white/60">Margin bersih</p>
                <p className="num-display text-3xl">{pctFmt(hasil.margin_pct)}</p>
              </div>
              <p className="text-right text-xs text-white/60">
                Markup atas biaya
                <br />
                <span className="text-sm font-semibold text-white">{pctFmt(hasil.markup_atas_biaya_pct)}</span>
              </p>
            </div>
            <div className="relative mt-3 h-3 rounded-full bg-white/10">
              <div
                className={`absolute inset-y-0 left-0 rounded-full transition-all duration-500 ${
                  hasil.status === 'di_bawah_batas'
                    ? 'bg-red-400'
                    : hasil.status === 'di_bawah_target'
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-r from-brand-400 to-emerald-400'
                }`}
                style={{ width: posisi(hasil.margin_pct) }}
              />
              {[
                { v: set.margin_floor_pct, l: 'Batas' },
                { v: set.target_margin_pct, l: 'Target' },
              ].map((m) => (
                <div key={m.l} className="absolute -top-1.5 bottom-[-6px] w-px bg-white/70" style={{ left: posisi(m.v) }}>
                  <span className="absolute left-1/2 top-[calc(100%+4px)] -translate-x-1/2 whitespace-nowrap text-[10px] text-white/60">
                    {m.l} {pctFmt(m.v, 0)}
                  </span>
                </div>
              ))}
            </div>
            <p
              className={`mt-9 rounded-xl px-3 py-2 text-xs leading-relaxed ${
                hasil.status === 'di_bawah_batas' ? 'bg-red-500/20 text-red-200' : hasil.status === 'di_bawah_target' ? 'bg-amber-400/10 text-amber-100' : 'bg-emerald-400/10 text-emerald-100'
              }`}
            >
              {hasil.status === 'di_bawah_batas'
                ? `Surat penawaran TIDAK bisa dicetak / diunduh PDF selama margin di bawah batas ${pctFmt(set.margin_floor_pct, 0)}. Naikkan markup sampai harga jual ≥ ${rpRingkas(hasil.harga_minimum)}.`
                : hasil.status === 'di_bawah_target'
                  ? `Penawaran sudah bisa dicetak (di atas batas ${pctFmt(set.margin_floor_pct, 0)}), tapi masih di bawah target ${pctFmt(set.target_margin_pct, 0)}. Ingat: markup dihitung dari HPP, sedangkan overhead & cadangan ikut mengurangi margin — pakai "Isi dari target" untuk mengisi markup yang tepat.`
                  : `Aman — penawaran siap dicetak.`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 self-start">
          {[
            { l: 'HPP langsung', v: hasil.hpp_langsung },
            { l: `Overhead kantor ${pctFmt(set.overhead_kantor_pct, 1)}`, v: hasil.overhead },
            { l: `Cadangan risiko ${pctFmt(set.contingency_pct, 1)}`, v: hasil.cadangan },
            { l: 'Total biaya', v: hasil.total_biaya, kuat: true },
            { l: 'Laba bersih', v: hasil.laba, kuat: true, brand: true },
            { l: `Harga minimum (batas ${pctFmt(set.margin_floor_pct, 0)})`, v: hasil.harga_minimum },
          ].map((k) => (
            <div key={k.l} className={`rounded-2xl p-3.5 ${k.brand ? 'bg-brand-500' : 'bg-white/[0.07]'}`}>
              <p className={`text-[11px] ${k.brand ? 'text-white/85' : 'text-white/55'}`}>{k.l}</p>
              <p className={`mt-1 ${k.kuat ? 'text-lg font-semibold' : 'text-base font-medium'}`}>{rpRingkas(k.v)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ------------------------------------------------------------------
function KartuKomponen({ hasil, set }: { hasil: HasilHarga; set: PengaturanHarga }) {
  const urut: KelompokRingkas[] = ['material', 'upah', 'alat', 'manajerial', 'perijinan', 'lainnya']
  const tampil = urut.filter((k) => k !== 'lainnya' || hasil.per_kelompok.lainnya.hpp > 0)
  const totalHpp = hasil.hpp_langsung || 1

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {tampil.map((k) => {
        const d = hasil.per_kelompok[k]
        const Icon = IKON[k]
        const laba = d.jual - d.hpp
        return (
          <div key={k} className="glass rounded-[24px] p-4">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-700">
                <Icon size={17} />
              </span>
              <span className="text-[11px] font-medium text-slate-400">{pctFmt((d.hpp / totalHpp) * 100, 0)} HPP</span>
            </div>
            <p className="mt-3 text-sm font-medium text-slate-800">{KELOMPOK_LABEL[k]}</p>
            <p className="num-display mt-1 text-xl text-slate-900">{rpRingkas(d.hpp)}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              laba <span className="font-semibold text-emerald-700">{rpRingkas(laba)}</span>
              {d.hpp > 0 && <> · {pctFmt((laba / d.hpp) * 100, 1)}</>}
            </p>
          </div>
        )
      })}
      {hasil.nilai_material_klien > 0 && (
        <div className="col-span-2 rounded-[24px] border border-dashed border-brand-300 bg-brand-50/70 p-4 md:col-span-3 xl:col-span-6">
          <p className="text-sm text-slate-700">
            Material dibeli klien senilai <b>{rp(hasil.nilai_material_klien)}</b> dikeluarkan dari HPP. Fee pengelolaan{' '}
            {pctFmt(set.fee_material_klien_pct)} = <b className="text-brand-700">{rp(hasil.fee_material_klien)}</b> masuk
            ke penawaran sebagai laba.
          </p>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------
function RisikoPanel({
  projectId,
  awal,
  set,
  onTerapkan,
}: {
  projectId: string
  awal: Record<string, number>
  set: PengaturanHarga
  onTerapkan: (target: number, cadangan: number) => void
}) {
  const router = useRouter()
  const [skor, setSkor] = useState<Record<string, number>>(awal)
  const [pending, start] = useTransition()
  const [info, setInfo] = useState<string | null>(null)
  const n = nilaiRisiko(skor)
  const saran = n.tingkat ? TINGKAT_RISIKO[n.tingkat] : null

  const simpan = (terapkan: boolean) =>
    start(async () => {
      const r = await simpanRisiko(
        projectId,
        skor,
        terapkan && saran ? { target_margin_pct: Math.max(saran.targetMargin, set.margin_floor_pct), contingency_pct: saran.cadangan } : undefined,
      )
      if (r.ok) {
        if (terapkan && saran) onTerapkan(Math.max(saran.targetMargin, set.margin_floor_pct), saran.cadangan)
        setInfo(terapkan ? 'Skor risiko & saran tersimpan.' : 'Skor risiko tersimpan.')
        router.refresh()
      } else setInfo(r.error)
    })

  const warna = ['bg-emerald-500', 'bg-amber-400', 'bg-red-500']

  return (
    <Panel title="Skor risiko proyek" subtitle="12 variabel menentukan target margin dan cadangan risiko.">
      <div className="space-y-2">
        {VARIABEL_RISIKO.map((v) => (
          <div key={v.key} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs text-slate-700" title={v.label}>
              {v.label}
            </span>
            <div className="flex shrink-0 gap-1">
              {v.pilihan.map((p, i) => {
                const aktif = skor[v.key] === i + 1
                return (
                  <button
                    key={p}
                    type="button"
                    title={p}
                    onClick={() => setSkor((s) => ({ ...s, [v.key]: aktif ? 0 : i + 1 }))}
                    className={`h-7 w-[58px] truncate rounded-full px-2 text-[10.5px] font-medium transition ${
                      aktif ? `${warna[i]} text-white shadow` : 'bg-slate-900/[0.05] text-slate-500 hover:bg-slate-900/10'
                    }`}
                  >
                    {['Rendah', 'Sedang', 'Tinggi'][i]}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-[20px] bg-slate-900/[0.04] p-3.5 text-sm">
        {saran ? (
          <p className="text-slate-700">
            Risiko <b>{saran.label}</b> ({n.terisi}/12 terisi) → saran target margin <b>{pctFmt(saran.targetMargin)}</b>,
            cadangan <b>{pctFmt(saran.cadangan)}</b>.
          </p>
        ) : (
          <p className="text-slate-500">Isi variabel di atas untuk mendapat saran target margin.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={tombolTerang} disabled={pending} onClick={() => simpan(false)}>
            Simpan skor
          </button>
          <button className={tombolGelap} disabled={pending || !saran} onClick={() => simpan(true)}>
            <Sparkles size={15} /> Terapkan saran
          </button>
        </div>
        {info && <p className="mt-2 text-xs text-slate-500">{info}</p>}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">Klik pilihan yang aktif sekali lagi untuk mengosongkannya. Arahkan kursor untuk melihat arti tiap tingkat.</p>
    </Panel>
  )
}

// ------------------------------------------------------------------
const EXTRA_KOSONG = { kategori: 'pengawasan' as KategoriExtra, name: '', qty: 1, unit: 'ls', unit_cost: 0, markup_pct: 20, notes: '', equipment_id: null as string | null }

function ExtrasPanel({
  projectId,
  extrasRaw,
  set,
  hasil,
  peralatan,
}: {
  peralatan: { id: string; name: string; tarif: number; kondisi: string }[]
  projectId: string
  extrasRaw: ProjectCostExtra[]
  set: PengaturanHarga
  hasil: HasilHarga
}) {
  const router = useRouter()
  const [form, setForm] = useState<(typeof EXTRA_KOSONG & { id?: string }) | null>(null)
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const jualPer = new Map(hasil.baris.filter((b) => b.jenis === 'extra').map((b) => [b.ref, b.jumlah]))

  const simpan = () =>
    form &&
    start(async () => {
      const r = await simpanExtra(projectId, form)
      if (r.ok) {
        setForm(null)
        setErr(null)
        router.refresh()
      } else setErr(r.error)
    })

  const hapus = (id: string) =>
    start(async () => {
      const r = await hapusExtra(projectId, id)
      if (r.ok) router.refresh()
      else setErr(r.error)
    })

  const kelompok = (['pengawasan', 'gambar_kerja', 'perijinan', 'sewa_alat', 'lainnya'] as KategoriExtra[]).map((k) => ({
    k,
    rows: extrasRaw.filter((e) => e.kategori === k),
  }))

  return (
    <Panel
      title="Manajerial, perijinan & sewa alat"
      subtitle="Biaya di luar AHSP. Pengawasan dan instruksi gambar kerja dipisah supaya durasi proyek terlihat menggerus atau tidak."
      aksi={
        <button className={tombolGelap} onClick={() => setForm({ ...EXTRA_KOSONG })}>
          <Plus size={15} /> Tambah biaya
        </button>
      }
    >
      {form && (
        <div className="mb-4 grid grid-cols-2 gap-3 rounded-[22px] bg-white/80 p-4 md:grid-cols-7">
          <label className="col-span-2 block md:col-span-1">
            <span className="text-xs font-medium text-slate-600">Kategori</span>
            <select
              value={form.kategori}
              onChange={(e) => {
                const k = e.target.value as KategoriExtra
                setForm({ ...form, kategori: k, markup_pct: form.id ? form.markup_pct : KATEGORI_EXTRA[k].markupBawaan })
              }}
              className={`${inputDasar} mt-1`}
            >
              {Object.entries(KATEGORI_EXTRA).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          {form.kategori === 'sewa_alat' && peralatan.length > 0 && (
            <label className="col-span-2 block md:col-span-7">
              <span className="text-xs font-medium text-slate-600">Ambil dari database Peralatan (alat sendiri, tarif internal)</span>
              <select
                value={form.equipment_id ?? ''}
                onChange={(e) => {
                  const eq = peralatan.find((x) => x.id === e.target.value)
                  setForm(
                    eq
                      ? { ...form, equipment_id: eq.id, name: `Sewa ${eq.name}`, unit: 'hari', unit_cost: eq.tarif || form.unit_cost }
                      : { ...form, equipment_id: null },
                  )
                }}
                className={`${inputDasar} mt-1`}
              >
                <option value="">— alat sewa dari luar (isi manual) —</option>
                {peralatan.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.tarif ? `${rp(x.tarif)}/hari` : 'tarif belum diisi'} · {x.kondisi}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="col-span-2 block">
            <span className="text-xs font-medium text-slate-600">Nama biaya</span>
            <input
              value={form.name}
              placeholder={KATEGORI_EXTRA[form.kategori].contoh}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={`${inputDasar} mt-1`}
            />
          </label>
          <AngkaInput label="Jumlah" value={form.qty} onChange={(v) => setForm({ ...form, qty: v })} suffix="" step={1} />
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Satuan</span>
            <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={`${inputDasar} mt-1`} />
          </label>
          <AngkaInput label="Biaya satuan" value={form.unit_cost} onChange={(v) => setForm({ ...form, unit_cost: v })} suffix="Rp" step={1000} />
          <AngkaInput label="Markup" value={form.markup_pct} onChange={(v) => setForm({ ...form, markup_pct: v })} />
          <div className="col-span-2 flex items-center justify-between gap-2 md:col-span-7">
            <p className="text-xs text-slate-500">
              HPP {rp(form.qty * form.unit_cost)} → harga jual ±{' '}
              {rp(form.qty * form.unit_cost * (1 + form.markup_pct / 100 + (set.overhead_kantor_pct + set.contingency_pct) / 100))}
            </p>
            <div className="flex gap-2">
              <button className={tombolTerang} onClick={() => setForm(null)}>
                Batal
              </button>
              <button className={tombolGelap} onClick={simpan} disabled={pending}>
                <Save size={15} /> Simpan
              </button>
            </div>
          </div>
          {err && <p className="col-span-2 text-sm text-red-600 md:col-span-7">{err}</p>}
        </div>
      )}

      {extrasRaw.length === 0 && !form ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(['pengawasan', 'gambar_kerja', 'perijinan', 'sewa_alat'] as KategoriExtra[]).map((k) => (
            <button
              key={k}
              onClick={() => setForm({ ...EXTRA_KOSONG, kategori: k, markup_pct: KATEGORI_EXTRA[k].markupBawaan, name: KATEGORI_EXTRA[k].contoh })}
              className="rounded-[20px] border border-dashed border-slate-900/15 p-4 text-left transition hover:border-brand-400 hover:bg-white/70"
            >
              <p className="text-sm font-semibold text-slate-800">+ {KATEGORI_EXTRA[k].label}</p>
              <p className="mt-1 text-xs text-slate-500">mis. {KATEGORI_EXTRA[k].contoh}</p>
            </button>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Biaya</th>
                <th className="px-3 py-2 text-right font-medium">Volume</th>
                <th className="px-3 py-2 text-right font-medium">HPP</th>
                <th className="px-3 py-2 text-right font-medium">Markup</th>
                <th className="px-3 py-2 text-right font-medium">Harga jual</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {kelompok
                .filter((g) => g.rows.length > 0)
                .map((g) => (
                  <FragmentGroup key={g.k} label={KATEGORI_EXTRA[g.k].label}>
                    {g.rows.map((e) => (
                      <tr key={e.id} className="border-t border-slate-900/[0.05]">
                        <td className="px-3 py-2.5 text-slate-800">{e.name}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">
                          {Number(e.qty).toLocaleString('id-ID')} {e.unit} × {rp(Number(e.unit_cost))}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-800">{rp(Number(e.qty) * Number(e.unit_cost))}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{pctFmt(Number(e.markup_pct))}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{rp(jualPer.get(e.id) ?? 0)}</td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            title="Ubah"
                            onClick={() =>
                              setForm({
                                id: e.id,
                                kategori: e.kategori,
                                name: e.name,
                                qty: Number(e.qty),
                                unit: e.unit,
                                unit_cost: Number(e.unit_cost),
                                markup_pct: Number(e.markup_pct),
                                notes: e.notes ?? '',
                                equipment_id: (e as ProjectCostExtra & { equipment_id?: string | null }).equipment_id ?? null,
                              })
                            }
                            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-900/5 hover:text-slate-800"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            title="Hapus"
                            disabled={pending}
                            onClick={() => confirm(`Hapus "${e.name}"?`) && hapus(e.id)}
                            className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </FragmentGroup>
                ))}
            </tbody>
          </table>
        </div>
      )}
      {err && !form && <p className="mt-2 text-sm text-red-600">{err}</p>}
    </Panel>
  )
}

function FragmentGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <tr>
        <td colSpan={6} className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </td>
      </tr>
      {children}
    </>
  )
}

// ------------------------------------------------------------------
function MaterialKlienPanel({
  baris,
  mk,
  onToggle,
  set,
  hasil,
  pending,
}: {
  baris: BarisRabInput[]
  mk: Record<string, boolean>
  onToggle: (ids: string[], v: boolean) => void
  set: PengaturanHarga
  hasil: HasilHarga
  pending: boolean
}) {
  const denganMaterial = baris.filter((b) => (b.rincian?.material ?? 0) > 0)
  const semua = denganMaterial.length > 0 && denganMaterial.every((b) => mk[b.id])

  return (
    <Panel
      title="Material: include atau dibeli klien"
      subtitle={`Centang baris yang materialnya dibelanjakan sendiri oleh klien. Harga ke klien turun, tapi GoStruc tetap mengambil fee pengelolaan ${pctFmt(set.fee_material_klien_pct)}.`}
      aksi={
        denganMaterial.length > 0 && (
          <button className={tombolTerang} disabled={pending} onClick={() => onToggle(denganMaterial.map((b) => b.id), !semua)}>
            {semua ? 'Semua include' : 'Semua dibeli klien'}
          </button>
        )
      }
    >
      {denganMaterial.length === 0 ? (
        <p className="text-sm text-slate-500">Belum ada baris RAB yang punya komponen material dari AHSP.</p>
      ) : (
        <div className="max-h-[420px] overflow-auto rounded-[20px] bg-white/60">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="sticky top-0 bg-[#f6f6f3] text-left text-xs text-slate-500">
              <tr>
                <th className="w-12 px-3 py-2.5" />
                <th className="px-3 py-2.5 font-medium">Pekerjaan</th>
                <th className="px-3 py-2.5 text-right font-medium">Volume</th>
                <th className="px-3 py-2.5 text-right font-medium">Nilai material</th>
                <th className="px-3 py-2.5 text-right font-medium">Harga jual baris</th>
              </tr>
            </thead>
            <tbody>
              {denganMaterial.map((b) => {
                const s = biayaSatuan({ ...b, material_klien: false })
                const jual = hasil.baris.find((x) => x.ref === b.id)?.jumlah ?? 0
                const on = !!mk[b.id]
                return (
                  <tr key={b.id} className={`border-t border-slate-900/[0.05] ${on ? 'bg-brand-50/60' : ''}`}>
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={pending}
                        onChange={(e) => onToggle([b.id], e.target.checked)}
                        className="h-4 w-4"
                        aria-label={`Material ${b.name} dibeli klien`}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-slate-800">{b.name}</p>
                      {on && <p className="text-[11px] font-medium text-brand-700">material oleh pemilik</p>}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {b.volume.toLocaleString('id-ID')} {b.unit}
                    </td>
                    <td className={`px-3 py-2.5 text-right ${on ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                      {rp(s.material * b.volume)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{rp(jual)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

// ------------------------------------------------------------------
function NegosiasiPanel({
  projectId,
  baris,
  extras,
  set,
  hasil,
  notes,
}: {
  projectId: string
  baris: BarisRabInput[]
  extras: ExtraInput[]
  set: PengaturanHarga
  hasil: HasilHarga
  notes: NegotiationNote[]
}) {
  const router = useRouter()
  const [diminta, setDiminta] = useState<number>(0)
  const [pending, start] = useTransition()
  const [catat, setCatat] = useState({ permintaan_klien: '', tekanan: 'sedang' as 'rendah' | 'sedang' | 'tinggi', opsi_ditawarkan: '', hasil: '' })
  const [info, setInfo] = useState<string | null>(null)

  const dmax = diskonMaksimum(hasil)
  const hargaTawar = diminta > 0 ? diminta : 0
  const diskonPct = hargaTawar > 0 && hasil.harga_jual > 0 ? ((hasil.harga_jual - hargaTawar) / hasil.harga_jual) * 100 : 0
  const sim = hargaTawar > 0 ? hitungHarga(baris, extras, set, { diskon_pct: Math.max(0, diskonPct) }) : null

  // Opsi pengurangan lingkup: pindahkan material ke klien, satu per satu dari nilai terbesar
  const opsiLingkup = useMemo(() => {
    const calon = baris
      .filter((b) => !b.material_klien && (b.rincian?.material ?? 0) > 0)
      .map((b) => {
        const h = hitungHarga(
          baris.map((x) => (x.id === b.id ? { ...x, material_klien: true } : x)),
          extras,
          set,
        )
        return { b, turun: hasil.harga_jual - h.harga_jual, margin: h.margin_pct }
      })
      .sort((a, b) => b.turun - a.turun)
    return calon.slice(0, 5)
  }, [baris, extras, set, hasil.harga_jual])

  const simpanCatatan = () =>
    start(async () => {
      const r = await catatNegosiasi(projectId, {
        ...catat,
        harga_sebelum: hasil.harga_jual,
        harga_sesudah: hargaTawar > 0 ? hargaTawar : null,
        margin_sesudah_pct: sim ? Math.round(sim.margin_pct * 100) / 100 : null,
      })
      if (r.ok) {
        setCatat({ permintaan_klien: '', tekanan: 'sedang', opsi_ditawarkan: '', hasil: '' })
        setInfo('Catatan negosiasi tersimpan.')
        router.refresh()
      } else setInfo(r.error)
    })

  return (
    <Panel
      title="Simulasi negosiasi"
      subtitle="Ketik harga yang diminta klien. Kalau menembus batas bawah, tawarkan pengurangan lingkup — bukan potongan margin."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <AngkaInput label="Harga yang diminta klien (sebelum PPN)" value={diminta} onChange={setDiminta} suffix="Rp" step={100000} />
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-emerald-50 p-3">
              <p className="text-[11px] text-emerald-700">1 · Kurangi lingkup</p>
              <p className="mt-1 text-xs text-emerald-900">lihat daftar di kanan</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-3">
              <p className="text-[11px] text-amber-700">2 · Diskon maksimum</p>
              <p className="mt-1 text-sm font-semibold text-amber-900">{pctFmt(dmax)}</p>
            </div>
            <div className="rounded-2xl bg-red-50 p-3">
              <p className="text-[11px] text-red-700">3 · Harga mati</p>
              <p className="mt-1 text-sm font-semibold text-red-900">{rpRingkas(hasil.harga_minimum)}</p>
            </div>
          </div>
          {sim && (
            <div
              className={`rounded-[20px] p-4 text-sm ${
                sim.status === 'di_bawah_batas' ? 'bg-red-50 text-red-800' : sim.status === 'di_bawah_target' ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'
              }`}
            >
              Diskon {pctFmt(diskonPct)} → margin <b>{pctFmt(sim.margin_pct)}</b>, laba <b>{rp(sim.laba)}</b>.
              {sim.status === 'di_bawah_batas' && (
                <> Harga ini menembus batas bawah {pctFmt(set.margin_floor_pct)} — jangan diterima tanpa pengurangan lingkup.</>
              )}
            </div>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Opsi pengurangan lingkup</p>
          {opsiLingkup.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Tidak ada material yang bisa dialihkan ke klien.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {opsiLingkup.map((o) => (
                <li key={o.b.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 px-3.5 py-2.5 text-sm">
                  <span className="min-w-0 truncate text-slate-700">Material &ldquo;{o.b.name}&rdquo; dibeli klien</span>
                  <span className="shrink-0 text-right text-xs">
                    <span className="font-semibold text-slate-900">−{rpRingkas(o.turun)}</span>
                    <span className="block text-emerald-700">margin {pctFmt(o.margin)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-slate-400">Terapkan lewat panel &ldquo;Material: include atau dibeli klien&rdquo; di atas.</p>
        </div>
      </div>

      <div className="mt-6 border-t border-slate-900/[0.06] pt-5">
        <p className="text-sm font-semibold text-slate-800">Catat negosiasi</p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            placeholder="Permintaan klien (mis. minta turun 10%)"
            value={catat.permintaan_klien}
            onChange={(e) => setCatat({ ...catat, permintaan_klien: e.target.value })}
            className={`${inputDasar} md:col-span-2`}
          />
          <select value={catat.tekanan} onChange={(e) => setCatat({ ...catat, tekanan: e.target.value as 'rendah' })} className={inputDasar}>
            <option value="rendah">Tekanan rendah</option>
            <option value="sedang">Tekanan sedang</option>
            <option value="tinggi">Tekanan tinggi</option>
          </select>
          <button className={tombolGelap} disabled={pending} onClick={simpanCatatan}>
            <Save size={15} /> Simpan catatan
          </button>
          <input
            placeholder="Opsi yang ditawarkan"
            value={catat.opsi_ditawarkan}
            onChange={(e) => setCatat({ ...catat, opsi_ditawarkan: e.target.value })}
            className={`${inputDasar} md:col-span-2`}
          />
          <input
            placeholder="Hasil / keputusan klien"
            value={catat.hasil}
            onChange={(e) => setCatat({ ...catat, hasil: e.target.value })}
            className={`${inputDasar} md:col-span-2`}
          />
        </div>
        {info && <p className="mt-2 text-xs text-slate-500">{info}</p>}

        {notes.length > 0 && (
          <ul className="mt-4 space-y-2">
            {notes.map((n) => (
              <li key={n.id} className="rounded-2xl bg-white/70 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">{n.permintaan_klien}</span>
                  <span className="text-xs text-slate-400">
                    {new Date(n.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })} · tekanan {n.tekanan}
                  </span>
                </div>
                {(n.opsi_ditawarkan || n.hasil) && (
                  <p className="mt-1 text-xs text-slate-500">
                    {n.opsi_ditawarkan && <>Opsi: {n.opsi_ditawarkan}. </>}
                    {n.hasil && <>Hasil: {n.hasil}.</>}
                  </p>
                )}
                {n.harga_sesudah != null && (
                  <p className="mt-1 text-xs text-slate-500">
                    {rp(Number(n.harga_sebelum))} → {rp(Number(n.harga_sesudah))}
                    {n.margin_sesudah_pct != null && <> · margin {pctFmt(Number(n.margin_sesudah_pct))}</>}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
