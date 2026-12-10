'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import {
  Box,
  Columns2,
  FileUp,
  Hand,
  Hash,
  Layers,
  Download,
  LibraryBig,
  Loader2,
  Maximize,
  Minus,
  MousePointer2,
  PenLine,
  Plus,
  Ruler,
  Send,
  Square,
  Undo2,
  Expand,
  Trash2,
  Redo2,
  X,
} from 'lucide-react'
import type { AhspOption } from '@/components/AhspCombobox'
import { uploadToBucket } from '@/lib/upload-client'
import { isPdfFile, pdfToImageBlobs } from '@/lib/pdf-to-images'
import {
  TIPE_INFO,
  lurusKan,
  pxPerMDariKalibrasi,
  satuanSetara,
  tempel,
  ukur,
  type Titik,
  type TipeUkur,
} from '@/lib/takeoff-ukur'
import {
  KATEGORI,
  KATEGORI_BY_KEY,
  PRESET_BY_KEY,
  paramEfektif,
  nilaiTinggi,
  denganTinggi,
  bukaanMark,
  kontribusiMark,
  rekapTakeoff,
  tautanOtomatis,
  type PresetDef,
} from '@/lib/takeoff-pustaka'
import { IkonKategori, KartuPekerjaan, PustakaModal } from './PustakaTakeoff'
import { GarisTangga, LegendaSimbol, SimbolTitik, diameterTanggaPutar, gayaGaris, ukuranTangga2d } from './SimbolDenah'
import { posisiBukaan2d } from '@/lib/takeoff-bukaan'
import { aturLabel } from '@/lib/takeoff-label'
import { lebarBukaan } from './SimbolDenah'
import { labelLembar, namaLantai, susunGedung } from '@/lib/takeoff-lantai'
import type { Api3D, Karpet3D, Lembar3D, ModeAtap } from './Takeoff3D'
import type { Perusahaan } from '@/lib/pdf-gostruc'
import {
  hapusLembar,
  hapusMark,
  kirimKeRab,
  simpanMark,
  tambahLembar,
  ubahLembar,
  simpanBanyakMark,
  type MarkRow,
  type SheetRow,
} from '@/app/(dashboard)/projects/[id]/takeoff/actions'

const Takeoff3D = dynamic(() => import('./Takeoff3D'), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-400">Menyiapkan 3D…</div>,
})

type Alat = 'pilih' | 'kalibrasi' | 'acuan' | TipeUkur
type Tampilan = '2d' | 'split' | '3d'

const ALAT: { key: Alat; label: string; icon: React.ElementType; kunci: string }[] = [
  { key: 'pilih', label: 'Pilih & geser', icon: MousePointer2, kunci: 'V' },
  { key: 'kalibrasi', label: 'Kalibrasi skala', icon: Ruler, kunci: 'K' },
  { key: 'dinding', label: 'Dinding (m²)', icon: PenLine, kunci: 'D' },
  { key: 'luas', label: 'Luas (m²)', icon: Square, kunci: 'L' },
  { key: 'plat', label: 'Plat / lantai (m³)', icon: Layers, kunci: 'P' },
  { key: 'panjang', label: 'Panjang (m)', icon: Minus, kunci: 'M' },
  { key: 'jumlah', label: 'Jumlah (bh)', icon: Hash, kunci: 'J' },
]

const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })

