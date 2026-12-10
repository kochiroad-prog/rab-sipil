'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AppWindow,
  BrickWall,
  Columns3,
  DoorOpen,
  Droplets,
  Fan,
  Flag,
  Grid3x3,
  Hash,
  House,
  Layers,
  LibraryBig,
  Minus,
  Paintbrush,
  PanelTop,
  PenLine,
  Search,
  Square,
  Trash2,
  WandSparkles,
  X,
  Zap,
  Fence,
  TreePine,
} from 'lucide-react'
import AhspCombobox, { type AhspOption } from '@/components/AhspCombobox'
import {
  KATEGORI,
  KATEGORI_BY_KEY,
  PARAM_KOLOM,
  PRESET,
  PRESET_BY_KEY,
  cocokkanAhsp,
  kontribusiMark,
  paramEfektif,
  satuanTurunanCocok,
  type KategoriKey,
  type MarkPustaka,
  type PresetDef,
} from '@/lib/takeoff-pustaka'
import type { TipeUkur } from '@/lib/takeoff-ukur'

/** Lucide belum punya ikon tangga — digambar sendiri, dengan antarmuka yang sama (size). */
function IkonTangga({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 20h5v-5h5v-5h5V5h3" />
      <path d="M3 20V9" opacity={0.35} />
    </svg>
  )
}

export const IKON_KATEGORI: Record<string, React.ElementType> = {
  flag: Flag,
  columns: Columns3,
  brick: BrickWall,
  grid: Grid3x3,
  panel: PanelTop,
  roof: House,
  door: DoorOpen,
  window: AppWindow,
  droplet: Droplets,
  zap: Zap,
  fan: Fan,
  brush: Paintbrush,
  fence: Fence,
  tree: TreePine,
  stairs: IkonTangga,
}

export const IKON_TIPE: Record<TipeUkur, React.ElementType> = {
  panjang: Minus,
  luas: Square,
  jumlah: Hash,
  dinding: PenLine,
  plat: Layers,
}

const TIPE_KATA: Record<TipeUkur, string> = {
  panjang: 'Telusuri garis',
  luas: 'Gambar bidang',
  jumlah: 'Klik titik',
  dinding: 'Telusuri dinding',
  plat: 'Gambar plat',
}

const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })

export function IkonKategori({ kategori, size = 18 }: { kategori: string | null | undefined; size?: number }) {
  const k = kategori ? KATEGORI_BY_KEY.get(kategori as KategoriKey) : undefined
  const I = k ? (IKON_KATEGORI[k.ikon] ?? Square) : Square
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl"
      style={{ background: `${k?.warna ?? '#64748b'}1a`, color: k?.warna ?? '#64748b', width: size + 14, height: size + 14 }}
    >
      <I size={size} />
    </span>
  )
}

