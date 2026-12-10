'use client'

/**
 * Ekspor take-off: PDF berkop GoStruc dan JPG (watermark GoStruc, atau kop saja).
 *
 * Denah + semua ukurannya digambar ulang ke kanvas dari DATA, bukan tangkapan
 * layar — jadi hasilnya tajam di resolusi asli gambar, tidak terpengaruh zoom
 * yang sedang dipakai, dan simbolnya sama dengan yang tampil di layar
 * (komponen SimbolTitik/gayaGaris yang sama).
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { TIPE_INFO, ukur } from '@/lib/takeoff-ukur'
import { PRESET_BY_KEY, kontribusiMark, type MarkPustaka } from '@/lib/takeoff-pustaka'
import { posisiBukaan2d } from '@/lib/takeoff-bukaan'
import { aturLabel } from '@/lib/takeoff-label'
import { buatPdf, type Perusahaan } from '@/lib/pdf-gostruc'
import { GarisTangga, SimbolTitik, diameterTanggaPutar, gayaGaris, lebarBukaan, ukuranTangga2d } from './SimbolDenah'

export type MarkEkspor = MarkPustaka & { warna: string; sheet_id: string }
export type LembarEkspor = { id: string; name: string; image_url: string; width: number; height: number; px_per_m: number | null; lantai: number; peran: string }

const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
const MAKS_PX = 3600

function posLabel(tipe: string, pts: { x: number; y: number }[]): [number, number] {
  if (!pts.length) return [0, 0]
  if (tipe === 'jumlah') return [pts[0].x + 18, pts[0].y - 18]
  if (TIPE_INFO[tipe as keyof typeof TIPE_INFO]?.poligon) {
    const x = pts.reduce((a, p) => a + p.x, 0) / pts.length
    const y = pts.reduce((a, p) => a + p.y, 0) / pts.length
    return [x, y]
  }
  let best = 0
  let i0 = 1
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (l > best) {
      best = l
      i0 = i
    }
  }
  return [(pts[i0].x + pts[i0 - 1].x) / 2, (pts[i0].y + pts[i0 - 1].y) / 2]
}

function LapisanEkspor({ lembar, marks, s }: { lembar: LembarEkspor; marks: MarkEkspor[]; s: number }) {
  const ppm = lembar.px_per_m ? Number(lembar.px_per_m) : null
  const bukaan = posisiBukaan2d(marks, ppm, lebarBukaan)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={lembar.width} height={lembar.height} viewBox={`0 0 ${lembar.width} ${lembar.height}`} fontFamily="Arial, Helvetica, sans-serif">
      {marks.map((m) => {
        const info = TIPE_INFO[m.tipe]
        const pts = m.points.map((p) => `${p.x},${p.y}`).join(' ')
        const gg = gayaGaris(m.preset)
        const lebarGaris = (gg.ganda ? gg.lebar + 3 : gg.lebar) / s
        return (
          <g key={m.id}>
            {m.tipe === 'jumlah' ? (
              m.points.map((p, i) => {
                const b = bukaan.get(`${m.id}:${i}`)
                return <SimbolTitik key={i} preset={m.preset} x={b?.x ?? p.x} y={b?.y ?? p.y} s={s} warna={m.warna} sudut={b?.sudut} lebarPx={b?.lebarPx ?? diameterTanggaPutar(m, ppm)} />
              })
            ) : ukuranTangga2d(m, ppm) ? (
              <GarisTangga points={m.points} {...ukuranTangga2d(m, ppm)!} warna={m.warna} s={s} />
            ) : info.poligon ? (
              <polygon points={pts} fill={m.warna} fillOpacity={0.18} stroke={m.warna} strokeWidth={2.5 / s} />
            ) : (
              <>
                <polyline points={pts} fill="none" stroke={m.warna} strokeWidth={lebarGaris} strokeDasharray={gg.dash?.split(' ').map((x) => Number(x) / s).join(' ')} strokeLinejoin="round" />
                {gg.ganda && <polyline points={pts} fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={Math.max(1.5, gg.lebar - 3) / s} strokeLinejoin="round" />}
              </>
            )}
          </g>
        )
      })}
      {/* Label anti-tumpuk: yang muat ditulis lengkap, sisanya lencana nomor (lihat tabel/legenda). */}
      {aturLabel(
        marks.map((m, i) => {
          const h = ukur(m, ppm)
          const [x, y] = posLabel(m.tipe, m.points)
          return { id: m.id, x, y, teks: `${m.label} · ${fmt(h.nilai)} ${h.satuan}`, nomor: i + 1, prioritas: (m.tipe === 'jumlah' ? 0 : 1e6) + h.nilai }
        }),
        s,
        { halangan: marks.filter((m) => m.tipe === 'jumlah').flatMap((m) => m.points.map((p) => ({ x: p.x, y: p.y, r: 13 }))), lebarHuruf: 7 },
      ).map((l) => {
        const m = marks.find((x) => x.id === l.id)!
        if (l.mode === 'sembunyi') return null
        if (l.mode === 'nomor')
          return (
            <g key={l.id} transform={`translate(${l.x} ${l.y}) scale(${1 / s})`}>
              <circle r={10} fill="#fff" stroke={m.warna} strokeWidth={2.2} />
              <text fontSize={11} fontWeight={800} textAnchor="middle" dominantBaseline="central" fill="#141412">
                {l.nomor}
              </text>
            </g>
          )
        return (
          <text
            key={l.id}
            x={l.x}
            y={l.y}
            fontSize={13 / s}
            textAnchor="middle"
            dominantBaseline="middle"
            fontWeight={700}
            fill="#141412"
            stroke="#fff"
            strokeWidth={4 / s}
            paintOrder="stroke"
          >
            <tspan fill={m.warna} fontWeight={900}>{l.nomor}</tspan> {l.teks}
          </text>
        )
      })}
    </svg>
  )
}