export default function TakeoffClient({
  projectId,
  sheetsAwal,
  marksAwal,
  ahspItems,
  proyek = 'Proyek',
  perusahaan = { nama: 'GoStruc' },
}: {
  projectId: string
  sheetsAwal: SheetRow[]
  marksAwal: MarkRow[]
  ahspItems: AhspOption[]
  proyek?: string
  perusahaan?: Perusahaan
}) {
  const router = useRouter()
  const [sheets, setSheets] = useState(sheetsAwal)
  const [marks, setMarks] = useState(marksAwal)
  const [sheetId, setSheetId] = useState<string | null>(sheetsAwal[0]?.id ?? null)
  const [alat, setAlat] = useState<Alat>('pilih')
  const [tampilan, setTampilan] = useState<Tampilan>('split')
  const [draft, setDraft] = useState<Titik[]>([])
  const [kursor, setKursor] = useState<Titik | null>(null)
  const [selId, setSelId] = useState<string | null>(null)
  const [view, setView] = useState({ s: 0.2, tx: 0, ty: 0 })
  const [uploading, setUploading] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; t: string; lanjut?: { href: string; label: string }[] } | null>(null)
  const [presetAktif, setPresetAktif] = useState<string | null>(null)
  const [pustakaBuka, setPustakaBuka] = useState(false)
  const [kartuId, setKartuId] = useState<string | null>(null)
  // 3D: satu lembar, atau seluruh gedung (semua lantai + atap ditumpuk)
  const [mode3d, setMode3d] = useState<'lembar' | 'gedung'>('lembar')
  const [atap3d, setAtap3d] = useState<ModeAtap>('tembus')
  const [plafon3d, setPlafon3d] = useState(false)
  const [sampaiLantai, setSampaiLantai] = useState<number | null>(null)
  const [aturLembar, setAturLembar] = useState(false)
  // lembar lain yang ditampilkan samar di bawah lembar ini (mis. Lt 1 di bawah Lt 2)
  const [bayanganId, setBayanganId] = useState<string | null>(null)
  const [bayanganGambar, setBayanganGambar] = useState(false)
  const api3dRef = useRef<Api3D | null>(null)
  const layarRef = useRef<HTMLDivElement>(null)
  const [ekspor, setEkspor] = useState(false)
  const [opsiEkspor, setOpsiEkspor] = useState({ format: 'pdf' as 'pdf' | 'jpg', lingkup: 'lembar' as 'lembar' | 'semua', kertas: 'a4' as 'a4' | 'a3', sertakan3d: true, jpg: 'watermark' as 'watermark' | 'kop' })
  const [mengekspor, setMengekspor] = useState(false)
  const [pending, start] = useTransition()
  const wrapRef = useRef<HTMLDivElement>(null)
  const panRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)
  const shiftRef = useRef(false)

  const sheet = sheets.find((s) => s.id === sheetId) ?? null
  const pxPerM = sheet?.px_per_m ? Number(sheet.px_per_m) : null
  const marksSheet = useMemo(() => marks.filter((m) => m.sheet_id === sheetId), [marks, sheetId])
  const sel = marks.find((m) => m.id === selId) ?? null

  // ---------- riwayat (urungkan / ulangi) ----------
  // Setiap perubahan ukuran dicatat sebagai pasangan sebelum→sesudah. Urungkan menulis
  // "sebelum" kembali ke database (hapus = sisipkan lagi dengan id yang sama), jadi
  // riwayat tetap benar walau halaman lain ikut membaca data yang sama.
  type Ubah = { sebelum: MarkRow | null; sesudah: MarkRow | null }
  const riwayatRef = useRef<{ undo: Ubah[][]; redo: Ubah[][]; gabung: { id: string; t: number } | null }>({ undo: [], redo: [], gabung: null })
  const [, setVerRiwayat] = useState(0)
  const catat = useCallback((u: Ubah[], gabungId?: string) => {
    const r = riwayatRef.current
    const now = Date.now()
    // ketikan beruntun di kartu yang sama = satu langkah urungkan
    if (gabungId && r.gabung?.id === gabungId && now - r.gabung.t < 2000 && r.undo.length) {
      const last = r.undo[r.undo.length - 1]
      if (last.length === 1 && last[0].sesudah?.id === gabungId) last[0] = { sebelum: last[0].sebelum, sesudah: u[0].sesudah }
      else r.undo.push(u)
    } else r.undo.push(u)
    if (r.undo.length > 100) r.undo.shift()
    r.redo = []
    r.gabung = gabungId ? { id: gabungId, t: now } : null
    setVerRiwayat((v) => v + 1)
  }, [])
  const tulisBalik = useCallback(
    async (target: MarkRow | null, sekarang: MarkRow | null) => {
      if (!target && sekarang) {
        setMarks((ms) => ms.filter((m) => m.id !== sekarang.id))
        setSelId((x) => (x === sekarang.id ? null : x))
        const r = await hapusMark(projectId, sekarang.id)
        if (!r.ok) setMsg({ ok: false, t: r.error })
      } else if (target) {
        setMarks((ms) => (ms.some((m) => m.id === target.id) ? ms.map((m) => (m.id === target.id ? target : m)) : [...ms, target]))
        const r = await simpanMark(projectId, target, !sekarang)
        if (!r.ok) setMsg({ ok: false, t: r.error })
      }
    },
    [projectId],
  )
  const urungkan = useCallback(async () => {
    const r = riwayatRef.current
    const langkah = r.undo.pop()
    if (!langkah) return
    r.gabung = null
    for (const u of [...langkah].reverse()) await tulisBalik(u.sebelum, u.sesudah)
    r.redo.push(langkah)
    setVerRiwayat((v) => v + 1)
  }, [tulisBalik])
  const ulangi = useCallback(async () => {
    const r = riwayatRef.current
    const langkah = r.redo.pop()
    if (!langkah) return
    for (const u of langkah) await tulisBalik(u.sesudah, u.sebelum)
    r.undo.push(langkah)
    setVerRiwayat((v) => v + 1)
  }, [tulisBalik])
  const bisaUrung = riwayatRef.current.undo.length > 0
  const bisaUlang = riwayatRef.current.redo.length > 0

  /** Hapus tanpa dialog konfirmasi — urungkan selalu tersedia, dan dialog memperlambat kerja. */
  const hapusUkuran = useCallback(
    (m: MarkRow) => {
      setMarks((ms) => ms.filter((x) => x.id !== m.id))
      setSelId((x) => (x === m.id ? null : x))
      setKartuId((x) => (x === m.id ? null : x))
      catat([{ sebelum: m, sesudah: null }])
      setMsg({ ok: true, t: `"${m.label}" dihapus — tekan Urungkan (Ctrl+Z) bila keliru.` })
      start(async () => {
        const r = await hapusMark(projectId, m.id)
        if (!r.ok) setMsg({ ok: false, t: r.error })
      })
    },
    [projectId, catat],
  )
  /** Simpan perubahan satu ukuran + catat riwayat. */
  const ubahUkuran = useCallback(
    (lama: MarkRow, baru: MarkRow, gabung?: boolean) => {
      setMarks((ms) => ms.map((m) => (m.id === lama.id ? baru : m)))
      catat([{ sebelum: lama, sesudah: baru }], gabung ? lama.id : undefined)
      start(async () => {
        const r = await simpanMark(projectId, baru)
        if (!r.ok) setMsg({ ok: false, t: r.error })
      })
    },
    [projectId, catat],
  )
  const selIdRef = useRef(selId)
  const marksRef = useRef(marks)
  selIdRef.current = selId
  marksRef.current = marks
  // Pintu/jendela menempel & berputar mengikuti dinding terdekat (sama dengan 3D).
  const bukaan2d = useMemo(() => posisiBukaan2d(marksSheet, pxPerM, lebarBukaan), [marksSheet, pxPerM])
  const gedung = useMemo(() => susunGedung(sheets, marks), [sheets, marks])
  const daftarLantai = useMemo(() => [...new Set(sheets.filter((x) => x.peran === 'denah').map((x) => x.lantai))].sort((a, b) => a - b), [sheets])
  const lembar3d: Lembar3D[] = useMemo(() => {
    const jadi = (sh: (typeof sheets)[number], elevasi: number, tinggiLantai: number): Lembar3D => ({
      id: sh.id,
      ppm: Number(sh.px_per_m),
      acuan: sh.acuan,
      elevasi,
      tinggiLantai,
      peran: sh.peran,
      lantai: sh.lantai,
      marks: marks.filter((m) => m.sheet_id === sh.id),
    })
    if (mode3d === 'lembar') {
      if (!sheet?.px_per_m) return []
      const pos = gedung.get(sheet.id)
      return [jadi(sheet, 0, sheet.peran === 'atap' ? 0 : (pos?.tinggiLantai ?? 3.5))]
    }
    const maks = sampaiLantai ?? Infinity
    return sheets
      .filter((sh) => gedung.get(sh.id)?.ikut3d)
      .filter((sh) => (sh.peran === 'atap' ? maks === Infinity : sh.lantai <= maks))
      .map((sh) => jadi(sh, gedung.get(sh.id)!.elevasi, gedung.get(sh.id)!.tinggiLantai))
  }, [mode3d, sheet, sheets, marks, gedung, sampaiLantai])
  const ringkasElevasi = useMemo(() => {
    const per = new Map<string, number>()
    for (const sh of sheets) {
      const g = gedung.get(sh.id)
      if (!g?.ikut3d) continue
      per.set(labelLembar(sh), g.elevasi)
    }
    return [...per]
      .sort((a, b) => a[1] - b[1])
      .map(([l, e]) => `${l} ${e >= 0 ? '+' : ''}${e.toLocaleString('id-ID', { maximumFractionDigits: 2 })} m`)
      .join(' · ')
  }, [sheets, gedung])
  const karpet3d: Karpet3D | null = useMemo(() => {
    if (!sheet?.px_per_m) return null
    if (mode3d === 'gedung' && !gedung.get(sheet.id)?.ikut3d) return null
    return {
      url: sheet.image_url,
      width: sheet.width,
      height: sheet.height,
      ppm: Number(sheet.px_per_m),
      acuan: sheet.acuan,
      elevasi: mode3d === 'gedung' ? (gedung.get(sheet.id)?.elevasi ?? 0) : 0,
    }
  }, [sheet, mode3d, gedung])
  // tarik tinggi di 3D: pratinjau langsung, disimpan (dan masuk riwayat) saat dilepas
  const tarik3d = useMemo(() => {
    if (!sel) return null
    const v = nilaiTinggi(sel)
    return v === null ? null : { id: sel.id, nilai: v }
  }, [sel])
  const tarikAwalRef = useRef<MarkRow | null>(null)
  const tarikTinggi = useCallback(
    (id: string, nilai: number, akhir: boolean) => {
      const kini = marksRef.current.find((m) => m.id === id)
      if (!kini) return
      if (!tarikAwalRef.current) tarikAwalRef.current = kini
      const baru = denganTinggi(kini, nilai)
      if (!akhir) {
        setMarks((ms) => ms.map((m) => (m.id === id ? baru : m)))
        return
      }
      const awal = tarikAwalRef.current
      tarikAwalRef.current = null
      if (nilaiTinggi(awal) !== nilai) ubahUkuran(awal, baru)
    },
    [ubahUkuran],
  )
  // Koordinat lembar lain → koordinat lembar ini, lewat titik acuan & skala masing-masing.
  const bayangan = useMemo(() => {
    const o = sheets.find((x) => x.id === bayanganId)
    if (!o || !sheet || o.id === sheet.id) return null
    const ppmO = Number(o.px_per_m) || null
    const ppmC = Number(sheet.px_per_m) || null
    const k = ppmO && ppmC ? ppmC / ppmO : 1
    const aO = o.acuan ?? { x: 0, y: 0 }
    const aC = sheet.acuan ?? { x: 0, y: 0 }
    const ubah = (p: Titik) => ({ x: (p.x - aO.x) * k + aC.x, y: (p.y - aO.y) * k + aC.y })
    const sejajar = !!(o.acuan && sheet.acuan)
    return { lembar: o, k, aO, aC, ubah, sejajar, skalaOk: !!(ppmO && ppmC), marks: marks.filter((m) => m.sheet_id === o.id) }
  }, [bayanganId, sheets, sheet, marks])
  const salinDariBayangan = async (hanyaStruktur: boolean) => {
    if (!bayangan || !sheet) return
    const pilih = bayangan.marks.filter((m) => !hanyaStruktur || m.tipe === 'dinding' || ['kolom', 'balok', 'sloof', 'kolom_praktis'].includes(m.preset ?? ''))
    if (!pilih.length) return setMsg({ ok: false, t: 'Tidak ada ukuran yang bisa disalin dari lembar itu.' })
    const lbl = labelLembar(sheet)
    const r = await simpanBanyakMark(
      projectId,
      pilih.map((m) => ({
        sheet_id: sheet.id,
        tipe: m.tipe,
        label: `${m.label.replace(/\s*\(?L(t|antai)\s*\d+\)?$/i, '')} ${lbl}`.slice(0, 120),
        warna: m.warna,
        points: m.points.map(bayangan.ubah),
        tinggi: m.tinggi,
        tebal: m.tebal,
        pengurang: m.pengurang,
        ahsp_item_id: m.ahsp_item_id,
        preset: m.preset,
        kategori: m.kategori,
        params: m.params,
        tautan: m.tautan,
      })),
    )
    if (!r.ok) return setMsg({ ok: false, t: r.error })
    setMarks((ms) => [...ms, ...r.data])
    catat(r.data.map((d) => ({ sebelum: null, sesudah: d })))
    setMsg({ ok: true, t: `${r.data.length} ukuran disalin dari "${bayangan.lembar.name}". Sesuaikan yang berbeda, atau Urungkan (Ctrl+Z) bila keliru.` })
  }

  const pilih3d = useCallback(
    (id: string | null) => {
      const m = id ? marks.find((x) => x.id === id) : null
      if (m && m.sheet_id !== sheetId) setSheetId(m.sheet_id)
      setSelId(id)
    },
    [marks, sheetId],
  )
  const simpanLembar = (f: Parameters<typeof ubahLembar>[2]) => {
    if (!sheet) return
    const id = sheet.id
    setSheets((ss) => ss.map((x) => (x.id === id ? { ...x, ...f } as typeof x : x)))
    start(async () => {
      const r = await ubahLembar(projectId, id, f)
      if (!r.ok) setMsg({ ok: false, t: r.error })
    })
  }
  const legenda = useMemo(() => {
    const ada = new Map<string, { preset: string; label: string; warna: string }>()
    for (const m of marksSheet)
      if (m.tipe === 'jumlah' && m.preset && !ada.has(m.preset))
        ada.set(m.preset, { preset: m.preset, label: PRESET_BY_KEY.get(m.preset)?.label ?? m.preset, warna: m.warna })
    return [...ada.values()]
  }, [marksSheet])
  const ahspById = useMemo(() => new Map(ahspItems.map((a) => [a.id, a])), [ahspItems])
  // label ukuran — nomor = urutan di daftar "Ukuran di lembar ini"
  const [modeLabel, setModeLabel] = useState<'auto' | 'nomor' | 'sembunyi'>('auto')
  const [sorotId, setSorotId] = useState<string | null>(null)
  const nomorMark = useMemo(() => new Map(marksSheet.map((m, i) => [m.id, i + 1])), [marksSheet])
  const labelTata = useMemo(() => {
    const halangan = marksSheet.filter((m) => m.tipe === 'jumlah').flatMap((m) => m.points.map((p) => ({ x: p.x, y: p.y, r: 13 })))
    return aturLabel(
      marksSheet.map((m) => {
        const h = ukur(m, pxPerM)
        const [x, y] = posisiLabel(m.tipe, m.points)
        return {
          id: m.id,
          x,
          y,
          teks: `${m.label} · ${fmt(h.nilai)} ${h.satuan}`,
          nomor: nomorMark.get(m.id) ?? 0,
          // yang terpilih dulu, lalu ukuran besar (luas/garis) sebelum titik
          prioritas: (m.id === selId ? 1e9 : 0) + (m.tipe === 'jumlah' ? 0 : 1e6) + h.nilai,
        }
      }),
      view.s,
      { halangan },
    )
  }, [marksSheet, pxPerM, nomorMark, selId, view.s])
  const skalaMark = useCallback(
    (m: { sheet_id?: string }) => {
      const s = sheets.find((x) => x.id === m.sheet_id)
      return s?.px_per_m ? Number(s.px_per_m) : null
    },
    [sheets],
  )

  // ---------- fit ke layar ----------
  const fit = useCallback(() => {
    const el = wrapRef.current
    if (!el || !sheet) return
    const s = Math.min(el.clientWidth / sheet.width, el.clientHeight / sheet.height) * 0.95
    setView({ s, tx: (el.clientWidth - sheet.width * s) / 2, ty: (el.clientHeight - sheet.height * s) / 2 })
  }, [sheet])
  useEffect(() => {
    const t = setTimeout(fit, 50)
    return () => clearTimeout(t)
  }, [fit, tampilan])

  // ---------- koordinat ----------
  const keGambar = (e: { clientX: number; clientY: number }): Titik => {
    const r = wrapRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left - view.tx) / view.s, y: (e.clientY - r.top - view.ty) / view.s }
  }
  const semuaTitik = useMemo(() => marksSheet.flatMap((m) => m.points), [marksSheet])
  const olah = (p: Titik) => {
    let q = shiftRef.current ? lurusKan(draft[draft.length - 1], p) : p
    q = tempel(q, [...semuaTitik, ...draft], 10 / view.s)
    return q
  }

  // ---------- selesai menggambar ----------
  const selesai = useCallback(
    async (pts: Titik[]) => {
      if (!sheet) return
      if (alat === 'kalibrasi') {
        if (pts.length < 2) return
        const input = prompt('Panjang nyata garis ini (meter)?\nContoh: 4 atau 4,5', '')
        setDraft([])
        if (!input) return
        const m = Number(input.replace(',', '.'))
        const ppm = pxPerMDariKalibrasi(pts[0], pts[1], m)
        if (!ppm) return setMsg({ ok: false, t: 'Panjang tidak valid.' })
        const r = await ubahLembar(projectId, sheet.id, { px_per_m: ppm, kalibrasi: { a: pts[0], b: pts[1], m } })
        if (!r.ok) return setMsg({ ok: false, t: r.error })
        setSheets((ss) => ss.map((s) => (s.id === sheet.id ? { ...s, px_per_m: ppm } : s)))
        setMsg({ ok: true, t: `Skala tersimpan: ${fmt(ppm)} piksel per meter. Semua ukuran di lembar ini dihitung ulang.` })
        setAlat('dinding')
        return
      }
      const tipe = alat as TipeUkur
      const info = TIPE_INFO[tipe]
      if (pts.length < info.minTitik) return
      setDraft([])
      const preset = presetAktif ? PRESET_BY_KEY.get(presetAktif) : undefined
      const pakaiPreset = preset && preset.tipe === tipe ? preset : undefined
      const awal = (k: string) => pakaiPreset?.params.find((d) => d.key === k)?.awal
      const r = await simpanMark(projectId, {
        sheet_id: sheet.id,
        tipe,
        label: pakaiPreset
          ? `${pakaiPreset.label} ${marks.filter((m) => m.preset === pakaiPreset.key).length + 1}`
          : `${info.label} ${marks.filter((m) => m.tipe === tipe && !m.preset).length + 1}`,
        warna: pakaiPreset ? (KATEGORI_BY_KEY.get(pakaiPreset.kategori)?.warna ?? info.warna) : info.warna,
        points: pts,
        tinggi: tipe === 'dinding' ? (awal('tinggi') ?? 3) : null,
        tebal: tipe === 'plat' ? (awal('tebal') ?? 0.12) : null,
        pengurang: 0,
        ahsp_item_id: null,
        preset: pakaiPreset?.key ?? null,
        kategori: pakaiPreset?.kategori ?? null,
        params: {},
        tautan: pakaiPreset ? tautanOtomatis(pakaiPreset, ahspItems) : {},
      })
      if (!r.ok) return setMsg({ ok: false, t: r.error })
      setMarks((ms) => [...ms, r.data])
      setSelId(r.data.id)
      catat([{ sebelum: null, sesudah: r.data }])
    },
    [alat, sheet, projectId, marks, presetAktif, ahspItems, catat],
  )
  const pilihPreset = (p: PresetDef) => {
    setPresetAktif(p.key)
    setAlat(p.tipe)
    setDraft([])
    setPustakaBuka(false)
    setMsg({ ok: true, t: `Alat aktif: ${p.label}. ${TIPE_INFO[p.tipe].bantuan}.` })
  }

  // ---------- keyboard ----------
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftRef.current = true
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        if (draft.length) setDraft((d) => d.slice(0, -1))
        else urungkan()
        return
      }
      if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault()
        ulangi()
        return
      }
      if ((e.key === 'Delete' || (e.key === 'Backspace' && !draft.length)) && selIdRef.current) {
        const m = marksRef.current.find((x) => x.id === selIdRef.current)
        if (m) {
          e.preventDefault()
          hapusUkuran(m)
        }
        return
      }
      if (e.key === 'Enter' && draft.length) selesai(draft)
      else if (e.key === 'Escape') {
        setDraft([])
        if (!draft.length) setSelId(null)
      }
      else if (e.key === 'Backspace' && draft.length) setDraft((d) => d.slice(0, -1))
      else if (e.key.toLowerCase() === 'b' && !e.ctrlKey && !e.metaKey) setPustakaBuka(true)
      else {
        const a = ALAT.find((x) => x.kunci.toLowerCase() === e.key.toLowerCase())
        if (a && !e.ctrlKey && !e.metaKey) {
          setAlat(a.key)
          setPresetAktif(null)
          setDraft([])
        }
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftRef.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [draft, selesai, urungkan, ulangi, hapusUkuran])

  // ---------- pointer ----------
  // Zoom & geser. Aturan yang dulu dilanggar: setiap pointerdown yang memulai geser
  // WAJIB punya jalan berhenti (pointerup, pointercancel, lostpointercapture, atau
  // tombol sudah tidak ditekan). Dulu klik pada sebuah ukuran menghentikan
  // propagasi pointerup sehingga geser tidak pernah berhenti dan denah ikut
  // menempel ke kursor sampai halaman di-refresh.
  const ZOOM_MAKS = 32
  const ZOOM_MIN = 0.02
  const zoomDi = useCallback((k: number, mx?: number, my?: number) => {
    const el = wrapRef.current
    const cx = mx ?? (el ? el.clientWidth / 2 : 0)
    const cy = my ?? (el ? el.clientHeight / 2 : 0)
    setView((v) => {
      const s = Math.min(ZOOM_MAKS, Math.max(ZOOM_MIN, v.s * k))
      return { s, tx: cx - ((cx - v.tx) * s) / v.s, ty: cy - ((cy - v.ty) * s) / v.s }
    })
  }, [])
  // Roda mouse: listener asli non-pasif supaya halaman tidak ikut tergulir saat zoom.
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const roda = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const faktor = e.ctrlKey ? 0.01 : 0.0015 // pinch trackpad datang sebagai ctrl+wheel
      zoomDi(Math.exp(-e.deltaY * faktor), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [zoomDi, sheetId, tampilan])

  const jariRef = useRef(new Map<number, { x: number; y: number }>())
  const cubitRef = useRef<{ jarak: number; s: number } | null>(null)
  const kenaMarkRef = useRef<string | null>(null)
  const hentikanGeser = () => {
    panRef.current = null
    document.body.classList.remove('sedang-menyeret')
  }
  const titikKenaRef = useRef<number | null>(null)
  const geserUkuranRef = useRef<{ awal: MarkRow; idx: number | null; mulai: Titik; layar: { x: number; y: number }; pindah: boolean } | null>(null)

  const onPointerDown = (e: React.PointerEvent) => {
    jariRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (jariRef.current.size === 2) {
      // dua jari = cubit untuk zoom; batalkan geser & titik yang sedang ditaruh
      const [a, b] = [...jariRef.current.values()]
      cubitRef.current = { jarak: Math.hypot(a.x - b.x, a.y - b.y), s: view.s }
      panRef.current = null
      return
    }
    // Seret ukuran yang sedang dipilih (seluruhnya) atau salah satu titiknya.
    if (alat === 'pilih' && e.button === 0 && selIdRef.current) {
      const m = marksRef.current.find((x) => x.id === selIdRef.current)
      const idx = titikKenaRef.current
      if (m && (idx !== null || kenaMarkRef.current === m.id)) {
        geserUkuranRef.current = { awal: m, idx, mulai: keGambar(e), layar: { x: e.clientX, y: e.clientY }, pindah: false }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        document.body.classList.add('sedang-menyeret')
        return
      }
    }
    const geser = e.button === 1 || e.button === 2 || alat === 'pilih'
    if (geser) {
      document.body.classList.add('sedang-menyeret')
      panRef.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (jariRef.current.has(e.pointerId)) jariRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (cubitRef.current && jariRef.current.size === 2) {
      const [a, b] = [...jariRef.current.values()]
      const r = wrapRef.current!.getBoundingClientRect()
      const k = (Math.hypot(a.x - b.x, a.y - b.y) / cubitRef.current.jarak) * (cubitRef.current.s / view.s)
      zoomDi(k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top)
      return
    }
    const gs = geserUkuranRef.current
    if (gs) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        geserUkuranRef.current = null
        return
      }
      if (!gs.pindah && Math.hypot(e.clientX - gs.layar.x, e.clientY - gs.layar.y) < 4) return
      gs.pindah = true
      const p = keGambar(e)
      let pts: Titik[]
      if (gs.idx !== null) {
        const lain = [
          ...marksSheet.filter((m) => m.id !== gs.awal.id).flatMap((m) => m.points),
          ...gs.awal.points.filter((_, i) => i !== gs.idx),
        ]
        const q = tempel(p, lain, 10 / view.s)
        pts = gs.awal.points.map((a, i) => (i === gs.idx ? q : a))
      } else {
        const dx = p.x - gs.mulai.x
        const dy = p.y - gs.mulai.y
        pts = gs.awal.points.map((a) => ({ x: a.x + dx, y: a.y + dy }))
      }
      setMarks((ms) => ms.map((m) => (m.id === gs.awal.id ? { ...m, points: pts } : m)))
      return
    }
    if (panRef.current) {
      // pengaman: tombol sudah dilepas di luar jendela → berhenti
      if (e.pointerType === 'mouse' && e.buttons === 0) return hentikanGeser()
      const p = panRef.current
      setView((v) => ({ ...v, tx: p.tx + e.clientX - p.x, ty: p.ty + e.clientY - p.y }))
      return
    }
    if (alat !== 'pilih') setKursor(olah(keGambar(e)))
  }
  const bekasCubitRef = useRef(false)
  const akhiriJari = (e: React.PointerEvent) => {
    jariRef.current.delete(e.pointerId)
    if (cubitRef.current) bekasCubitRef.current = true
    if (jariRef.current.size < 2) cubitRef.current = null
  }
  const onPointerUp = (e: React.PointerEvent) => {
    akhiriJari(e)
    // jari terakhir sesudah cubit tidak boleh menaruh titik
    const dariCubit = bekasCubitRef.current
    if (jariRef.current.size === 0) bekasCubitRef.current = false
    const p = panRef.current
    hentikanGeser()
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    const kena = kenaMarkRef.current
    kenaMarkRef.current = null
    titikKenaRef.current = null
    const gs = geserUkuranRef.current
    geserUkuranRef.current = null
    if (gs) {
      if (gs.pindah) {
        const baru = marksRef.current.find((m) => m.id === gs.awal.id)
        if (baru) ubahUkuran(gs.awal, baru)
      }
      return
    }
    if (dariCubit) return
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 3) return
    if (e.button !== 0) return
    if (alat === 'pilih') {
      setSelId(kena)
      return
    }
    const q = olah(keGambar(e))
    if (alat === 'acuan') {
      simpanLembar({ acuan: q })
      setAlat('pilih')
      setMsg({ ok: true, t: 'Titik acuan tersimpan. Pasang titik acuan di titik yang SAMA (mis. as kolom pojok kiri atas) di setiap lembar supaya lembar-lembar sejajar di 3D gedung.' })
      return
    }
    if (alat === 'kalibrasi') {
      const nd = [...draft, q]
      if (nd.length >= 2) selesai(nd.slice(0, 2))
      else setDraft(nd)
      return
    }
    // klik pada titik pertama poligon = tutup
    if (TIPE_INFO[alat as TipeUkur].poligon && draft.length >= 3 && Math.hypot(q.x - draft[0].x, q.y - draft[0].y) < 12 / view.s) {
      selesai(draft)
      return
    }
    setDraft((d) => [...d, q])
  }
  const onPointerCancel = (e: React.PointerEvent) => {
    akhiriJari(e)
    // seret yang terputus (mis. jendela kehilangan fokus) dikembalikan ke posisi awal
    const gs = geserUkuranRef.current
    geserUkuranRef.current = null
    titikKenaRef.current = null
    if (gs?.pindah) setMarks((ms) => ms.map((m) => (m.id === gs.awal.id ? gs.awal : m)))
    if (jariRef.current.size === 0) bekasCubitRef.current = false
    hentikanGeser()
    kenaMarkRef.current = null
  }
  const onDouble = () => {
    if (draft.length) {
      // klik ganda menambah titik kembar di akhir — buang
      const d = draft.length > 1 && Math.hypot(draft[draft.length - 1].x - draft[draft.length - 2].x, draft[draft.length - 1].y - draft[draft.length - 2].y) < 2 / view.s ? draft.slice(0, -1) : draft
      selesai(d)
    }
  }

  // ---------- unggah ----------
  const unggah = async (files: FileList | null) => {
    if (!files?.length) return
    setMsg(null)
    try {
      const lembar: { name: string; image_url: string; width: number; height: number }[] = []
      for (const f of Array.from(files)) {
        const blobs: { blob: Blob; nama: string }[] = []
        if (isPdfFile(f)) {
          setUploading(`Membaca PDF ${f.name}…`)
          const pages = await pdfToImageBlobs(f, 10)
          pages.forEach((b, i) => blobs.push({ blob: b, nama: pages.length > 1 ? `${f.name.replace(/\.pdf$/i, '')} — hal. ${i + 1}` : f.name.replace(/\.pdf$/i, '') }))
        } else blobs.push({ blob: f, nama: f.name.replace(/\.[^.]+$/, '') })
        for (const b of blobs) {
          setUploading(`Mengunggah ${b.nama}…`)
          const bmp = await createImageBitmap(b.blob)
          const url = await uploadToBucket('project-photos', b.blob, 'png')
          lembar.push({ name: b.nama, image_url: url, width: bmp.width, height: bmp.height })
          bmp.close()
        }
      }
      const r = await tambahLembar(projectId, lembar)
      if (!r.ok) throw new Error(r.error)
      setSheets((s) => [...s, ...r.data])
      setSheetId(r.data[0]?.id ?? sheetId)
      setAlat('kalibrasi')
      setMsg({ ok: true, t: 'Gambar siap. Langkah pertama: kalibrasi — tarik garis di atas satu dimensi yang Anda tahu panjangnya.' })
    } catch (err) {
      setMsg({ ok: false, t: err instanceof Error ? err.message : 'Gagal mengunggah' })
    } finally {
      setUploading(null)
    }
  }

  const rekap = useMemo(() => rekapTakeoff(marks, (m) => skalaMark(m)), [marks, skalaMark])
  const kartu = marks.find((m) => m.id === kartuId) ?? null
  const kirim = () =>
    start(async () => {
      const r = await kirimKeRab(projectId)
      if (!r.ok) return setMsg({ ok: false, t: r.error })
      const d = r.data
      setMsg({
        ok: d.dilewati.length === 0,
        t: `RAB diperbarui: ${d.baru} baris baru, ${d.diperbarui} diperbarui.${d.dilewati.length ? ' Dilewati — ' + d.dilewati.join('; ') : ''}`,
        lanjut: [
          { href: `/projects/${projectId}`, label: 'Lihat RAB' },
          { href: `/projects/${projectId}/harga`, label: 'Harga & Margin' },
          { href: `/projects/${projectId}/purchasing`, label: 'Kebutuhan material (Purchasing)' },
        ],
      })
      router.refresh()
    })

  // ---------- render ----------
  const s = view.s
  const alatUkur: TipeUkur | null = alat !== 'pilih' && alat !== 'kalibrasi' && alat !== 'acuan' ? alat : null
  const garisDraft = draft.length && kursor ? [...draft, kursor] : draft
  const hasilDraft =
    alatUkur && garisDraft.length > 1
      ? ukur({ tipe: alatUkur, points: garisDraft, tinggi: alat === 'dinding' ? 3 : null, tebal: alat === 'plat' ? 0.12 : null, pengurang: 0 }, pxPerM)
      : null

  return (
    <div ref={layarRef} className="space-y-4 [&:fullscreen]:overflow-auto [&:fullscreen]:bg-[#f1f2ee] [&:fullscreen]:p-4">
      {/* ---- lembar & tampilan ----
          Baris 1: hanya lembar (tab) + tambah lembar. Baris 2: aksi lembar di kiri, cara melihat di kanan.
          Satu tombol oranye saja, dan hanya saat belum ada gambar — supaya mata tidak berebut. */}
      <div className="glass rounded-[24px] p-2">
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {sheets.map((sh) => (
            <button
              key={sh.id}
              onClick={() => {
                setSheetId(sh.id)
                setDraft([])
                setSelId(null)
              }}
              title={sh.px_per_m ? sh.name : `${sh.name} — belum dikalibrasi`}
              className={`flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm font-medium transition ${
                sh.id === sheetId ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
              }`}
            >
              <span
                className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
                  sh.id === sheetId ? 'bg-white/15' : 'bg-slate-900/[0.06]'
                }`}
              >
                {labelLembar(sh)}
              </span>
              <span className="max-w-[200px] truncate">{sh.name}</span>
              {!sh.px_per_m && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />}
            </button>
          ))}
          <label
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ${
              sheets.length === 0
                ? 'bg-brand-500 text-white shadow-[var(--shadow-glow)] hover:bg-brand-600'
                : 'border border-dashed border-slate-300 text-slate-500 hover:border-slate-400 hover:text-slate-800'
            }`}
            title="Unggah denah PDF/JPG/PNG — boleh beberapa sekaligus"
          >
            {uploading ? <Loader2 size={14} className="animate-spin" /> : sheets.length === 0 ? <FileUp size={14} /> : <Plus size={14} />}
            {uploading ?? (sheets.length === 0 ? 'Unggah denah (PDF/JPG/PNG)' : 'Tambah lembar')}
            <input type="file" accept="image/*,application/pdf" multiple className="hidden" disabled={!!uploading} onChange={(e) => unggah(e.target.files)} />
          </label>
        </div>

        {sheet && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/[0.06] pt-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                onClick={() => {
                  setAturLembar(!aturLembar)
                  setEkspor(false)
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  aturLembar ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Layers size={14} /> Atur lantai
                <span className={`rounded-full px-1.5 text-[10px] ${aturLembar ? 'bg-white/15' : 'bg-slate-900/[0.06]'}`}>{labelLembar(sheet)}</span>
              </button>
              <button
                onClick={() => {
                  setEkspor(!ekspor)
                  setAturLembar(false)
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  ekspor ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Download size={14} /> Ekspor PDF / JPG
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => (document.fullscreenElement ? document.exitFullscreen() : layarRef.current?.requestFullscreen())}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white"
                title="Layar penuh — halaman tidak ikut bergulir saat bekerja di gambar"
              >
                <Expand size={14} /> Layar penuh
              </button>
              <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">Tampilan</span>
              <div className="flex rounded-full bg-slate-900/[0.05] p-0.5">
                {([
                  ['2d', '2D', PenLine],
                  ['split', '2D + 3D', Columns2],
                  ['3d', '3D', Box],
                ] as const).map(([k, l, I]) => (
                  <button
                    key={k}
                    onClick={() => setTampilan(k)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${tampilan === k ? 'bg-white text-slate-900 shadow' : 'text-slate-500'}`}
                  >
                    <I size={13} /> {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {sheet && aturLembar && (
        <div className="glass grid grid-cols-1 gap-3 rounded-[24px] p-4 md:grid-cols-[1.2fr_1fr_0.7fr_1fr_1.3fr]">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Nama lembar</span>
            <input
              key={sheet.id + 'n'}
              defaultValue={sheet.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== sheet.name && simpanLembar({ name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Jenis lembar</span>
            <select
              value={sheet.peran}
              onChange={(e) => simpanLembar({ peran: e.target.value as 'denah' | 'atap' | 'lain' })}
              className="mt-1 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm"
            >
              <option value="denah">Denah lantai (ikut 3D)</option>
              <option value="atap">Denah atap (di puncak gedung)</option>
              <option value="lain">Tampak / potongan / detail (tidak ikut 3D)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Lantai ke-</span>
            <input
              type="number"
              min={-3}
              max={60}
              value={sheet.lantai}
              disabled={sheet.peran !== 'denah'}
              onChange={(e) => e.target.value !== '' && simpanLembar({ lantai: Math.round(Number(e.target.value)) })}
              className="mt-1 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm disabled:opacity-40"
            />
            <span className="mt-0.5 block text-[10px] text-slate-400">0 = basemen</span>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Elevasi lantai (m)</span>
            <input
              key={sheet.id + 'e' + (sheet.elevasi ?? '')}
              type="number"
              step="0.05"
              defaultValue={sheet.elevasi ?? ''}
              placeholder={`otomatis: ${(gedung.get(sheet.id)?.elevasi ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`}
              disabled={sheet.peran === 'lain'}
              onBlur={(e) => {
                const v = e.target.value === '' ? null : Number(e.target.value)
                if (v !== (sheet.elevasi ?? null)) simpanLembar({ elevasi: v })
              }}
              className="mt-1 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm disabled:opacity-40"
            />
            <span className="mt-0.5 block text-[10px] text-slate-400">kosongkan = dihitung dari tinggi dinding lantai bawahnya</span>
          </label>
          <div>
            <span className="text-xs font-medium text-slate-600">Titik acuan (penyejajar lembar)</span>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  setAlat('acuan')
                  setDraft([])
                  setMsg({ ok: true, t: 'Klik titik acuan di denah — titik yang sama di setiap lembar, mis. as kolom pojok kiri atas.' })
                }}
                className={`rounded-xl px-3 py-2 text-sm font-semibold ${alat === 'acuan' ? 'bg-brand-500 text-white' : 'bg-slate-900 text-white'}`}
              >
                {sheet.acuan ? 'Pindahkan acuan' : 'Pasang acuan'}
              </button>
              {sheet.acuan && (
                <button onClick={() => simpanLembar({ acuan: null })} className="text-xs text-slate-500 underline">
                  hapus
                </button>
              )}
              <span className={`text-[11px] ${sheet.acuan ? 'text-emerald-700' : 'text-amber-700'}`}>
                {sheet.acuan ? 'terpasang' : sheets.length > 1 ? 'belum — lembar bisa bergeser di 3D gedung' : 'belum perlu (1 lembar)'}
              </span>
            </div>
          </div>
          <div className="rounded-2xl bg-indigo-50/70 p-3 md:col-span-5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-indigo-900">Tampilkan lantai lain di bingkai ini</span>
              <select
                value={bayanganId ?? ''}
                onChange={(e) => setBayanganId(e.target.value || null)}
                className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">— tidak —</option>
                {sheets
                  .filter((x) => x.id !== sheet.id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {labelLembar(x)} · {x.name}
                    </option>
                  ))}
              </select>
              {bayangan && (
                <>
                  <label className="flex items-center gap-1.5 text-xs text-indigo-900">
                    <input type="checkbox" checked={bayanganGambar} onChange={(e) => setBayanganGambar(e.target.checked)} /> gambar denahnya juga
                  </label>
                  <span className="mx-1 h-4 w-px bg-indigo-200" />
                  <button onClick={() => salinDariBayangan(true)} className="rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700">
                    Salin dinding & kolom ke lembar ini
                  </button>
                  <button onClick={() => salinDariBayangan(false)} className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50">
                    Salin semua ukuran
                  </button>
                </>
              )}
            </div>
            {bayangan && (!bayangan.sejajar || !bayangan.skalaOk) && (
              <p className="mt-1.5 text-[11px] text-amber-700">
                {!bayangan.skalaOk ? 'Salah satu lembar belum dikalibrasi — bayangan memakai skala 1:1. ' : ''}
                {!bayangan.sejajar ? 'Pasang titik acuan di KEDUA lembar supaya bayangan pas di posisinya.' : ''}
              </p>
            )}
            <p className="mt-1 text-[11px] text-indigo-900/70">
              Garis ungu putus-putus = ukuran lantai lain. Telusuri lantai 2 tepat di atas kolom & dinding lantai 1, atau salin lalu ubah yang berbeda.
            </p>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500 md:col-span-5">
            <b>Bangunan bertingkat:</b> unggah satu denah per lantai, isi “Lantai ke-”, lalu pasang titik acuan di titik yang sama
            (as kolom yang menerus) pada tiap lembar. Denah atap diberi jenis “Denah atap”. Rencana listrik/plumbing per lantai boleh
            jadi lembar terpisah dengan nomor lantai yang sama. Di 3D pilih <b>Gedung</b> untuk melihat semua lantai bertumpuk; volume
            tetap dihitung per lembar dan dikirim ke RAB seperti biasa.
          </p>
        </div>
      )}

      {sheet && ekspor && (
        <div className="glass flex flex-wrap items-end gap-4 rounded-[24px] p-4">
          <div>
            <span className="text-xs font-medium text-slate-600">Format</span>
            <div className="mt-1 flex rounded-full bg-slate-900/[0.05] p-1 text-sm font-semibold">
              {(['pdf', 'jpg'] as const).map((k) => (
                <button key={k} onClick={() => setOpsiEkspor({ ...opsiEkspor, format: k })} className={`rounded-full px-4 py-1.5 ${opsiEkspor.format === k ? 'bg-white text-slate-900 shadow' : 'text-slate-500'}`}>
                  {k.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          {opsiEkspor.format === 'pdf' ? (
            <>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Isi</span>
                <select value={opsiEkspor.lingkup} onChange={(e) => setOpsiEkspor({ ...opsiEkspor, lingkup: e.target.value as 'lembar' | 'semua' })} className="mt-1 block rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm">
                  <option value="lembar">Lembar ini saja</option>
                  <option value="semua">Semua lembar ({sheets.length})</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Kertas</span>
                <select value={opsiEkspor.kertas} onChange={(e) => setOpsiEkspor({ ...opsiEkspor, kertas: e.target.value as 'a4' | 'a3' })} className="mt-1 block rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm">
                  <option value="a4">A4 landscape</option>
                  <option value="a3">A3 landscape</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                <input type="checkbox" checked={opsiEkspor.sertakan3d} onChange={(e) => setOpsiEkspor({ ...opsiEkspor, sertakan3d: e.target.checked })} />
                Sertakan tampilan 3D {tampilan === '2d' && <span className="text-xs text-amber-700">(buka tampilan 3D dulu)</span>}
              </label>
              <span className="pb-2 text-xs text-slate-500">Berkop perusahaan, denah + simbol, dan rekap volume per ukuran.</span>
            </>
          ) : (
            <div>
              <span className="text-xs font-medium text-slate-600">Tanda</span>
              <div className="mt-1 flex rounded-full bg-slate-900/[0.05] p-1 text-sm font-semibold">
                {(
                  [
                    ['watermark', 'Watermark GoStruc'],
                    ['kop', 'Tanpa watermark — pakai kop'],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} onClick={() => setOpsiEkspor({ ...opsiEkspor, jpg: k })} className={`rounded-full px-4 py-1.5 ${opsiEkspor.jpg === k ? 'bg-white text-slate-900 shadow' : 'text-slate-500'}`}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            disabled={mengekspor}
            onClick={async () => {
              setMengekspor(true)
              try {
                const { eksporJpg, eksporPdf } = await import('./ekspor')
                if (opsiEkspor.format === 'jpg') {
                  await eksporJpg({ lembar: sheet, marks: marksSheet, proyek, perusahaan, mode: opsiEkspor.jpg })
                } else {
                  const lembar = opsiEkspor.lingkup === 'semua' ? sheets : [sheet]
                  await eksporPdf({
                    lembar,
                    marks: marks.filter((m) => lembar.some((l) => l.id === m.sheet_id)),
                    proyek,
                    perusahaan,
                    snapshot3d: opsiEkspor.sertakan3d && tampilan !== '2d' ? (api3dRef.current?.snapshot() ?? null) : null,
                    judul3d: mode3d === 'gedung' ? 'Model 3D — gedung' : `Model 3D — ${sheet.name}`,
                    ahspNama: (id) => (id ? (ahspById.get(id)?.name ?? '-') : 'belum ditautkan'),
                    format: opsiEkspor.kertas,
                  })
                }
                setMsg({ ok: true, t: 'Berkas ekspor sudah diunduh.' })
              } catch (e) {
                setMsg({ ok: false, t: e instanceof Error ? e.message : 'Ekspor gagal' })
              } finally {
                setMengekspor(false)
              }
            }}
            className="ml-auto inline-flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-glow)] disabled:opacity-60"
          >
            {mengekspor ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Unduh {opsiEkspor.format.toUpperCase()}
          </button>
        </div>
      )}

      {msg && (
        <div className={`flex items-start justify-between gap-3 rounded-2xl px-4 py-3 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
          <div>
            {msg.t}
            {msg.lanjut && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold">Langkah berikutnya:</span>
                {msg.lanjut.map((l) => (
                  <a key={l.href} href={l.href} className="rounded-full bg-white px-3 py-1 font-semibold text-slate-800 shadow-sm hover:bg-slate-50">
                    {l.label} →
                  </a>
                ))}
              </div>
            )}
          </div>
          <button onClick={() => setMsg(null)} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>
      )}

      {!sheet ? (
        <div className="glass flex min-h-[420px] flex-col items-center justify-center gap-4 rounded-[28px] p-10 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-500">
            <FileUp size={28} />
          </span>
          <div>
            <p className="text-lg font-semibold text-slate-900">Unggah denah untuk mulai mengukur</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              Ekspor denah dari SketchUp/AutoCAD ke PDF atau PNG. Satu kali kalibrasi, lalu ukur dinding, lantai, plat, dan
              titik langsung di atas gambar — hasilnya terlihat sebagai 3D dan masuk ke RAB.
            </p>
          </div>
          <ol className="grid max-w-3xl grid-cols-1 gap-2 text-left text-sm sm:grid-cols-4">
            {['Unggah denah', 'Kalibrasi 1 dimensi', 'Ukur & tautkan ke AHSP', 'Kirim ke RAB'].map((t, i) => (
              <li key={t} className="rounded-2xl bg-white/70 p-3">
                <span className="text-xs font-semibold text-brand-600">Langkah {i + 1}</span>
                <p className="mt-0.5 font-medium text-slate-800">{t}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className={`grid gap-4 ${tampilan === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
            {/* ================= 2D ================= */}
            {tampilan !== '3d' && (
              <div className="glass relative h-[68vh] min-h-[460px] overflow-hidden rounded-[28px]">
                {/* toolbar */}
                <div className="absolute left-3 top-3 z-10 flex flex-col gap-1 rounded-[20px] bg-white/90 p-1.5 shadow-lg backdrop-blur">
                  <button
                    title="Pustaka pekerjaan (B)"
                    onClick={() => setPustakaBuka(true)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition ${presetAktif ? 'bg-brand-500 text-white' : 'bg-brand-50 text-brand-600 hover:bg-brand-100'}`}
                  >
                    <LibraryBig size={17} />
                  </button>
                  <div className="my-0.5 h-px bg-slate-900/10" />
                  {ALAT.map((a) => (
                    <button
                      key={a.key}
                      title={`${a.label} (${a.kunci})`}
                      onClick={() => {
                        setAlat(a.key)
                        setPresetAktif(null)
                        setDraft([])
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                        alat === a.key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-900/5'
                      } ${a.key === 'kalibrasi' && !pxPerM ? 'ring-2 ring-amber-400' : ''}`}
                    >
                      <a.icon size={17} />
                    </button>
                  ))}
                  <div className="my-1 h-px bg-slate-900/10" />
                  <button
                    title="Urungkan (Ctrl+Z)"
                    disabled={!bisaUrung}
                    onClick={urungkan}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5 disabled:opacity-30"
                  >
                    <Undo2 size={16} />
                  </button>
                  <button
                    title="Ulangi (Ctrl+Y)"
                    disabled={!bisaUlang}
                    onClick={ulangi}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5 disabled:opacity-30"
                  >
                    <Redo2 size={16} />
                  </button>
                  <div className="mx-auto my-1 h-px w-5 bg-slate-900/10" />
                  <button title="Perbesar" onClick={() => zoomDi(1.4)} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5">
                    <Plus size={16} />
                  </button>
                  <button title="Perkecil" onClick={() => zoomDi(1 / 1.4)} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5">
                    <Minus size={16} />
                  </button>
                  <button title="Pas layar" onClick={fit} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5">
                    <Maximize size={15} />
                  </button>
                </div>

                {presetAktif && PRESET_BY_KEY.get(presetAktif) && (() => {
                  const pr = PRESET_BY_KEY.get(presetAktif)!
                  const k = KATEGORI_BY_KEY.get(pr.kategori)!
                  return (
                    <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 py-1 pl-1 pr-2 shadow-lg backdrop-blur">
                      <IkonKategori kategori={pr.kategori} size={14} />
                      <span className="text-xs">
                        <span className="font-semibold" style={{ color: k.warna }}>{k.label}</span>
                        <span className="text-slate-400"> · </span>
                        <span className="font-semibold text-slate-900">{pr.label}</span>
                      </span>
                      <button onClick={() => setPustakaBuka(true)} className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-brand-600 hover:bg-brand-50">Ganti</button>
                      <button onClick={() => { setPresetAktif(null); setAlat('pilih'); setDraft([]) }} className="text-slate-400 hover:text-slate-700" aria-label="Lepas pekerjaan">
                        <X size={14} />
                      </button>
                    </div>
                  )
                })()}

                {legenda.length > 0 && (
                  <div className="absolute bottom-14 right-3 z-10 hidden sm:block">
                    <LegendaSimbol items={legenda} />
                  </div>
                )}
                {draft.length === 0 && (
                  <div className="absolute right-3 top-3 z-10 flex flex-wrap items-center justify-end gap-1.5 text-[11px] font-semibold">
                    {bayangan ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 py-1 pl-2.5 pr-1 text-white shadow-sm">
                        Bayangan {labelLembar(bayangan.lembar)}
                        <button onClick={() => setBayanganId(null)} className="rounded-full p-0.5 hover:bg-white/20" aria-label="Matikan bayangan">
                          <X size={12} />
                        </button>
                      </span>
                    ) : (
                      sheets.length > 1 &&
                      (() => {
                        const bawah = sheets
                          .filter((x) => x.id !== sheet.id && x.peran === 'denah' && x.lantai < (sheet.peran === 'atap' ? 99 : sheet.lantai))
                          .sort((a, b) => b.lantai - a.lantai)[0]
                        return bawah ? (
                          <button onClick={() => setBayanganId(bawah.id)} className="rounded-full bg-white/90 px-2.5 py-1 text-indigo-700 shadow-sm hover:bg-white" title="Tampilkan lantai di bawahnya samar di bingkai ini">
                            + Bayangan {labelLembar(bawah)}
                          </button>
                        ) : null
                      })()
                    )}
                    <div className="flex rounded-full bg-white/90 p-0.5 shadow-sm" title="Label ukuran di gambar">
                      {(
                        [
                          ['auto', 'Label'],
                          ['nomor', 'Nomor'],
                          ['sembunyi', 'Tanpa'],
                        ] as const
                      ).map(([k, l]) => (
                        <button key={k} onClick={() => setModeLabel(k)} className={`rounded-full px-2.5 py-1 ${modeLabel === k ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>
                          {l}
                        </button>
                      ))}
                    </div>
                    <span className="pointer-events-none rounded-full bg-white/85 px-2.5 py-1 text-slate-600 shadow-sm">{Math.round(s * 100)}%</span>
                  </div>
                )}

                {/* bilah ukuran terpilih — hapus/kartu langsung dari gambar */}
                {sel && sel.sheet_id === sheet.id && draft.length === 0 && (
                  <div className="absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full bg-slate-900 py-1 pl-3 pr-1 text-xs text-white shadow-xl">
                    <span className="mr-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-slate-900">{nomorMark.get(sel.id)}</span>
                    <span className="max-w-[180px] truncate font-semibold">{sel.label}</span>
                    <span className="mx-1 hidden text-white/50 sm:inline">seret untuk memindah · titik oranye untuk mengubah bentuk</span>
                    <button onClick={() => setKartuId(sel.id)} className="rounded-full px-2.5 py-1 font-semibold hover:bg-white/10">
                      Kartu
                    </button>
                    <button onClick={() => hapusUkuran(sel)} className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2.5 py-1 font-semibold hover:bg-red-600" title="Hapus (Delete)">
                      <Trash2 size={12} /> Hapus
                    </button>
                    <button onClick={() => setSelId(null)} className="rounded-full p-1 hover:bg-white/10" aria-label="Batal pilih">
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* petunjuk */}
                <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-900/85 px-3.5 py-1.5 text-xs text-white backdrop-blur">
                    {alat === 'pilih'
                      ? 'Klik ukuran untuk memilih · seret latar untuk menggeser · roda/cubit untuk zoom · Ctrl+Z urungkan'
                      : alat === 'kalibrasi'
                        ? 'Klik dua ujung dimensi yang diketahui panjangnya'
                        : alat === 'acuan'
                          ? 'Klik titik acuan: titik yang sama di semua lembar (mis. as kolom pojok kiri atas)'
                          : `${TIPE_INFO[alat].bantuan} · Backspace hapus titik · Esc batal`}
                  </span>
                  {hasilDraft && (
                    <span className="rounded-full bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-white">
                      {fmt(hasilDraft.nilai)} {hasilDraft.satuan}
                    </span>
                  )}
                  {!pxPerM && alat !== 'kalibrasi' && (
                    <span className="rounded-full bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-amber-950">Belum dikalibrasi</span>
                  )}
                </div>

                <div
                  ref={wrapRef}
                  className={`absolute inset-0 select-none bg-[#e9eae5] ${alat === 'pilih' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerCancel}
                  onLostPointerCapture={hentikanGeser}
                  onPointerLeave={() => setKursor(null)}
                  style={{ touchAction: 'none' }}
                  onDoubleClick={onDouble}
                  onContextMenu={(e) => e.preventDefault()}
                  // Klik tengah di Windows menyalakan "autoscroll": halaman ikut naik-turun mengikuti
                  // kursor walau kursornya sudah di luar bingkai. Dicegah di sumbernya.
                  onMouseDown={(e) => e.button === 1 && e.preventDefault()}
                  onAuxClick={(e) => e.preventDefault()}
                >
                  <div
                    className="absolute left-0 top-0 origin-top-left"
                    style={{ width: sheet.width, height: sheet.height, transform: `translate(${view.tx}px, ${view.ty}px) scale(${s})` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sheet.image_url} alt={sheet.name} width={sheet.width} height={sheet.height} draggable={false} className="pointer-events-none block bg-white" />
                    <svg className="absolute inset-0 overflow-visible" width={sheet.width} height={sheet.height} viewBox={`0 0 ${sheet.width} ${sheet.height}`}>
                      {/* bayangan lembar lain (lantai bawah/atas) — samar, tidak bisa diklik */}
                      {bayangan && (
                        <g className="pointer-events-none">
                          {bayanganGambar && (
                            <image
                              href={bayangan.lembar.image_url}
                              x={bayangan.aC.x - bayangan.aO.x * bayangan.k}
                              y={bayangan.aC.y - bayangan.aO.y * bayangan.k}
                              width={bayangan.lembar.width * bayangan.k}
                              height={bayangan.lembar.height * bayangan.k}
                              opacity={0.28}
                              style={{ mixBlendMode: 'multiply' }}
                            />
                          )}
                          {bayangan.marks.map((m) => {
                            const pts = m.points.map(bayangan.ubah)
                            const str = pts.map((p) => `${p.x},${p.y}`).join(' ')
                            if (m.tipe === 'jumlah')
                              return pts.map((p, i) => <circle key={`${m.id}${i}`} cx={p.x} cy={p.y} r={5 / s} fill="none" stroke="#6366f1" strokeOpacity={0.7} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />)
                            return TIPE_INFO[m.tipe].poligon ? (
                              <polygon key={m.id} points={str} fill="#6366f1" fillOpacity={0.05} stroke="#6366f1" strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
                            ) : (
                              <polyline key={m.id} points={str} fill="none" stroke="#6366f1" strokeOpacity={0.65} strokeWidth={m.tipe === 'dinding' ? 4 : 2} strokeDasharray="7 5" vectorEffect="non-scaling-stroke" />
                            )
                          })}
                        </g>
                      )}
                      {marksSheet.map((m) => {
                        const info = TIPE_INFO[m.tipe]
                        const aktif = m.id === selId
                        const h = ukur(m, pxPerM)
                        const pts = m.points.map((p) => `${p.x},${p.y}`).join(' ')
                        return (
                          <g
                            key={m.id}
                            onPointerEnter={() => setSorotId(m.id)}
                            onPointerLeave={() => setSorotId((x) => (x === m.id ? null : x))}
                            // catat yang kena saat ditekan; pemilihan diputuskan pembungkus saat dilepas
                            onPointerDown={() => {
                              if (alat === 'pilih') kenaMarkRef.current = m.id
                            }}
                            onDoubleClick={(e) => {
                              if (alat !== 'pilih') return
                              e.stopPropagation()
                              setSelId(m.id)
                              setKartuId(m.id)
                            }}
                            className={alat === 'pilih' ? 'cursor-pointer' : ''}
                          >
                            {m.tipe === 'jumlah' ? (
                              m.points.map((p, i) => {
                                const b = bukaan2d.get(`${m.id}:${i}`)
                                return (
                                  <g key={i}>
                                    {/* area sentuh tak terlihat supaya simbol kecil tetap mudah diklik */}
                                    <circle cx={p.x} cy={p.y} r={16 / s} fill="transparent" />
                                    <SimbolTitik preset={m.preset} x={b?.x ?? p.x} y={b?.y ?? p.y} s={s} warna={m.warna} aktif={aktif} sudut={b?.sudut} lebarPx={b?.lebarPx ?? diameterTanggaPutar(m, pxPerM)} />
                                  </g>
                                )
                              })
                            ) : info.poligon ? (
                              <polygon points={pts} fill={m.warna} fillOpacity={aktif ? 0.35 : 0.18} stroke={m.warna} strokeWidth={aktif ? 4 : 2.5} strokeDasharray={m.preset?.startsWith('plafon') ? '10 6' : undefined} vectorEffect="non-scaling-stroke" />
                            ) : (
                              (() => {
                                const tg = ukuranTangga2d(m, pxPerM)
                                if (tg)
                                  return (
                                    <>
                                      <polyline points={pts} fill="none" stroke="transparent" strokeWidth={Math.max(18, tg.lebarPx * s)} vectorEffect="non-scaling-stroke" />
                                      <GarisTangga points={m.points} lebarPx={tg.lebarPx} n={tg.n} warna={m.warna} aktif={aktif} s={s} />
                                    </>
                                  )
                                const gg = gayaGaris(m.preset)
                                const lebar = aktif ? gg.lebar + 3 : gg.lebar
                                return (
                                  <>
                                    <polyline points={pts} fill="none" stroke="transparent" strokeWidth={18} vectorEffect="non-scaling-stroke" />
                                    <polyline points={pts} fill="none" stroke={m.warna} strokeOpacity={0.92} strokeWidth={gg.ganda ? lebar + 3 : lebar} strokeDasharray={gg.dash} strokeLinecap={gg.dash ? 'butt' : 'round'} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                                    {gg.ganda && <polyline points={pts} fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={Math.max(1.5, lebar - 3)} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
                                  </>
                                )
                              })()
                            )}
                          </g>
                        )
                      })}

                      {/* label: anti tumpuk — yang tidak muat jadi lencana nomor (sama dengan nomor di daftar) */}
                      {modeLabel !== 'sembunyi' && (
                        <g className="pointer-events-none">
                          {labelTata.map((l) => {
                            const m = marksSheet.find((x) => x.id === l.id)
                            if (!m) return null
                            const fokus = l.id === selId || l.id === sorotId
                            const penuh = fokus || (modeLabel === 'auto' && l.mode === 'penuh')
                            if (!penuh && modeLabel === 'auto' && l.mode === 'sembunyi') return null
                            if (penuh)
                              return (
                                <text
                                  key={l.id}
                                  x={l.x}
                                  y={l.y}
                                  fontSize={12.5 / s}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fontWeight={600}
                                  fill="#141412"
                                  stroke="#fff"
                                  strokeWidth={4 / s}
                                  paintOrder="stroke"
                                >
                                  <tspan fill={m.warna} fontWeight={800}>{l.nomor}</tspan> {l.teks}
                                </text>
                              )
                            return (
                              <g key={l.id} transform={`translate(${l.x} ${l.y}) scale(${1 / s})`}>
                                <circle r={9} fill="#fff" stroke={m.warna} strokeWidth={2} />
                                <text fontSize={10} fontWeight={800} textAnchor="middle" dominantBaseline="central" fill="#141412">
                                  {l.nomor}
                                </text>
                              </g>
                            )
                          })}
                        </g>
                      )}

                      {/* pegangan titik ukuran terpilih — seret untuk memindah titik, seret garisnya untuk memindah seluruhnya */}
                      {sel && sel.sheet_id === sheet.id && alat === 'pilih' &&
                        sel.points.map((p, i) => (
                          <circle
                            key={i}
                            cx={p.x}
                            cy={p.y}
                            r={6 / s}
                            fill="#fff"
                            stroke="#fd6701"
                            strokeWidth={2.5}
                            vectorEffect="non-scaling-stroke"
                            className="cursor-move"
                            onPointerDown={() => {
                              titikKenaRef.current = i
                            }}
                          />
                        ))}

                      {/* gambar yang sedang dibuat */}
                      {garisDraft.length > 0 && (
                        <g className="pointer-events-none">
                          {alatUkur && TIPE_INFO[alatUkur].poligon && garisDraft.length > 2 && (
                            <polygon points={garisDraft.map((p) => `${p.x},${p.y}`).join(' ')} fill={TIPE_INFO[alatUkur].warna} fillOpacity={0.15} />
                          )}
                          {alat !== 'jumlah' && (
                            <polyline
                              points={garisDraft.map((p) => `${p.x},${p.y}`).join(' ')}
                              fill="none"
                              stroke={alatUkur ? TIPE_INFO[alatUkur].warna : alat === 'kalibrasi' ? '#e11d48' : '#000'}
                              strokeWidth={3}
                              strokeDasharray="8 6"
                              vectorEffect="non-scaling-stroke"
                            />
                          )}
                          {draft.map((p, i) => (
                            <circle key={i} cx={p.x} cy={p.y} r={5 / s} fill="#fff" stroke="#141412" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                          ))}
                        </g>
                      )}
                      {sheet.acuan && (
                        <g transform={`translate(${sheet.acuan.x} ${sheet.acuan.y}) scale(${1 / s})`} className="pointer-events-none">
                          <circle r={11} fill="none" stroke="#e11d48" strokeWidth={2} />
                          <path d="M -17 0 L 17 0 M 0 -17 L 0 17" stroke="#e11d48" strokeWidth={2} />
                          <text x={14} y={-12} fontSize={11} fontWeight={700} fill="#e11d48" stroke="#fff" strokeWidth={3} paintOrder="stroke">
                            acuan
                          </text>
                        </g>
                      )}
                      {kursor && alat !== 'pilih' && (
                        <circle cx={kursor.x} cy={kursor.y} r={4 / s} fill="#fd6701" className="pointer-events-none" />
                      )}
                    </svg>
                  </div>
                </div>
                {draft.length > 0 && (
                  <div className="absolute right-3 top-3 z-10 flex gap-1.5">
                    <button onClick={() => setDraft((d) => d.slice(0, -1))} className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow">
                      <Undo2 size={13} /> Titik
                    </button>
                    {alat !== 'kalibrasi' && (
                      <button onClick={() => selesai(draft)} className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow">
                        Selesai (Enter)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ================= 3D ================= */}
            {tampilan !== '2d' && (
              <div className="glass relative h-[68vh] min-h-[460px] overflow-hidden rounded-[28px] bg-gradient-to-b from-white/60 to-[#e3e5df]">
                <Takeoff3D
                  lembar={lembar3d}
                  karpet={karpet3d}
                  selectedId={selId}
                  onSelect={pilih3d}
                  atap={atap3d}
                  plafon={plafon3d}
                  kunciBingkai={`${mode3d}|${sampaiLantai ?? ''}`}
                  onApi={(a) => (api3dRef.current = a)}
                  tarik={tarik3d}
                  onTarik={tarikTinggi}
                />
                {sel && (
                  <div className="absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full bg-slate-900 py-1 pl-3 pr-1 text-xs text-white shadow-xl">
                    <span className="max-w-[160px] truncate font-semibold">{sel.label}</span>
                    {tarik3d && (
                      <label className="ml-1 flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5" title="Atau tarik bola oranye naik-turun">
                        <span className="text-white/60">tinggi</span>
                        <input
                          key={`${sel.id}-${tarik3d.nilai}`}
                          type="number"
                          step="0.05"
                          min={0.05}
                          defaultValue={tarik3d.nilai}
                          onBlur={(e) => {
                            const v = Number(e.target.value)
                            if (v > 0 && v !== tarik3d.nilai) ubahUkuran(sel, denganTinggi(sel, v))
                          }}
                          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                          className="w-14 bg-transparent text-right font-semibold outline-none"
                        />
                        <span className="text-white/60">m</span>
                      </label>
                    )}
                    <button onClick={() => setKartuId(sel.id)} className="rounded-full px-2.5 py-1 font-semibold hover:bg-white/10">
                      Kartu
                    </button>
                    <button onClick={() => hapusUkuran(sel)} className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2.5 py-1 font-semibold hover:bg-red-600">
                      <Trash2 size={12} /> Hapus
                    </button>
                    <button onClick={() => setSelId(null)} className="rounded-full p-1 hover:bg-white/10" aria-label="Batal pilih">
                      <X size={14} />
                    </button>
                  </div>
                )}
                {/* Satu baris kontrol yang membungkus rapi — dulu dua grup absolut kiri & kanan saling menimpa di panel sempit. */}
                <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                  <div className="flex rounded-full bg-white/95 p-0.5 shadow">
                    {(['lembar', 'gedung'] as const).map((k) => (
                      <button key={k} onClick={() => setMode3d(k)} className={`rounded-full px-3 py-1 ${mode3d === k ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>
                        {k === 'lembar' ? 'Lembar ini' : 'Gedung'}
                      </button>
                    ))}
                  </div>
                  {mode3d === 'gedung' && daftarLantai.length > 1 && (
                    <select
                      value={sampaiLantai ?? ''}
                      onChange={(e) => setSampaiLantai(e.target.value === '' ? null : Number(e.target.value))}
                      className="rounded-full bg-white/95 px-3 py-1 shadow"
                      title="Potong gedung untuk melihat lantai di bawah"
                    >
                      <option value="">Semua lantai + atap</option>
                      {daftarLantai.map((lt) => (
                        <option key={lt} value={lt}>
                          Sampai {namaLantai(lt)}
                        </option>
                      ))}
                    </select>
                  )}
                  <span className="flex-1" />
                  <label className="inline-flex items-center gap-1 rounded-full bg-white/95 py-1 pl-3 pr-1 shadow">
                    <span className="text-slate-400">Atap</span>
                    <select value={atap3d} onChange={(e) => setAtap3d(e.target.value as ModeAtap)} className="bg-transparent pr-1 outline-none">
                      <option value="tampil">tampil</option>
                      <option value="tembus">tembus pandang</option>
                      <option value="sembunyi">sembunyi</option>
                    </select>
                  </label>
                  <button
                    onClick={() => setPlafon3d(!plafon3d)}
                    className={`rounded-full px-3 py-1 shadow ${plafon3d ? 'bg-slate-900 text-white' : 'bg-white/95 text-slate-500'}`}
                    title={plafon3d ? 'Sembunyikan plafon' : 'Tampilkan plafon'}
                  >
                    Plafon
                  </button>
                  <button onClick={() => api3dRef.current?.pas()} className="rounded-full bg-white/95 p-1.5 text-slate-600 shadow" title="Pas layar">
                    <Maximize size={13} />
                  </button>
                </div>
                <span className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow">
                  {mode3d === 'lembar' && sheet.peran === 'atap'
                    ? `Atap · di +${(gedung.get(sheet.id)?.elevasi ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} m (puncak gedung)`
                    : mode3d === 'lembar'
                    ? `${labelLembar(sheet)} · tinggi lantai ${(gedung.get(sheet.id)?.tinggiLantai ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} m`
                    : ringkasElevasi}
                </span>
                {mode3d === 'lembar' && sheet.peran === 'atap' && (
                  <span className="absolute left-3 top-[3.25rem] z-10 rounded-full bg-amber-50 px-3 py-1 text-[11px] text-amber-800 shadow">
                    Lembar atap — buka “Gedung” untuk melihatnya di atas lantai teratas.
                  </span>
                )}
                <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-slate-900/85 px-3.5 py-1.5 text-xs text-white">
                  Seret: putar · klik kanan: geser · roda: zoom
                </span>
              </div>
            )}
          </div>

          {/* ================= panel ================= */}
          <div className="space-y-4">
            {sel ? (
              (() => {
                const pr = sel.preset ? PRESET_BY_KEY.get(sel.preset) : undefined
                const k = pr ? KATEGORI_BY_KEY.get(pr.kategori) : undefined
                const kon = kontribusiMark(sel, skalaMark(sel))
                const tertaut = kon.filter((x) => x.ahsp_item_id).length
                return (
                  <section className="glass overflow-hidden rounded-[24px]">
                    <div className="flex items-start gap-3 p-4" style={{ background: k ? `${k.warna}12` : undefined }}>
                      <IkonKategori kategori={sel.kategori} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: k?.warna ?? '#64748b' }}>
                          {k?.label ?? 'Ukuran bebas'} · {TIPE_INFO[sel.tipe].label}
                        </p>
                        <p className="truncate font-semibold text-slate-900">{sel.label}</p>
                      </div>
                      <button onClick={() => setSelId(null)} className="text-slate-400 hover:text-slate-700" aria-label="Tutup">
                        <X size={16} />
                      </button>
                    </div>
                    <ul className="space-y-1 px-4 pb-1">
                      {kon.map((x) => (
                        <li key={x.kunci} className="flex items-baseline justify-between gap-2 border-b border-slate-900/5 py-1.5 last:border-0">
                          <span className="min-w-0 truncate text-xs text-slate-600">
                            {!x.ahsp_item_id && <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle" />}
                            {x.label}
                          </span>
                          <span className="shrink-0 text-sm font-semibold text-slate-900">
                            {fmt(x.volume)} <span className="text-[11px] font-normal text-slate-400">{x.satuan}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex items-center justify-between gap-2 p-4 pt-2">
                      <span className={`text-[11px] ${tertaut === kon.length ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {tertaut}/{kon.length} tertaut AHSP
                      </span>
                      <button onClick={() => setKartuId(sel.id)} className="rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-500">
                        Buka kartu detail
                      </button>
                    </div>
                  </section>
                )
              })()
            ) : (
              <section className="glass rounded-[24px] p-4 text-sm text-slate-600">
                <p className="font-semibold text-slate-900">Cara cepat</p>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed">
                  <li>
                    <b>Kalibrasi (K)</b>: klik dua ujung satu dimensi yang tertulis di denah, isi panjangnya.
                  </li>
                  <li>
                    <b>Dinding (D)</b>: telusuri as dinding — hasil m² = panjang × tinggi − bukaan.
                  </li>
                  <li>
                    <b>Luas (L)</b> untuk lantai/keramik/plafon, <b>Plat (P)</b> untuk beton (m³), <b>Jumlah (J)</b> untuk kolom/titik.
                  </li>
                  <li>
                    <b>Pustaka (B)</b>: pilih pekerjaan (pintu, plumbing, atap, keramik…) — satu ukuran langsung jadi beberapa item RAB.
                  </li>
                  <li>Klik ganda ukuran untuk membuka kartunya → periksa tautan AHSP → <b>Kirim ke RAB</b>.</li>
                </ol>
              </section>
            )}

            <section className="glass rounded-[24px] p-4">
              <div className="flex items-center justify-between">
                <p className="text-[15px] font-semibold text-slate-900">Ukuran di lembar ini</p>
                <span className="text-xs text-slate-400">{marksSheet.length}</span>
              </div>
              <div className="mt-2 max-h-[300px] space-y-2 overflow-auto">
                {marksSheet.length === 0 && <p className="text-xs text-slate-500">Belum ada ukuran.</p>}
                {[...KATEGORI.map((k) => k.key as string), '_'].map((kk) => {
                  const isi = marksSheet.filter((m) => (m.kategori ?? '_') === kk)
                  if (!isi.length) return null
                  const k = KATEGORI_BY_KEY.get(kk as never)
                  return (
                    <div key={kk}>
                      <p className="mb-0.5 flex items-center gap-1.5 px-1 text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: k?.warna ?? '#94a3b8' }}>
                        {k?.label ?? 'Ukuran bebas'} <span className="font-normal text-slate-400">{isi.length}</span>
                      </p>
                      <ul className="space-y-0.5">
                        {isi.map((m) => {
                          const kon = kontribusiMark(m, pxPerM)
                          const utama = kon[0]
                          const kurang = kon.some((x) => !x.ahsp_item_id)
                          return (
                            <li key={m.id}>
                              <button
                                onClick={() => {
                                  setSelId(m.id)
                                  setAlat('pilih')
                                }}
                                onDoubleClick={() => setKartuId(m.id)}
                                className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition ${m.id === selId ? 'bg-slate-900 text-white' : 'hover:bg-white/80'}`}
                              >
                                <span
                                  className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-bold"
                                  style={{ background: m.id === selId ? '#fff' : `${m.warna}22`, color: m.id === selId ? '#141412' : m.warna }}
                                >
                                  {nomorMark.get(m.id)}
                                </span>
                                <span className="min-w-0 flex-1 truncate">{m.label}</span>
                                {kurang && <span className={`text-[10px] ${m.id === selId ? 'text-amber-300' : 'text-amber-600'}`}>AHSP?</span>}
                                <span className="shrink-0 text-xs font-semibold">
                                  {fmt(utama?.volume ?? 0)} {utama?.satuan}
                                  {kon.length > 1 && <span className="ml-1 font-normal opacity-60">+{kon.length - 1}</span>}
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )
                })}
              </div>
              <button
                onClick={() => confirm(`Hapus lembar "${sheet.name}" beserta semua ukurannya?`) &&
                  start(async () => {
                    const r = await hapusLembar(projectId, sheet.id)
                    if (!r.ok) return setMsg({ ok: false, t: r.error })
                    setSheets((ss) => ss.filter((x) => x.id !== sheet.id))
                    setMarks((ms) => ms.filter((x) => x.sheet_id !== sheet.id))
                    setSheetId(sheets.find((x) => x.id !== sheet.id)?.id ?? null)
                  })}
                className="mt-3 text-[11px] text-slate-400 hover:text-red-600"
              >
                Hapus lembar ini
              </button>
            </section>

            <section className="rounded-[24px] bg-slate-900 p-4 text-white">
              <p className="text-[15px] font-semibold">Rekap ke RAB</p>
              <p className="text-[11px] text-white/50">Semua lembar · per item AHSP</p>
              <ul className="mt-3 max-h-[220px] space-y-1.5 overflow-auto">
                {rekap.length === 0 && <li className="text-xs text-white/60">Tautkan ukuran ke item AHSP untuk muncul di sini.</li>}
                {rekap.map((r) => {
                  const a = ahspById.get(r.ahsp_item_id)
                  const cocok = a && satuanSetara(a.unit) === satuanSetara(r.satuanUkur)
                  return (
                    <li key={r.ahsp_item_id} className="rounded-xl bg-white/[0.07] px-3 py-2">
                      <p className="truncate text-xs">{a?.name ?? 'Item AHSP'}</p>
                      <p className="truncate text-[10px] text-white/40">{r.asal.join(' · ')}</p>
                      <p className={`text-sm font-semibold ${cocok ? '' : 'text-amber-300'}`}>
                        {fmt(r.volume)} {a?.unit ?? r.satuanUkur}
                        <span className="ml-1 text-[10px] font-normal text-white/50">({r.jumlahMark} ukuran)</span>
                        {!cocok && <span className="block text-[10px] font-normal">satuan tidak cocok — tidak dikirim</span>}
                      </p>
                    </li>
                  )
                })}
              </ul>
              <button
                disabled={pending || rekap.length === 0}
                onClick={kirim}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                {pending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Kirim ke RAB
              </button>
              <p className="mt-2 text-[10px] leading-relaxed text-white/50">
                Dikirim ulang = volume diperbarui, tidak dobel. Baris RAB yang diisi manual tidak disentuh.
              </p>
            </section>

            <p className="flex items-center gap-1.5 px-1 text-[11px] text-slate-400">
              <Hand size={12} /> Tahan <b>Shift</b> untuk garis lurus · titik otomatis menempel ke titik terdekat</p>
          </div>
        </div>
      )}

      {pustakaBuka && <PustakaModal aktif={presetAktif} onClose={() => setPustakaBuka(false)} onPilih={pilihPreset} />}
      {kartu && (
        <KartuPekerjaan
          key={kartu.id}
          mark={kartu}
          pxPerM={skalaMark(kartu)}
          ahspItems={ahspItems}
          bukaanLembar={marks.filter((m) => m.sheet_id === kartu.sheet_id).reduce((t, m) => t + bukaanMark(m), 0)}
          onClose={() => setKartuId(null)}
          onUbah={(patch) => {
            const baru = { ...kartu, ...patch, params: (patch.params ?? kartu.params) || {}, tautan: (patch.tautan ?? kartu.tautan) || {} } as MarkRow
            ubahUkuran(kartu, baru, true)
          }}
          onHapus={() => hapusUkuran(kartu)}
        />
      )}
    </div>
  )
}

/** Label di tengah segmen terpanjang (garis/dinding), di titik berat (bidang), atau di samping titik pertama (jumlah). */
function posisiLabel(tipe: TipeUkur, pts: Titik[]): [number, number] {
  if (pts.length === 0) return [0, 0]
  if (tipe === 'jumlah') return [pts[0].x + 18, pts[0].y - 18]
  if (TIPE_INFO[tipe].poligon) {
    const a = pts.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 })
    return [a.x / pts.length, a.y / pts.length]
  }
  let terbaik = 1
  let pjg = -1
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (d > pjg) {
      pjg = d
      terbaik = i
    }
  }
  const a = pts[terbaik - 1]
  const b = pts[terbaik] ?? a
  const datar = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
  return [(a.x + b.x) / 2 + (datar ? 0 : 0), (a.y + b.y) / 2 + (datar ? -16 : 0)]
}
