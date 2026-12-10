/**
 * Bukaan (pintu, jendela, bouvenlight) & titik yang menempel di dinding.
 *
 * Titik "Jumlah" hanya punya posisi. Arahnya diambil dari dinding terdekat:
 * pintu yang diklik di dekat as dinding ikut berputar searah dinding itu, dan
 * dindingnya dilubangi di 3D. Murni (tanpa three.js) supaya dipakai 2D & 3D.
 */

import { dasarPreset } from './takeoff-pustaka'

export type Titik = { x: number; y: number }
export type GarisDinding = { id: string; points: Titik[]; tinggi: number }

export type TempelDinding = {
  dindingId: string
  segmen: number
  /** posisi sepanjang segmen, 0..1 */
  t: number
  /** sudut segmen (radian, sistem koordinat gambar) */
  sudut: number
  /** jarak titik ke as dinding (px) */
  jarak: number
  /** titik proyeksi di as dinding */
  proyeksi: Titik
}

export function tempelKeDinding(p: Titik, dinding: GarisDinding[], batasPx: number): TempelDinding | null {
  let best: TempelDinding | null = null
  for (const d of dinding) {
    for (let i = 1; i < d.points.length; i++) {
      const a = d.points[i - 1]
      const b = d.points[i]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const L2 = dx * dx + dy * dy
      if (L2 < 1e-6) continue
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2))
      const q = { x: a.x + dx * t, y: a.y + dy * t }
      const jarak = Math.hypot(p.x - q.x, p.y - q.y)
      if (jarak <= batasPx && (!best || jarak < best.jarak)) best = { dindingId: d.id, segmen: i, t, sudut: Math.atan2(dy, dx), jarak, proyeksi: q }
    }
  }
  return best
}

export type JenisBukaan = 'pintu' | 'jendela' | 'boven'

export type Bukaan = {
  jenis: JenisBukaan
  /** jarak pusat bukaan dari titik awal segmen (m) */
  pusat: number
  lebar: number
  /** ketinggian ambang bawah (m) */
  bawah: number
  /** ketinggian ambang atas (m) */
  atas: number
}

/** Ukuran & ketinggian bukaan dari preset + parameter (meter). */
export function ukuranBukaan(presetAsli: string, p: Record<string, number>): Omit<Bukaan, 'pusat'> | null {
  const preset = dasarPreset(presetAsli)
  if (preset === 'pintu') {
    const lebar = p.lebar_pintu || 0.9
    const tinggi = p.tinggi_pintu || 2.1
    return { jenis: 'pintu', lebar, bawah: 0, atas: tinggi }
  }
  if (preset === 'jendela') {
    const tinggi = p.tinggi_jendela || 1.2
    const atas = 2.1
    return { jenis: 'jendela', lebar: p.lebar_jendela || 1.2, bawah: Math.max(0.3, atas - tinggi), atas }
  }
  if (preset === 'boven') {
    const tinggi = p.tinggi_bv || 0.4
    return { jenis: 'boven', lebar: p.lebar_bv || 0.9, bawah: 2.15, atas: 2.15 + tinggi }
  }
  return null
}

/**
 * Pecah satu segmen dinding (panjang L, tinggi H) menjadi potongan masif
 * di sekitar bukaan: kiri-kanan penuh, di atas bukaan (ambang/lintel) dan
 * di bawahnya (dinding bawah jendela). Bukaan yang bertumpuk digabung.
 * Hasil: daftar kotak {mulai, akhir, bawah, atas} dalam meter.
 */
export function potongDinding(L: number, H: number, bukaan: Bukaan[]) {
  const kotak: { mulai: number; akhir: number; bawah: number; atas: number }[] = []
  const urut = bukaan
    .map((b) => ({ ...b, a: Math.max(0, b.pusat - b.lebar / 2), z: Math.min(L, b.pusat + b.lebar / 2), atas: Math.min(H, b.atas) }))
    .filter((b) => b.z - b.a > 0.05 && b.atas > b.bawah)
    .sort((x, y) => x.a - y.a)
  let x = 0
  for (const b of urut) {
    if (b.a > x) kotak.push({ mulai: x, akhir: b.a, bawah: 0, atas: H })
    const a = Math.max(b.a, x)
    if (b.z > a) {
      if (b.bawah > 0) kotak.push({ mulai: a, akhir: b.z, bawah: 0, atas: b.bawah })
      if (b.atas < H) kotak.push({ mulai: a, akhir: b.z, bawah: b.atas, atas: H })
    }
    x = Math.max(x, b.z)
  }
  if (x < L) kotak.push({ mulai: x, akhir: L, bawah: 0, atas: H })
  return kotak
}

