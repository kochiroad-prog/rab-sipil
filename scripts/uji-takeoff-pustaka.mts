/** Uji pustaka pekerjaan take-off. Jalankan: npx tsx scripts/uji-takeoff-pustaka.mts */
import { PRESET, PRESET_BY_KEY, KATEGORI, kontribusiMark, rekapTakeoff, cocokkanAhsp, tautanOtomatis, type MarkPustaka } from '../src/lib/takeoff-pustaka.ts'
let gagal = 0
const cek = (n: string, ok: boolean, i?: unknown) => { if (ok) console.log('  ✓', n); else { gagal++; console.log('  ✗', n, i ?? '') } }
const dekat = (a: number, b: number, t = 1e-3) => Math.abs(a - b) <= t
const s = 100 // 100 px = 1 m
const garis10 = [{ x: 0, y: 0 }, { x: 1000, y: 0 }]
const kotak = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }] // 10×10
const mk = (o: Partial<MarkPustaka>): MarkPustaka => ({ id: 'x', tipe: 'dinding', points: garis10, tinggi: null, tebal: null, pengurang: 0, ahsp_item_id: null, label: 'L', params: {}, tautan: {}, ...o })
const v = (m: MarkPustaka, k: string) => kontribusiMark(m, s).find((x) => x.kunci === k)!.volume

cek('semua preset punya kategori yang dikenal', PRESET.every((p) => KATEGORI.some((k) => k.key === p.kategori)))
cek('kunci preset unik', new Set(PRESET.map((p) => p.key)).size === PRESET.length)
cek('kunci turunan unik per preset', PRESET.every((p) => new Set(p.turunan.map((t) => t.kunci)).size === p.turunan.length))
cek('15 kategori (termasuk pagar, taman, tangga) semuanya terisi preset', KATEGORI.length === 15 && KATEGORI.every((k) => PRESET.some((p) => p.kategori === k.key)))
cek('12 kategori semuanya terisi preset', KATEGORI.every((k) => PRESET.some((p) => p.kategori === k.key)))

const dd = mk({ preset: 'dinding_bata', tinggi: 3, pengurang: 2 })
cek('dinding bata 10 m × 3 − 2 = 28 m²', dekat(v(dd, 'bata'), 28))
cek('plester 2 sisi = 56 m²', dekat(v(dd, 'plester'), 56))
cek('kolom tinggi mengalahkan bawaan', dekat(v(mk({ preset: 'dinding_bata', tinggi: 4 }), 'bata'), 40))
cek('tinggi kosong → bawaan preset 3 m', dekat(v(mk({ preset: 'dinding_bata' }), 'bata'), 30))
cek('sisi dari params = 1', dekat(v(mk({ preset: 'dinding_bata', tinggi: 3, params: { sisi: 1 } }), 'plester'), 30))

const at = mk({ preset: 'atap_genteng', tipe: 'luas', points: kotak, params: { kemiringan: 30, overstek: 0.5 } })
cek('atap: (100 + 40×0,5)/cos30 = 138,564', dekat(v(at, 'rangka'), 120 / Math.cos(Math.PI / 6)))
cek('lisplang = keliling + 8×overstek = 44', dekat(v(at, 'lisplang'), 44))

const pd = mk({ preset: 'pondasi_batu_kali', tipe: 'panjang' })
cek('pondasi batu kali 10 × 0,45 × 0,7 = 3,15 m³', dekat(v(pd, 'batu_kali'), 3.15))
cek('galian 10 × 0,8 × 0,85 = 6,8 m³', dekat(v(pd, 'galian'), 6.8))

const kol = mk({ preset: 'kolom', tipe: 'jumlah', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }] })
cek('3 kolom 15×15 × 3,5 m = 0,23625 m³', dekat(v(kol, 'beton'), 0.23625))
cek('kolom tanpa kalibrasi tetap terhitung (jumlah)', dekat(kontribusiMark(kol, null).find((x) => x.kunci === 'beton')!.volume, 0.23625))
cek('dinding tanpa kalibrasi = 0, bukan angka karangan', kontribusiMark(dd, null).every((k) => k.volume === 0))

const lk = mk({ preset: 'lantai_keramik', tipe: 'luas', points: kotak })
cek('plint = keliling 40 − pintu 0,9 = 39,1', dekat(v(lk, 'plint'), 39.1))

const polos = mk({ ahsp_item_id: 'A', tinggi: 3 })
cek('mark tanpa preset tetap satu kontribusi', kontribusiMark(polos, s).length === 1 && dekat(kontribusiMark(polos, s)[0].volume, 30))

const ahsp = [
  { id: '1', name: 'Pemasangan 1 m2 dinding bata merah 1/2 batu', unit: 'm2' },
  { id: '2', name: 'Pemasangan 1 m2 plesteran 1:4 tebal 15 mm', unit: 'm2' },
  { id: '3', name: 'Pemasangan 1 m2 acian', unit: 'm2' },
  { id: '4', name: 'Pengecatan dinding baru 1 lapis plamir', unit: 'm2' },
  { id: '5', name: 'Pasangan bata merah (per m3)', unit: 'm3' },
  { id: '6', name: 'Pemasangan 1 m kusen pintu kayu', unit: "m'" },
]
cek('cocok: bata → item m², bukan m³', cocokkanAhsp(PRESET_BY_KEY.get('dinding_bata')!.turunan[0], ahsp)?.id === '1')
cek("cocok: kusen m' setara m", cocokkanAhsp(PRESET_BY_KEY.get('pintu')!.turunan[0], ahsp)?.id === '6')
const t = tautanOtomatis(PRESET_BY_KEY.get('dinding_bata')!, ahsp)
cek('tautan otomatis dinding → 4 turunan', Object.keys(t).length === 4, t)