function Modal({ onClose, children, lebar = 'max-w-5xl' }: { onClose: () => void; children: React.ReactNode; lebar?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        className={`flex max-h-[92vh] w-full ${lebar} flex-col overflow-hidden rounded-t-[28px] bg-[#f7f6f2] shadow-2xl sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

/* =====================================================================
 * Pustaka pekerjaan — pilih jenis pekerjaan sebelum mengukur
 * ===================================================================== */
export function PustakaModal({
  onClose,
  onPilih,
  aktif,
}: {
  onClose: () => void
  onPilih: (preset: PresetDef) => void
  aktif: string | null
}) {
  const [kat, setKat] = useState<KategoriKey | 'semua'>(aktif ? (PRESET_BY_KEY.get(aktif)?.kategori ?? 'semua') : 'semua')
  const [q, setQ] = useState('')
  const daftar = useMemo(() => {
    const kata = q.trim().toLowerCase()
    return PRESET.filter(
      (p) =>
        (kat === 'semua' || p.kategori === kat) &&
        (!kata || `${p.label} ${p.deskripsi} ${p.turunan.map((t) => t.label).join(' ')}`.toLowerCase().includes(kata)),
    )
  }, [kat, q])

  return (
    <Modal onClose={onClose}>
      <div className="flex items-start justify-between gap-4 border-b border-slate-900/5 bg-white px-6 py-5">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-[var(--shadow-glow)]">
            <LibraryBig size={20} />
          </span>
          <div>
            <p className="text-lg font-semibold text-slate-900">Pustaka pekerjaan</p>
            <p className="text-sm text-slate-500">
              Pilih jenis pekerjaan, lalu ukur di denah. Satu ukuran langsung menghasilkan semua item turunannya.
            </p>
          </div>
        </div>
        <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup">
          <X size={18} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        {/* kategori */}
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-900/5 bg-white/60 p-3 sm:w-56 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r">
          <button
            onClick={() => setKat('semua')}
            className={`flex shrink-0 items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-sm font-medium transition ${kat === 'semua' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
              <LibraryBig size={16} />
            </span>
            Semua
            <span className="ml-auto text-xs opacity-60">{PRESET.length}</span>
          </button>
          {KATEGORI.map((k) => {
            const I = IKON_KATEGORI[k.ikon] ?? Square
            const n = PRESET.filter((p) => p.kategori === k.key).length
            const on = kat === k.key
            return (
              <button
                key={k.key}
                onClick={() => setKat(k.key)}
                className={`flex shrink-0 items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-sm font-medium transition ${on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/80'}`}
                style={on ? { boxShadow: `inset 3px 0 0 ${k.warna}` } : undefined}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: `${k.warna}1a`, color: k.warna }}>
                  <I size={16} />
                </span>
                {k.label}
                <span className="ml-auto text-xs text-slate-400">{n}</span>
              </button>
            )
          })}
        </nav>

        {/* kartu */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <label className="mb-4 flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-white px-3.5 py-2.5 text-sm">
            <Search size={15} className="text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari pekerjaan: keramik, pipa, kusen, atap…" className="w-full border-0 bg-transparent p-0 shadow-none outline-none focus:shadow-none focus:outline-none focus:ring-0" autoFocus />
          </label>
          {kat !== 'semua' && (
            <p className="mb-3 text-xs text-slate-500">{KATEGORI_BY_KEY.get(kat)?.ringkas}</p>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {daftar.map((p) => {
              const k = KATEGORI_BY_KEY.get(p.kategori)!
              const TI = IKON_TIPE[p.tipe]
              const on = aktif === p.key
              return (
                <button
                  key={p.key}
                  onClick={() => onPilih(p)}
                  className={`group flex flex-col rounded-[22px] border bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg ${on ? 'border-brand-400 ring-2 ring-brand-200' : 'border-slate-900/5'}`}
                >
                  <div className="flex items-start gap-3">
                    <IkonKategori kategori={p.kategori} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: k.warna }}>
                        {k.label}
                      </p>
                      <p className="font-semibold leading-snug text-slate-900">{p.label}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">{p.deskripsi}</p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {p.turunan.map((t) => (
                      <span key={t.kunci} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] text-slate-600">
                        {t.label} · {t.satuan}
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <TI size={13} /> {TIPE_KATA[p.tipe]}
                    </span>
                    <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white transition group-hover:bg-brand-500">
                      {on ? 'Sedang dipakai' : 'Pakai alat'}
                    </span>
                  </div>
                </button>
              )
            })}
            {daftar.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate-500">Tidak ada pekerjaan yang cocok.</p>}
          </div>
        </div>
      </div>
    </Modal>
  )
}

/* =====================================================================
 * Kartu pekerjaan — popup detail satu ukuran
 * ===================================================================== */
export type MarkKartu = MarkPustaka & { sheet_id: string; warna: string }

export function KartuPekerjaan({
  mark,
  pxPerM,
  ahspItems,
  bukaanLembar,
  onClose,
  onUbah,
  onHapus,
}: {
  mark: MarkKartu
  pxPerM: number | null
  ahspItems: AhspOption[]
  /** Total bukaan pintu/jendela yang diukur di lembar yang sama (m²). */
  bukaanLembar: number
  onClose: () => void
  onUbah: (patch: Partial<MarkKartu>) => void
  onHapus: () => void
}) {
  const preset = mark.preset ? PRESET_BY_KEY.get(mark.preset) : undefined
  const kat = preset ? KATEGORI_BY_KEY.get(preset.kategori) : undefined
  const ahspById = useMemo(() => new Map(ahspItems.map((a) => [a.id, a])), [ahspItems])
  const kontribusi = kontribusiMark(mark, pxPerM)
  const p = preset ? paramEfektif(mark, preset) : {}
  const cocokTipe = PRESET.filter((x) => x.tipe === mark.tipe)

  const ubahParam = (key: string, v: number) => {
    const kol = PARAM_KOLOM[key]
    if (kol) onUbah({ [kol]: v } as Partial<MarkKartu>)
    else onUbah({ params: { ...(mark.params ?? {}), [key]: v } })
  }
  const tautkanSemua = () => {
    if (!preset) return
    const t: Record<string, string> = { ...(mark.tautan ?? {}) }
    for (const tr of preset.turunan) {
      if (t[tr.kunci]) continue
      const a = cocokkanAhsp(tr, ahspItems)
      if (a) t[tr.kunci] = a.id
    }
    onUbah({ tautan: t })
  }
  const belumTertaut = preset ? preset.turunan.filter((t) => !mark.tautan?.[t.kunci]).length : mark.ahsp_item_id ? 0 : 1

  return (
    <Modal onClose={onClose} lebar="max-w-3xl">
      {/* kepala berwarna kategori */}
      <div className="relative overflow-hidden px-6 pb-5 pt-6 text-white" style={{ background: `linear-gradient(135deg, ${kat?.warna ?? '#141412'}, #141412 120%)` }}>
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white/80 hover:bg-white/20" aria-label="Tutup">
          <X size={16} />
        </button>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
          {kat?.label ?? 'Ukuran bebas'} · {TIPE_KATA[mark.tipe]}
        </p>
        <input
          defaultValue={mark.label}
          onBlur={(e) => e.target.value !== mark.label && onUbah({ label: e.target.value })}
          className="mt-1 w-full bg-transparent text-2xl font-semibold outline-none placeholder:text-white/50"
        />
        <p className="mt-0.5 text-sm text-white/70">{preset?.deskripsi ?? 'Ukuran tanpa jenis pekerjaan — pilih jenisnya di bawah supaya item turunannya terhitung otomatis.'}</p>
        {!pxPerM && mark.tipe !== 'jumlah' && (
          <p className="mt-3 inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-amber-950">Lembar belum dikalibrasi — volume masih 0</p>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
        {/* hasil turunan */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-900">Item yang dihasilkan</p>
            {preset && belumTertaut > 0 && (
              <button onClick={tautkanSemua} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100">
                <WandSparkles size={13} /> Cocokkan AHSP otomatis
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {kontribusi.map((k) => {
              const a = k.ahsp_item_id ? ahspById.get(k.ahsp_item_id) : undefined
              const tidakCocok = a && !satuanTurunanCocok(k.satuan, a.unit)
              return (
                <div key={k.kunci} className="rounded-[20px] border border-slate-900/5 bg-white p-3.5">
                  <p className="text-xs font-medium text-slate-500">{k.label}</p>
                  <p className="num-display mt-0.5 text-2xl text-slate-900">
                    {fmt(k.volume)} <span className="text-sm text-slate-400">{k.satuan}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{k.teks}</p>
                  <div className="mt-2">
                    <AhspCombobox
                      key={`${k.kunci}-${k.ahsp_item_id ?? ''}`}
                      items={ahspItems}
                      name={`ahsp-${k.kunci}`}
                      placeholder="Tautkan ke item AHSP…"
                      defaultSelected={a ?? null}
                      onSelect={(x) =>
                        preset
                          ? onUbah({ tautan: Object.fromEntries(Object.entries({ ...(mark.tautan ?? {}), [k.kunci]: x?.id ?? '' }).filter(([, v]) => v)) })
                          : onUbah({ ahsp_item_id: x?.id ?? null })
                      }
                    />
                  </div>
                  {!a && <p className="mt-1 text-[11px] text-amber-600">Belum tertaut — tidak ikut ke RAB</p>}
                  {tidakCocok && <p className="mt-1 text-[11px] text-amber-700">Satuan AHSP ({a!.unit}) ≠ {k.satuan} — tidak dikirim</p>}
                </div>
              )
            })}
          </div>
        </section>

        {/* parameter */}
        {preset && preset.params.length > 0 && (
          <section>
            <p className="mb-2 text-sm font-semibold text-slate-900">Ukuran & asumsi</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {preset.params.map((d) => (
                <ParamInput key={`${d.key}-${p[d.key]}`} label={d.label} satuan={d.satuan} nilai={p[d.key]} bantuan={d.bantuan} onCommit={(v) => ubahParam(d.key, v)} />
              ))}
            </div>
            {preset.params.some((d) => d.key === 'pengurang') && mark.tipe === 'dinding' && bukaanLembar > 0 && (
              <button
                onClick={() => ubahParam('pengurang', Math.round(bukaanLembar * 100) / 100)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100"
              >
                <DoorOpen size={13} /> Pakai bukaan pintu & jendela di lembar ini ({fmt(bukaanLembar)} m²)
              </button>
            )}
          </section>
        )}

        {!preset && (mark.tipe === 'dinding' || mark.tipe === 'plat' || mark.tipe === 'luas') && (
          <section>
            <p className="mb-2 text-sm font-semibold text-slate-900">Ukuran</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {mark.tipe === 'dinding' && <ParamInput key={`t-${mark.tinggi}`} label="Tinggi" satuan="m" nilai={Number(mark.tinggi ?? 0)} onCommit={(v) => onUbah({ tinggi: v })} />}
              {mark.tipe === 'plat' && <ParamInput key={`b-${mark.tebal}`} label="Tebal" satuan="m" nilai={Number(mark.tebal ?? 0)} onCommit={(v) => onUbah({ tebal: v })} />}
              {(mark.tipe === 'dinding' || mark.tipe === 'luas') && (
                <ParamInput key={`p-${mark.pengurang}`} label={mark.tipe === 'dinding' ? 'Bukaan' : 'Pengurang'} satuan="m²" nilai={Number(mark.pengurang ?? 0)} onCommit={(v) => onUbah({ pengurang: v })} />
              )}
            </div>
          </section>
        )}

        {/* jenis pekerjaan */}
        <section className="rounded-[20px] bg-white p-4">
          <p className="text-sm font-semibold text-slate-900">Jenis pekerjaan</p>
          <p className="text-xs text-slate-500">Ganti jenis tanpa menggambar ulang — hanya yang memakai alat ukur yang sama.</p>
          <select
            value={mark.preset ?? ''}
            onChange={(e) => {
              const np = e.target.value ? PRESET_BY_KEY.get(e.target.value) : undefined
              const t: Record<string, string> = {}
              if (np) for (const tr of np.turunan) {
                const a = cocokkanAhsp(tr, ahspItems)
                if (a) t[tr.kunci] = a.id
              }
              onUbah({ preset: np?.key ?? null, kategori: np?.kategori ?? null, tautan: t, warna: np ? (KATEGORI_BY_KEY.get(np.kategori)?.warna ?? mark.warna) : mark.warna })
            }}
            className="mt-2 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm"
          >
            <option value="">— Ukuran bebas (satu item AHSP) —</option>
            {KATEGORI.map((k) => {
              const isi = cocokTipe.filter((x) => x.kategori === k.key)
              return isi.length ? (
                <optgroup key={k.key} label={k.label}>
                  {isi.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label}
                    </option>
                  ))}
                </optgroup>
              ) : null
            })}
          </select>
        </section>

        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-slate-500">
            Warna
            <input type="color" value={mark.warna} onChange={(e) => onUbah({ warna: e.target.value })} className="h-8 w-12 cursor-pointer rounded-lg border border-slate-900/10" />
          </label>
          <button onClick={onHapus} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">
            <Trash2 size={13} /> Hapus ukuran
          </button>
        </div>
      </div>
    </Modal>
  )
}

function ParamInput({ label, satuan, nilai, bantuan, onCommit }: { label: string; satuan: string; nilai: number; bantuan?: string; onCommit: (v: number) => void }) {
  const [v, setV] = useState(String(nilai).replace('.', ','))
  return (
    <label className="block rounded-[18px] border border-slate-900/5 bg-white px-3 py-2.5" title={bantuan}>
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className="mt-0.5 flex items-baseline gap-1">
        <input
          inputMode="decimal"
          value={v}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => {
            const n = Number(v.replace(',', '.'))
            if (Number.isFinite(n) && n !== nilai) onCommit(n)
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="w-full bg-transparent text-lg font-semibold text-slate-900 outline-none"
        />
        <span className="text-xs text-slate-400">{satuan}</span>
      </span>
    </label>
  )
}