/**
 * Persegi panjang berorientasi yang membungkus poligon, sejajar sisi terpanjangnya.
 * Dipakai untuk menurunkan bentuk atap pelana dari bidang atap yang diukur di denah.
 */
export function kotakSejajar(pts: Titik[]) {
  let sudut = 0
  let maks = -1
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l > maks) {
      maks = l
      sudut = Math.atan2(b.y - a.y, b.x - a.x)
    }
  }
  const c = Math.cos(-sudut)
  const s = Math.sin(-sudut)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of pts) {
    const u = p.x * c - p.y * s
    const v = p.x * s + p.y * c
    x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v)
  }
  const uc = (x0 + x1) / 2
  const vc = (y0 + y1) / 2
  const ci = Math.cos(sudut)
  const si = Math.sin(sudut)
  return { pusat: { x: uc * ci - vc * si, y: uc * si + vc * ci }, panjang: x1 - x0, lebar: y1 - y0, sudut }
}

/**
 * Posisi & arah simbol pintu/jendela di denah 2D: menempel ke as dinding terdekat
 * (≤ 60 cm), berputar searah dinding, selebar ukuran nyatanya. Dipakai layar & ekspor.
 */
export function posisiBukaan2d(
  marks: { id: string; tipe: string; preset?: string | null; points: Titik[]; tinggi: number | null }[],
  pxPerM: number | null,
  lebarDari: (m: (typeof marks)[number]) => number | null,
) {
  const out = new Map<string, { x: number; y: number; sudut: number; lebarPx: number }>()
  if (!pxPerM) return out
  const garis = marks.filter((m) => m.tipe === 'dinding').map((m) => ({ id: m.id, points: m.points, tinggi: Number(m.tinggi) || 3 }))
  for (const m of marks) {
    if (m.tipe !== 'jumlah' || !m.preset || !['pintu', 'jendela', 'boven'].includes(dasarPreset(m.preset))) continue
    const lebar = lebarDari(m)
    if (!lebar) continue
    m.points.forEach((p, i) => {
      const t = tempelKeDinding(p, garis, 0.6 * pxPerM)
      out.set(`${m.id}:${i}`, { x: t?.proyeksi.x ?? p.x, y: t?.proyeksi.y ?? p.y, sudut: t?.sudut ?? 0, lebarPx: lebar * pxPerM })
    })
  }
  return out
}

/** Ukuran atap pelana (meter) — satu rumus untuk model atap DAN talang yang menempel padanya. */
export function ukuranAtap(titikM: Titik[], y0: number, kemiringan: number, overstek: number) {
  const k = kotakSejajar(titikM)
  const deg = Math.min(Math.max(kemiringan || 30, 5), 60)
  const tan = Math.tan((deg * Math.PI) / 180)
  const P = k.panjang + overstek * 2
  const Lb = k.lebar + overstek * 2
  return { k, deg, tan, P, Lb, tinggi: (Lb / 2) * tan, yb: y0 - overstek * tan }
}

/**
 * Talang menggantung di tepi bawah (cucuran) atap pelana. Garis talang yang
 * ditelusuri di denah biasanya mengikuti garis dinding/tepi bidang atap, bukan
 * ujung overstek — jadi tiap titiknya dipindah ke garis cucuran sisi panjang
 * terdekat, setinggi cucuran. Titik yang jauh dari atap mana pun (> 1,5 m)
 * dibiarkan, dan pemanggil memakai tinggi bawaannya.
 */
export function tempelTalang(p: Titik, atap: ReturnType<typeof ukuranAtap>[]): { x: number; y: number; tinggi: number } | null {
  let best: { x: number; y: number; tinggi: number; d: number } | null = null
  for (const a of atap) {
    const c = Math.cos(a.k.sudut)
    const s = Math.sin(a.k.sudut)
    const dx = p.x - a.k.pusat.x
    const dy = p.y - a.k.pusat.y
    const lx = dx * c + dy * s
    const lz = -dx * s + dy * c
    const tepiZ = a.Lb / 2
    const d = Math.abs(Math.abs(lz) - tepiZ)
    if (Math.abs(lx) > a.P / 2 + 1.5 || d > 1.5 + (a.Lb / 2 - a.k.lebar / 2)) continue
    const z = Math.sign(lz || 1) * (tepiZ + 0.08)
    const x = Math.max(-a.P / 2, Math.min(a.P / 2, lx))
    const w = { x: a.k.pusat.x + x * c - z * s, y: a.k.pusat.y + x * s + z * c, tinggi: a.yb - 0.1, d }
    if (!best || d < best.d) best = w
  }
  return best ? { x: best.x, y: best.y, tinggi: best.tinggi } : null
}