const r = rekapTakeoff([mk({ id: 'a', preset: 'dinding_bata', tinggi: 3, tautan: t }), mk({ id: 'b', preset: 'dinding_hebel', tinggi: 3, tautan: { acian: '3' } })], () => s)
const acian = r.find((x) => x.ahsp_item_id === '3')!
cek('rekap: acian bata (60) + acian hebel (60) = 120 m² dari 2 preset berbeda', dekat(acian.volume, 120) && acian.jumlahMark === 2, acian)

// ---- Pagar & taman ----
const pt = mk({ preset: 'pagar_tembok', tipe: 'panjang', tinggi: 2 })
cek('pagar tembok 10 m × 2 = 20 m² bata', dekat(v(pt, 'bata'), 20))
cek('plester pagar 2 sisi = 40 m²', dekat(v(pt, 'plester'), 40))
cek('kolom praktis tiap 3 m: 5 bh × 0,15² × 2', dekat(v(pt, 'kolom'), 5 * 0.0225 * 2))
const pv = mk({ preset: 'paving', tipe: 'luas', points: kotak, params: { kanstin: 1 } })
cek('paving 100 m², kanstin keliling 40 m', dekat(v(pv, 'paving'), 100) && dekat(v(pv, 'kanstin'), 40))
cek('paving tanpa kanstin → 0', dekat(v(mk({ preset: 'paving', tipe: 'luas', points: kotak }), 'kanstin'), 0))
const kl = mk({ preset: 'kolam', tipe: 'luas', points: kotak, params: { dalam: 1 } })
cek('kolam: waterproofing = 100 + 40 × 1', dekat(v(kl, 'wp'), 140))
const ahspPagar = [
  { id: 'brc', name: 'Pembuatan 1 m2 pagar BRC Galvanis', unit: 'm2' },
  { id: 'rpt', name: 'Penanaman 1 m2 rumput', unit: 'm2' },
  { id: 'pv', name: "Pemasangan 1 m2 Paving Block (Blok Beton) Natural Tebal 6 cm fc'20 Mpa dan Pengunci Uskup untuk Jalan Lingkungan (Jalan Lokal) Secara Manual", unit: 'm2' },
  { id: 'lt', name: 'Pemasangan 1 Unit Lampu Taman 25 Watt + Tiang 1 M', unit: 'unit' },
  { id: 'ud', name: "1 m' Saluran U-Ditch 30x30x120 cm dengan lantai kerja fc 10 Mpa", unit: "m'" },
]
const tBrc = tautanOtomatis(PRESET_BY_KEY.get('pagar_brc')!, ahspPagar)
cek('pagar BRC tertaut AHSP BRC', tBrc.brc === 'brc')
cek('rumput tertaut', tautanOtomatis(PRESET_BY_KEY.get('rumput')!, ahspPagar).rumput === 'rpt')
cek('paving tertaut', tautanOtomatis(PRESET_BY_KEY.get('paving')!, ahspPagar).paving === 'pv')
cek('lampu taman (satuan unit) tertaut', tautanOtomatis(PRESET_BY_KEY.get('lampu_taman')!, ahspPagar).unit === 'lt')
cek("U-ditch (satuan m') tertaut", tautanOtomatis(PRESET_BY_KEY.get('saluran')!, ahspPagar).saluran === 'ud')

// ---- Tangga ----
// panjang datar 10 m (mk bawaan), naik 3,4 m, lebar 1, optrede 0,17 → 20 anak tangga
const tb = mk({ preset: 'tangga_beton', tipe: 'panjang', params: { tinggi_naik: 3.4, lebar: 1, optrede: 0.17, tebal_pelat: 0.12, sisi_railing: 2 } })
const S = Math.hypot(10, 3.4)
cek('beton tangga = 1 × (0,12 × S + 10 × 0,17 ÷ 2)', dekat(v(tb, 'beton'), 0.12 * S + 0.85))
cek('besi tangga = beton × 150', dekat(v(tb, 'besi'), 150 * (0.12 * S + 0.85)))
cek('step nosing = 20 anak × 1 m', dekat(v(tb, 'nosing'), 20))
cek('railing 2 sisi = 2 × S', dekat(v(tb, 'railing'), 2 * S))
const tp = mk({ preset: 'tangga_putar', tipe: 'jumlah', points: [{ x: 0, y: 0 }], params: { diameter: 1.6, tinggi_naik: 3.6, optrede: 0.2, putaran: 360 } })
cek('tangga putar: 18 anak tangga', dekat(v(tp, 'anak'), 18))
cek('railing spiral = √((π·1,6)² + 3,6²)', dekat(v(tp, 'railing'), Math.hypot(Math.PI * 1.6, 3.6)))
console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSemua uji pustaka take-off lolos.')
process.exit(gagal ? 1 : 0)