function muat(src: string, cors = true): Promise<HTMLImageElement> {
  return new Promise((ok, gagal) => {
    const img = new Image()
    if (cors) img.crossOrigin = 'anonymous'
    img.onload = () => ok(img)
    img.onerror = () => gagal(new Error('Gambar tidak bisa dimuat: ' + src.slice(0, 80)))
    img.src = src
  })
}

/** Denah + ukuran pada resolusi asli (dibatasi 3600 px sisi terpanjang). */
export async function gambarDenah(lembar: LembarEkspor, marks: MarkEkspor[]) {
  const skala = Math.min(1, MAKS_PX / Math.max(lembar.width, lembar.height))
  const W = Math.round(lembar.width * skala)
  const H = Math.round(lembar.height * skala)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, W, H)
  const img = await muat(lembar.image_url)
  c.drawImage(img, 0, 0, W, H)
  // ukuran simbol & teks ≈ setara tampilan layar 1400 px
  const s = Math.min(1.2, 1400 / Math.max(lembar.width, lembar.height))
  const svg = renderToStaticMarkup(<LapisanEkspor lembar={lembar} marks={marks} s={s} />)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const lapis = await muat(url, false)
    c.drawImage(lapis, 0, 0, W, H)
  } finally {
    URL.revokeObjectURL(url)
  }
  return cv
}

/** Legenda + rekap volume di bawah gambar (JPG). */
function rekapBaris(marks: MarkEkspor[], ppm: number | null) {
  const out: { warna: string; label: string; isi: string }[] = []
  for (const m of marks) {
    const kon = kontribusiMark(m, ppm)
    const pr = m.preset ? PRESET_BY_KEY.get(m.preset) : undefined
    const isi = kon.map((k) => `${k.label} ${fmt(k.volume)} ${k.satuan}`).join(' · ')
    out.push({ warna: m.warna, label: `${out.length + 1}. ${m.label}${pr ? '' : ''}`, isi })
  }
  return out
}

function teksTerpotong(c: CanvasRenderingContext2D, t: string, maks: number) {
  if (c.measureText(t).width <= maks) return t
  let lo = 0
  let hi = t.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (c.measureText(t.slice(0, mid) + '…').width <= maks) lo = mid
    else hi = mid - 1
  }
  return t.slice(0, lo) + '…'
}

