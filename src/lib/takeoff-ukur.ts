/**
 * Geometri Take-off Visual — murni. Koordinat titik dalam PIKSEL gambar asli;
 * skala `pxPerM` dari kalibrasi (dua titik + panjang nyata).
 *
 *   panjang : panjang polyline                         → m
 *   luas    : luas poligon − pengurang                 → m²
 *   jumlah  : banyaknya titik                          → bh
 *   dinding : panjang polyline × tinggi − pengurang    → m²   (bukaan pintu/jendela dikurangkan)
 *   plat    : luas poligon × tebal                     → m³
 */

export type Titik = { x: number; y: number }
export type TipeUkur = 'panjang' | 'luas' | 'jumlah' | 'dinding' | 'plat'

export type MarkUkur = {
  id: string
  tipe: TipeUkur
  points: Titik[]
  tinggi: number | null
  tebal: number | null
  pengurang: number
  ahsp_item_id: string | null
  label: string
}

export const TIPE_INFO: Record<TipeUkur, { label: string; satuan: string; poligon: boolean; minTitik: number; warna: string; bantuan: string }> = {
  panjang: { label: 'Panjang', satuan: 'm', poligon: false, minTitik: 2, warna: '#2563eb', bantuan: 'Klik titik demi titik, klik ganda / Enter untuk selesai' },
  luas: { label: 'Luas', satuan: 'm²', poligon: true, minTitik: 3, warna: '#16a34a', bantuan: 'Klik sudut-sudut bidang, klik ganda / Enter untuk menutup' },
  jumlah: { label: 'Jumlah', satuan: 'bh', poligon: false, minTitik: 1, warna: '#9333ea', bantuan: 'Klik tiap titik (kolom, titik lampu, pintu…), Enter untuk selesai' },
  dinding: { label: 'Dinding', satuan: 'm²', poligon: false, minTitik: 2, warna: '#fd6701', bantuan: 'Telusuri as dinding, tahan Shift untuk lurus. Tinggi diisi setelahnya' },
  plat: { label: 'Plat / lantai', satuan: 'm³', poligon: true, minTitik: 3, warna: '#0891b2', bantuan: 'Klik sudut plat/lantai, klik ganda untuk menutup. Tebal diisi setelahnya' },
}

export const jarak = (a: Titik, b: Titik) => Math.hypot(b.x - a.x, b.y - a.y)

export function panjangPx(pts: Titik[], tutup = false) {
  let s = 0
  for (let i = 1; i < pts.length; i++) s += jarak(pts[i - 1], pts[i])
  if (tutup && pts.length > 2) s += jarak(pts[pts.length - 1], pts[0])
  return s
}

/** Luas poligon (shoelace), selalu positif. */
export function luasPx(pts: Titik[]) {
  if (pts.length < 3) return 0
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}

export function pxPerMDariKalibrasi(a: Titik, b: Titik, panjangM: number) {
  if (!(panjangM > 0)) return null
  const d = jarak(a, b)
  return d > 0 ? d / panjangM : null
}

export type HasilUkur = { nilai: number; satuan: string; info: string }

export function ukur(m: Pick<MarkUkur, 'tipe' | 'points' | 'tinggi' | 'tebal' | 'pengurang'>, pxPerM: number | null): HasilUkur {
  const t = TIPE_INFO[m.tipe]
  if (m.tipe === 'jumlah') return { nilai: m.points.length, satuan: 'bh', info: `${m.points.length} titik` }
  if (!pxPerM || pxPerM <= 0) return { nilai: 0, satuan: t.satuan, info: 'belum dikalibrasi' }
  const p = panjangPx(m.points, t.poligon) / pxPerM
  const a = luasPx(m.points) / (pxPerM * pxPerM)
  const pengurang = Math.max(0, Number(m.pengurang) || 0)
  switch (m.tipe) {
    case 'panjang':
      return { nilai: p, satuan: 'm', info: `${fmt(p)} m` }
    case 'luas':
      return { nilai: Math.max(0, a - pengurang), satuan: 'm²', info: `${fmt(a)} m²${pengurang ? ` − ${fmt(pengurang)}` : ''} · keliling ${fmt(p)} m` }
    case 'dinding': {
      const h = Math.max(0, Number(m.tinggi) || 0)
      return { nilai: Math.max(0, p * h - pengurang), satuan: 'm²', info: `${fmt(p)} m × ${fmt(h)} m${pengurang ? ` − ${fmt(pengurang)} m² bukaan` : ''}` }
    }
    case 'plat': {
      const tb = Math.max(0, Number(m.tebal) || 0)
      return { nilai: a * tb, satuan: 'm³', info: `${fmt(a)} m² × ${fmt(tb)} m` }
    }
  }
}

/** Normalisasi satuan untuk mencocokkan satuan AHSP dengan satuan hasil ukur. */
export function satuanSetara(s: string) {
  const x = s.toLowerCase().replace(/\s|\.|'/g, '').replace('²', '2').replace('³', '3')
  if (['m', 'm1', 'ml', 'mlari', 'mpanjang', 'meter', 'lari'].includes(x)) return 'm'
  if (['m2', 'meter2', 'mpersegi'].includes(x)) return 'm2'
  if (['m3', 'meter3', 'mkubik'].includes(x)) return 'm3'
  if (['bh', 'buah', 'unit', 'titik', 'ttk', 'pcs', 'set', 'bah', 'btg', 'batang', 'lbr', 'lembar'].includes(x)) return 'bh'
  return x
}

export type RekapAhsp = { ahsp_item_id: string; volume: number; satuanUkur: string; jumlahMark: number }

/** Jumlahkan volume per item AHSP. Volume dibulatkan 3 desimal. */
export function rekapPerAhsp(marks: MarkUkur[], pxPerMPerMark: (m: MarkUkur) => number | null): RekapAhsp[] {
  const peta = new Map<string, RekapAhsp>()
  for (const m of marks) {
    if (!m.ahsp_item_id) continue
    const h = ukur(m, pxPerMPerMark(m))
    const r = peta.get(m.ahsp_item_id) ?? { ahsp_item_id: m.ahsp_item_id, volume: 0, satuanUkur: h.satuan, jumlahMark: 0 }
    r.volume += h.nilai
    r.jumlahMark += 1
    peta.set(m.ahsp_item_id, r)
  }
  return [...peta.values()].map((r) => ({ ...r, volume: Math.round(r.volume * 1000) / 1000 }))
}

/** Tahan Shift: kunci segmen ke horizontal/vertikal terhadap titik sebelumnya. */
export function lurusKan(prev: Titik | undefined, p: Titik): Titik {
  if (!prev) return p
  return Math.abs(p.x - prev.x) >= Math.abs(p.y - prev.y) ? { x: p.x, y: prev.y } : { x: prev.x, y: p.y }
}

/** Tempelkan ke titik yang sudah ada bila dalam radius (piksel gambar). */
export function tempel(p: Titik, semua: Titik[], radius: number): Titik {
  let terbaik: Titik | null = null
  let d = radius
  for (const q of semua) {
    const dd = jarak(p, q)
    if (dd <= d) {
      d = dd
      terbaik = q
    }
  }
  return terbaik ? { ...terbaik } : p
}

function fmt(n: number) {
  return n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
}
