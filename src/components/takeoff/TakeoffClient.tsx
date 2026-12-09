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
  Loader2,
  Maximize,
  Minus,
  MousePointer2,
  PenLine,
  Plus,
  Ruler,
  Send,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import AhspCombobox, { type AhspOption } from '@/components/AhspCombobox'
import { uploadToBucket } from '@/lib/upload-client'
import { isPdfFile, pdfToImageBlobs } from '@/lib/pdf-to-images'
import {
  TIPE_INFO,
  lurusKan,
  pxPerMDariKalibrasi,
  rekapPerAhsp,
  satuanSetara,
  tempel,
  ukur,
  type Titik,
  type TipeUkur,
} from '@/lib/takeoff-ukur'
import {
  hapusLembar,
  hapusMark,
  kirimKeRab,
  simpanMark,
  tambahLembar,
  ubahLembar,
  type MarkRow,
  type SheetRow,
} from '@/app/(dashboard)/projects/[id]/takeoff/actions'

const Takeoff3D = dynamic(() => import('./Takeoff3D'), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-400">Menyiapkan 3D…</div>,
})

type Alat = 'pilih' | 'kalibrasi' | TipeUkur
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
}: {
  projectId: string
  sheetsAwal: SheetRow[]
  marksAwal: MarkRow[]
  ahspItems: AhspOption[]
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
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [pending, start] = useTransition()
  const wrapRef = useRef<HTMLDivElement>(null)
  const panRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)
  const shiftRef = useRef(false)

  const sheet = sheets.find((s) => s.id === sheetId) ?? null
  const pxPerM = sheet?.px_per_m ? Number(sheet.px_per_m) : null
  const marksSheet = useMemo(() => marks.filter((m) => m.sheet_id === sheetId), [marks, sheetId])
  const sel = marks.find((m) => m.id === selId) ?? null
  const ahspById = useMemo(() => new Map(ahspItems.map((a) => [a.id, a])), [ahspItems])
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
      const r = await simpanMark(projectId, {
        sheet_id: sheet.id,
        tipe,
        label: `${info.label} ${marks.filter((m) => m.tipe === tipe).length + 1}`,
        warna: info.warna,
        points: pts,
        tinggi: tipe === 'dinding' ? 3 : null,
        tebal: tipe === 'plat' ? 0.12 : null,
        pengurang: 0,
        ahsp_item_id: null,
      })
      if (!r.ok) return setMsg({ ok: false, t: r.error })
      setMarks((ms) => [...ms, r.data])
      setSelId(r.data.id)
    },
    [alat, sheet, projectId, marks],
  )

  // ---------- keyboard ----------
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftRef.current = true
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      if (e.key === 'Enter' && draft.length) selesai(draft)
      else if (e.key === 'Escape') setDraft([])
      else if (e.key === 'Backspace' && draft.length) setDraft((d) => d.slice(0, -1))
      else {
        const a = ALAT.find((x) => x.kunci.toLowerCase() === e.key.toLowerCase())
        if (a && !e.ctrlKey && !e.metaKey) {
          setAlat(a.key)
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
  }, [draft, selesai])

  // ---------- pointer ----------
  const onWheel = (e: React.WheelEvent) => {
    const r = wrapRef.current!.getBoundingClientRect()
    const mx = e.clientX - r.left
    const my = e.clientY - r.top
    const k = Math.exp(-e.deltaY * 0.0015)
    setView((v) => {
      const s = Math.min(8, Math.max(0.03, v.s * k))
      return { s, tx: mx - ((mx - v.tx) * s) / v.s, ty: my - ((my - v.ty) * s) / v.s }
    })
  }
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || e.button === 2 || alat === 'pilih') {
      panRef.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty }
      ;(e.target as Element).setPointerCapture?.(e.pointerId)
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (panRef.current) {
      const p = panRef.current
      setView((v) => ({ ...v, tx: p.tx + e.clientX - p.x, ty: p.ty + e.clientY - p.y }))
      return
    }
    if (alat !== 'pilih') setKursor(olah(keGambar(e)))
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const p = panRef.current
    panRef.current = null
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 3) return
    if (e.button !== 0) return
    if (alat === 'pilih') {
      setSelId(null)
      return
    }
    const q = olah(keGambar(e))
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

  // ---------- simpan perubahan detail ----------
  const ubahSel = (patch: Partial<MarkRow>) => {
    if (!sel) return
    const baru = { ...sel, ...patch }
    setMarks((ms) => ms.map((m) => (m.id === sel.id ? baru : m)))
    start(async () => {
      const r = await simpanMark(projectId, baru)
      if (!r.ok) setMsg({ ok: false, t: r.error })
    })
  }
  const hapusSel = () => {
    if (!sel || !confirm(`Hapus "${sel.label}"?`)) return
    const id = sel.id
    setMarks((ms) => ms.filter((m) => m.id !== id))
    setSelId(null)
    start(async () => {
      const r = await hapusMark(projectId, id)
      if (!r.ok) setMsg({ ok: false, t: r.error })
    })
  }

  const rekap = useMemo(() => rekapPerAhsp(marks as never, (m) => skalaMark(m as { sheet_id?: string })), [marks, skalaMark])
  const kirim = () =>
    start(async () => {
      const r = await kirimKeRab(projectId)
      if (!r.ok) return setMsg({ ok: false, t: r.error })
      const d = r.data
      setMsg({
        ok: d.dilewati.length === 0,
        t: `RAB diperbarui: ${d.baru} baris baru, ${d.diperbarui} diperbarui.${d.dilewati.length ? ' Dilewati — ' + d.dilewati.join('; ') : ''}`,
      })
      router.refresh()
    })

  // ---------- render ----------
  const s = view.s
  const garisDraft = draft.length && kursor ? [...draft, kursor] : draft
  const hasilDraft =
    alat !== 'pilih' && alat !== 'kalibrasi' && garisDraft.length > 1
      ? ukur({ tipe: alat, points: garisDraft, tinggi: alat === 'dinding' ? 3 : null, tebal: alat === 'plat' ? 0.12 : null, pengurang: 0 }, pxPerM)
      : null

  return (
    <div className="space-y-4">
      {/* ---- lembar & tampilan ---- */}
      <div className="glass flex flex-wrap items-center gap-2 rounded-[24px] p-2">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {sheets.map((sh) => (
            <button
              key={sh.id}
              onClick={() => {
                setSheetId(sh.id)
                setDraft([])
                setSelId(null)
              }}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                sh.id === sheetId ? 'bg-slate-900 text-white' : 'bg-white/70 text-slate-600 hover:bg-white'
              }`}
            >
              <span className="max-w-[180px] truncate">{sh.name}</span>
              <span className={`h-2 w-2 rounded-full ${sh.px_per_m ? 'bg-emerald-400' : 'bg-amber-400'}`} title={sh.px_per_m ? 'Terkalibrasi' : 'Belum dikalibrasi'} />
            </button>
          ))}
          {sheets.length === 0 && <span className="px-3 py-2 text-sm text-slate-500">Belum ada gambar</span>}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-[var(--shadow-glow)] hover:bg-brand-600">
          {uploading ? <Loader2 size={15} className="animate-spin" /> : <FileUp size={15} />}
          {uploading ?? 'Unggah denah (PDF/JPG/PNG)'}
          <input type="file" accept="image/*,application/pdf" multiple className="hidden" disabled={!!uploading} onChange={(e) => unggah(e.target.files)} />
        </label>
        <div className="flex rounded-full bg-slate-900/[0.05] p-1">
          {([
            ['2d', '2D', PenLine],
            ['split', '2D + 3D', Columns2],
            ['3d', '3D', Box],
          ] as const).map(([k, l, I]) => (
            <button
              key={k}
              onClick={() => setTampilan(k)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${tampilan === k ? 'bg-white text-slate-900 shadow' : 'text-slate-500'}`}
            >
              <I size={13} /> {l}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className={`flex items-start justify-between gap-3 rounded-2xl px-4 py-3 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
          {msg.t}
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
                  {ALAT.map((a) => (
                    <button
                      key={a.key}
                      title={`${a.label} (${a.kunci})`}
                      onClick={() => {
                        setAlat(a.key)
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
                  <button title="Perbesar" onClick={() => setView((v) => ({ ...v, s: Math.min(8, v.s * 1.25) }))} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5">
                    <Plus size={16} />
                  </button>
                  <button title="Perkecil" onClick={() => setView((v) => ({ ...v, s: Math.max(0.03, v.s / 1.25) }))} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5">
                    <Minus size={16} />
                  </button>
                  <button title="Pas layar" onClick={fit} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/5">
                    <Maximize size={15} />
                  </button>
                </div>

                {/* petunjuk */}
                <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-900/85 px-3.5 py-1.5 text-xs text-white backdrop-blur">
                    {alat === 'pilih'
                      ? 'Seret untuk menggeser · roda mouse untuk zoom · klik ukuran untuk menyunting'
                      : alat === 'kalibrasi'
                        ? 'Klik dua ujung dimensi yang diketahui panjangnya'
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
                  onWheel={onWheel}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerLeave={() => setKursor(null)}
                  onDoubleClick={onDouble}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <div
                    className="absolute left-0 top-0 origin-top-left"
                    style={{ width: sheet.width, height: sheet.height, transform: `translate(${view.tx}px, ${view.ty}px) scale(${s})` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sheet.image_url} alt={sheet.name} width={sheet.width} height={sheet.height} draggable={false} className="pointer-events-none block bg-white" />
                    <svg className="absolute inset-0" width={sheet.width} height={sheet.height} viewBox={`0 0 ${sheet.width} ${sheet.height}`}>
                      {marksSheet.map((m) => {
                        const info = TIPE_INFO[m.tipe]
                        const aktif = m.id === selId
                        const h = ukur(m, pxPerM)
                        const pts = m.points.map((p) => `${p.x},${p.y}`).join(' ')
                        const [cx, cy] = posisiLabel(m.tipe, m.points)
                        const pilih = (e: React.PointerEvent) => {
                          if (alat !== 'pilih') return
                          e.stopPropagation()
                          setSelId(m.id)
                        }
                        return (
                          <g key={m.id} onPointerUp={pilih} className={alat === 'pilih' ? 'cursor-pointer' : ''}>
                            {m.tipe === 'jumlah' ? (
                              m.points.map((p, i) => (
                                <circle key={i} cx={p.x} cy={p.y} r={7 / s} fill={m.warna} fillOpacity={0.85} stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                              ))
                            ) : info.poligon ? (
                              <polygon points={pts} fill={m.warna} fillOpacity={aktif ? 0.35 : 0.18} stroke={m.warna} strokeWidth={aktif ? 4 : 2.5} vectorEffect="non-scaling-stroke" />
                            ) : (
                              <polyline points={pts} fill="none" stroke={m.warna} strokeOpacity={0.9} strokeWidth={aktif ? 7 : m.tipe === 'dinding' ? 5 : 3} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                            )}
                            <text
                              x={cx}
                              y={cy}
                              fontSize={13 / s}
                              textAnchor={m.tipe === 'jumlah' ? 'start' : 'middle'}
                              dominantBaseline="middle"
                              fontWeight={600}
                              fill="#141412"
                              stroke="#fff"
                              strokeWidth={4 / s}
                              paintOrder="stroke"
                              className="pointer-events-none"
                            >
                              {m.label} · {fmt(h.nilai)} {h.satuan}
                            </text>
                          </g>
                        )
                      })}

                      {/* gambar yang sedang dibuat */}
                      {garisDraft.length > 0 && (
                        <g className="pointer-events-none">
                          {alat !== 'pilih' && alat !== 'kalibrasi' && TIPE_INFO[alat].poligon && garisDraft.length > 2 && (
                            <polygon points={garisDraft.map((p) => `${p.x},${p.y}`).join(' ')} fill={TIPE_INFO[alat].warna} fillOpacity={0.15} />
                          )}
                          {alat !== 'jumlah' && (
                            <polyline
                              points={garisDraft.map((p) => `${p.x},${p.y}`).join(' ')}
                              fill="none"
                              stroke={alat === 'kalibrasi' ? '#e11d48' : alat === 'pilih' ? '#000' : TIPE_INFO[alat].warna}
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
                  key={sheet.id}
                  marks={marksSheet}
                  pxPerM={pxPerM}
                  imageUrl={sheet.image_url}
                  width={sheet.width}
                  height={sheet.height}
                  selectedId={selId}
                  onSelect={setSelId}
                />
                <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-slate-900/85 px-3.5 py-1.5 text-xs text-white">
                  Putar: seret · Geser: klik kanan · Zoom: roda mouse · Klik objek untuk memilih
                </span>
              </div>
            )}
          </div>

          {/* ================= panel ================= */}
          <div className="space-y-4">
            {sel ? (
              <section className="glass rounded-[24px] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{TIPE_INFO[sel.tipe].label}</p>
                  <button onClick={() => setSelId(null)} className="text-slate-400 hover:text-slate-700" aria-label="Tutup">
                    <X size={16} />
                  </button>
                </div>
                <input
                  value={sel.label}
                  onChange={(e) => setMarks((ms) => ms.map((m) => (m.id === sel.id ? { ...m, label: e.target.value } : m)))}
                  onBlur={(e) => ubahSel({ label: e.target.value })}
                  className="mt-2 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm font-semibold"
                />
                {(() => {
                  const h = ukur(sel, skalaMark(sel))
                  return (
                    <div className="mt-3 rounded-2xl bg-slate-900 p-4 text-white">
                      <p className="num-display text-3xl">
                        {fmt(h.nilai)} <span className="text-base text-white/60">{h.satuan}</span>
                      </p>
                      <p className="mt-1 text-xs text-white/60">{h.info}</p>
                    </div>
                  )
                })()}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {sel.tipe === 'dinding' && (
                    <AngkaKecil key={`t-${sel.id}-${sel.tinggi}`} label="Tinggi (m)" value={sel.tinggi ?? 0} onCommit={(v) => ubahSel({ tinggi: v })} />
                  )}
                  {sel.tipe === 'plat' && <AngkaKecil key={`b-${sel.id}-${sel.tebal}`} label="Tebal (m)" value={sel.tebal ?? 0} onCommit={(v) => ubahSel({ tebal: v })} />}
                  {(sel.tipe === 'dinding' || sel.tipe === 'luas') && (
                    <AngkaKecil key={`p-${sel.id}-${sel.pengurang}`} label={sel.tipe === 'dinding' ? 'Bukaan pintu/jendela (m²)' : 'Pengurang (m²)'} value={sel.pengurang} onCommit={(v) => ubahSel({ pengurang: v })} />
                  )}
                  <label className="block">
                    <span className="text-[11px] text-slate-500">Warna</span>
                    <input type="color" value={sel.warna} onChange={(e) => ubahSel({ warna: e.target.value })} className="mt-1 h-9 w-full cursor-pointer rounded-xl border border-slate-900/10 bg-white" />
                  </label>
                </div>
                <div className="mt-3">
                  <span className="text-[11px] text-slate-500">Item pekerjaan AHSP</span>
                  <AhspCombobox
                    key={sel.id}
                    items={ahspItems}
                    name="ahsp"
                    defaultSelected={sel.ahsp_item_id ? (ahspById.get(sel.ahsp_item_id) ?? null) : null}
                    onSelect={(a) => ubahSel({ ahsp_item_id: a?.id ?? null })}
                  />
                  {sel.ahsp_item_id &&
                    ahspById.get(sel.ahsp_item_id) &&
                    satuanSetara(ahspById.get(sel.ahsp_item_id)!.unit) !== satuanSetara(ukur(sel, null).satuan) && (
                      <p className="mt-1 text-xs text-amber-700">
                        Satuan AHSP ({ahspById.get(sel.ahsp_item_id)!.unit}) tidak sama dengan hasil ukur ({ukur(sel, null).satuan}) — baris ini tidak akan dikirim.
                      </p>
                    )}
                </div>
                <button onClick={hapusSel} className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline">
                  <Trash2 size={13} /> Hapus ukuran
                </button>
              </section>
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
                  <li>Pilih ukuran → tautkan ke item AHSP → <b>Kirim ke RAB</b>.</li>
                </ol>
              </section>
            )}

            <section className="glass rounded-[24px] p-4">
              <div className="flex items-center justify-between">
                <p className="text-[15px] font-semibold text-slate-900">Ukuran di lembar ini</p>
                <span className="text-xs text-slate-400">{marksSheet.length}</span>
              </div>
              <ul className="mt-2 max-h-[240px] space-y-1 overflow-auto">
                {marksSheet.length === 0 && <li className="text-xs text-slate-500">Belum ada ukuran.</li>}
                {marksSheet.map((m) => {
                  const h = ukur(m, pxPerM)
                  return (
                    <li key={m.id}>
                      <button
                        onClick={() => {
                          setSelId(m.id)
                          setAlat('pilih')
                        }}
                        className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition ${m.id === selId ? 'bg-slate-900 text-white' : 'hover:bg-white/80'}`}
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: m.warna }} />
                        <span className="min-w-0 flex-1 truncate">{m.label}</span>
                        {!m.ahsp_item_id && <span className={`text-[10px] ${m.id === selId ? 'text-amber-300' : 'text-amber-600'}`}>tanpa AHSP</span>}
                        <span className="shrink-0 text-xs font-semibold">
                          {fmt(h.nilai)} {h.satuan}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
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

function AngkaKecil({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  // di-reset lewat `key` dari induk saat nilai/ukuran berganti
  const [v, setV] = useState(String(value ?? ''))
  return (
    <label className="block">
      <span className="text-[11px] text-slate-500">{label}</span>
      <input
        inputMode="decimal"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          const n = Number(v.replace(',', '.'))
          if (Number.isFinite(n) && n !== value) onCommit(n)
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="mt-1 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm"
      />
    </label>
  )
}