export async function eksporJpg(o: {
  lembar: LembarEkspor
  marks: MarkEkspor[]
  proyek: string
  perusahaan: Perusahaan
  mode: 'watermark' | 'kop'
}) {
  const denah = await gambarDenah(o.lembar, o.marks)
  const W = denah.width
  const u = W / 1600 // satuan ukuran relatif lebar
  const kopH = o.mode === 'kop' ? Math.round(150 * u) : 0
  const baris = rekapBaris(o.marks, o.lembar.px_per_m ? Number(o.lembar.px_per_m) : null)
  const kolom = W > 1400 ? 2 : 1
  const barisH = Math.round(30 * u)
  const rekapH = baris.length ? Math.round(70 * u) + Math.ceil(baris.length / kolom) * barisH + Math.round(24 * u) : Math.round(40 * u)

  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = kopH + denah.height + rekapH
  const c = cv.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, cv.width, cv.height)
  const logo = await muat('/brand/gostruc-logo-pdf.png', false).catch(() => null)

  if (o.mode === 'kop') {
    c.fillStyle = '#141412'
    c.fillRect(0, 0, W, 10 * u)
    c.fillStyle = '#fd6701'
    c.fillRect(0, 10 * u, W, 3 * u)
    if (logo) {
      const h = 64 * u
      c.drawImage(logo, 40 * u, 38 * u, (logo.width / logo.height) * h, h)
    }
    c.textAlign = 'right'
    c.fillStyle = '#141412'
    c.font = `700 ${30 * u}px Arial, sans-serif`
    c.fillText(o.perusahaan.nama, W - 40 * u, 62 * u)
    c.font = `400 ${19 * u}px Arial, sans-serif`
    c.fillStyle = '#6e6e68'
    const kontak = [o.perusahaan.alamat, [o.perusahaan.telepon && `Telp ${o.perusahaan.telepon}`, o.perusahaan.email].filter(Boolean).join(' · ')].filter(Boolean) as string[]
    kontak.forEach((t, i) => c.fillText(teksTerpotong(c, t, W * 0.55), W - 40 * u, (92 + i * 26) * u))
    c.strokeStyle = '#e2e0da'
    c.lineWidth = 2 * u
    c.beginPath()
    c.moveTo(40 * u, kopH - 6 * u)
    c.lineTo(W - 40 * u, kopH - 6 * u)
    c.stroke()
  }

  c.drawImage(denah, 0, kopH)

  if (o.mode === 'watermark' && logo) {
    // watermark diagonal berulang + logo kecil di pojok
    c.save()
    c.globalAlpha = 0.09
    c.translate(W / 2, kopH + denah.height / 2)
    c.rotate(-Math.PI / 7)
    const lw = W * 0.28
    const lh = (logo.height / logo.width) * lw
    for (let y = -denah.height; y < denah.height; y += lh * 3.2)
      for (let x = -W; x < W; x += lw * 1.6) c.drawImage(logo, x, y, lw, lh)
    c.restore()
    const kw = W * 0.12
    c.globalAlpha = 0.85
    c.drawImage(logo, W - kw - 24 * u, kopH + denah.height - (logo.height / logo.width) * kw - 20 * u, kw, (logo.height / logo.width) * kw)
    c.globalAlpha = 1
  }

  // judul + rekap
  let y = kopH + denah.height + 44 * u
  c.textAlign = 'left'
  c.fillStyle = '#141412'
  c.font = `700 ${24 * u}px Arial, sans-serif`
  c.fillText(`${o.proyek} — ${o.lembar.name}`, 40 * u, y)
  c.font = `400 ${17 * u}px Arial, sans-serif`
  c.fillStyle = '#6e6e68'
  c.textAlign = 'right'
  c.fillText(`Take-off GoStruc · ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })}`, W - 40 * u, y)
  c.textAlign = 'left'
  y += 18 * u
  const lebarKol = (W - 80 * u) / kolom
  baris.forEach((b, i) => {
    const kx = 40 * u + (i % kolom) * lebarKol
    const ky = y + Math.floor(i / kolom) * barisH + barisH / 2
    c.fillStyle = b.warna
    c.beginPath()
    c.arc(kx + 7 * u, ky, 6 * u, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#141412'
    c.font = `700 ${16 * u}px Arial, sans-serif`
    const lbl = teksTerpotong(c, b.label, lebarKol * 0.3)
    c.fillText(lbl, kx + 20 * u, ky + 6 * u)
    const lw = c.measureText(lbl).width
    c.font = `400 ${15 * u}px Arial, sans-serif`
    c.fillStyle = '#44443f'
    c.fillText(teksTerpotong(c, b.isi, lebarKol - lw - 40 * u), kx + 28 * u + lw, ky + 6 * u)
  })

  const blob: Blob = await new Promise((ok) => cv.toBlob((b) => ok(b!), 'image/jpeg', 0.9))
  unduh(blob, `Takeoff ${o.proyek} - ${o.lembar.name}.jpg`)
}

