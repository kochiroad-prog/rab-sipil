/** Uji geometri take-off. Jalankan: node --experimental-strip-types scripts/uji-takeoff.mts */
import { ukur, luasPx, panjangPx, pxPerMDariKalibrasi, rekapPerAhsp, satuanSetara, lurusKan, tempel, type MarkUkur } from '../src/lib/takeoff-ukur.ts'
let gagal = 0
const cek = (n: string, ok: boolean, i?: unknown) => { if (ok) console.log('  ✓', n); else { gagal++; console.log('  ✗', n, i ?? '') } }
const dekat = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t
// Skala: garis 1000 px = 10 m → 100 px/m
const s = pxPerMDariKalibrasi({ x: 0, y: 0 }, { x: 1000, y: 0 }, 10)!
cek('kalibrasi 1000px = 10m → 100 px/m', s === 100)
cek('kalibrasi panjang 0 ditolak', pxPerMDariKalibrasi({ x: 0, y: 0 }, { x: 1, y: 0 }, 0) === null)
const kotak = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }]
cek('luas px kotak', luasPx(kotak) === 120000)
cek('arah titik tidak mempengaruhi luas', luasPx([...kotak].reverse()) === 120000)
cek('keliling tertutup', panjangPx(kotak, true) === 1400)
const m = (o: Partial<MarkUkur>): MarkUkur => ({ id: 'x', tipe: 'luas', points: kotak, tinggi: null, tebal: null, pengurang: 0, ahsp_item_id: null, label: '', ...o })
cek('luas ruang 4×3 = 12 m²', dekat(ukur(m({}), s).nilai, 12))
cek('luas − pengurang 2 m² = 10 m²', dekat(ukur(m({ pengurang: 2 }), s).nilai, 10))
cek('dinding keliling terbuka 4+3+4 = 11 m × 3 m = 33 m²', dekat(ukur(m({ tipe: 'dinding', tinggi: 3 }), s).nilai, 33))
cek('dinding − bukaan pintu 1,6 m² ', dekat(ukur(m({ tipe: 'dinding', tinggi: 3, pengurang: 1.6 }), s).nilai, 31.4))
cek('plat 12 m² × 0,12 = 1,44 m³', dekat(ukur(m({ tipe: 'plat', tebal: 0.12 }), s).nilai, 1.44))
cek('panjang polyline 11 m', dekat(ukur(m({ tipe: 'panjang' }), s).nilai, 11))
cek('jumlah = banyak titik, tanpa kalibrasi pun', ukur(m({ tipe: 'jumlah' }), null).nilai === 4)
cek('tanpa kalibrasi → 0 (bukan angka karangan)', ukur(m({}), null).nilai === 0)
const r = rekapPerAhsp([m({ id: 'a', ahsp_item_id: 'A' }), m({ id: 'b', ahsp_item_id: 'A', pengurang: 2 }), m({ id: 'c' })], () => s)
cek('rekap: 2 bidang item yang sama dijumlah = 22 m², tanpa AHSP diabaikan', r.length === 1 && dekat(r[0].volume, 22) && r[0].jumlahMark === 2, r)
cek("satuan m' = m1 = m", satuanSetara("m'") === 'm' && satuanSetara('M1') === 'm')
cek('satuan m² = m2', satuanSetara('m²') === 'm2' && satuanSetara('m3') === 'm3')
cek('shift → lurus horizontal', lurusKan({ x: 0, y: 0 }, { x: 100, y: 7 }).y === 0)
cek('tempel ke titik terdekat', tempel({ x: 102, y: 1 }, [{ x: 100, y: 0 }], 5).x === 100)
console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSemua uji take-off lolos.')
process.exit(gagal ? 1 : 0)