export async function eksporPdf(o: {
  lembar: LembarEkspor[]
  marks: MarkEkspor[]
  proyek: string
  perusahaan: Perusahaan
  snapshot3d?: string | null
  judul3d?: string
  ahspNama: (id: string | null) => string
  format: 'a4' | 'a3'
}) {
  const gambar: { judul?: string; data: string; keterangan?: string; halamanBaru?: boolean }[] = []
  for (const [i, l] of o.lembar.entries()) {
    const ms = o.marks.filter((m) => m.sheet_id === l.id)
    const cv = await gambarDenah(l, ms)
    gambar.push({
      judul: `${l.peran === 'atap' ? 'Atap' : l.peran === 'lain' ? 'Lembar' : `Lantai ${l.lantai}`} — ${l.name}`,
      data: cv.toDataURL('image/jpeg', 0.88),
      keterangan: l.px_per_m ? `Skala: ${fmt(Number(l.px_per_m))} piksel per meter · ${ms.length} ukuran` : 'Lembar belum dikalibrasi — volume belum dihitung.',
      halamanBaru: i > 0,
    })
  }
  if (o.snapshot3d) gambar.push({ judul: o.judul3d ?? 'Model 3D', data: o.snapshot3d, halamanBaru: true, keterangan: 'Model parametrik dari ukuran take-off — ilustrasi, bukan gambar kerja.' })

  const baris: (string[] | { grup: string })[] = []
  for (const l of o.lembar) {
    const ms = o.marks.filter((m) => m.sheet_id === l.id)
    if (!ms.length) continue
    baris.push({ grup: l.name })
    const ppm = l.px_per_m ? Number(l.px_per_m) : null
    ms.forEach((m, i) => {
      kontribusiMark(m, ppm).forEach((k, j) => baris.push([j === 0 ? `${i + 1}. ${m.label}` : '', k.label, fmt(k.volume), k.satuan, o.ahspNama(k.ahsp_item_id)]))
    })
  }

  await buatPdf({
    jenis: 'Take-off Volume',
    tanggal: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }),
    perusahaan: o.perusahaan,
    info: [
      ['Proyek', o.proyek],
      ['Lembar', o.lembar.map((l) => l.name).join(', ')],
    ],
    gambar,
    tabel: [
      {
        judul: 'Rekap volume per ukuran (nomor = lencana di gambar)',
        kolom: [{ judul: 'Ukuran', lebar: 42 }, { judul: 'Pekerjaan' }, { judul: 'Volume', kanan: true, lebar: 24 }, { judul: 'Sat', lebar: 14 }, { judul: 'Item AHSP' }],
        baris,
        kosong: 'Belum ada ukuran.',
      },
    ],
    format: o.format,
    landscape: true,
    namaFile: `Takeoff ${o.proyek}.pdf`,
  })
}

function unduh(blob: Blob, nama: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nama.replace(/[^\w.\- ]+/g, '_')
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
