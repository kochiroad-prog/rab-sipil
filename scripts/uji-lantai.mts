/** Take-off bertingkat. npx tsx scripts/uji-lantai.mts */
import { susunGedung, tebakLembar, TEBAL_PLAT } from '../src/lib/takeoff-lantai.ts'
let gagal = 0
const cek = (n: string, ok: boolean, i?: unknown) => { if (ok) console.log('  ✓', n); else { gagal++; console.log('  ✗', n, i ?? '') } }
const d = (a: number, b: number) => Math.abs(a - b) < 1e-9
const L = (id: string, lantai: number, peran: 'denah' | 'atap' | 'lain' = 'denah', elevasi: number | null = null) => ({ id, lantai, peran, elevasi, px_per_m: 50 })
const g = susunGedung(
  [L('d1', 1), L('el1', 1), L('d2', 2), L('atap', 1, 'atap'), L('tampak', 1, 'lain')],
  [
    { sheet_id: 'd1', tipe: 'dinding', tinggi: 3.5 },
    { sheet_id: 'd1', tipe: 'dinding', tinggi: 4 },
    { sheet_id: 'd2', tipe: 'dinding', tinggi: 3.2 },
    { sheet_id: 'd2', tipe: 'dinding', tinggi: 5, preset: 'keramik_dinding' },
  ],
)
cek('lantai 1 di elevasi 0, tinggi = dinding tertinggi (4 m)', d(g.get('d1')!.elevasi, 0) && d(g.get('d1')!.tinggiLantai, 4))
cek('lembar listrik lantai 1 tanpa dinding ikut tinggi lantai 1', d(g.get('el1')!.tinggiLantai, 4))
cek('lantai 2 = 4 + plat', d(g.get('d2')!.elevasi, 4 + TEBAL_PLAT))
cek('lapisan keramik dinding tidak menaikkan tinggi lantai', d(g.get('d2')!.tinggiLantai, 3.2))
cek('atap di puncak lantai 2', d(g.get('atap')!.elevasi, 4 + TEBAL_PLAT + 3.2))
cek('tampak/potongan tidak ikut 3D', g.get('tampak')!.ikut3d === false)
const m = susunGedung([L('a', 1), L('b', 2, 'denah', 4.5), L('c', 3)], [])
cek('elevasi manual menimpa, lantai di atasnya ikut', d(m.get('b')!.elevasi, 4.5) && d(m.get('c')!.elevasi, 4.5 + 3.5 + TEBAL_PLAT))
const b = susunGedung([L('bs', 0), L('l1', 1)], [{ sheet_id: 'bs', tipe: 'dinding', tinggi: 3 }])
cek('basemen di bawah lantai 1', d(b.get('bs')!.elevasi, -3 - TEBAL_PLAT))
cek('lantai 1 saja: atap di 3,5 m bawaan', d(susunGedung([L('x', 1), L('y', 1, 'atap')], []).get('y')!.elevasi, 3.5))
cek('tebak: "Denah Lt 2" → lantai 2', tebakLembar('Denah Lt 2.pdf').lantai === 2)
cek('tebak: "Lantai 3 - listrik" → lantai 3', tebakLembar('Lantai 3 - listrik').lantai === 3)
cek('tebak: rencana atap → atap', tebakLembar('Rencana Atap').peran === 'atap')
cek('tebak: tampak depan → lain', tebakLembar('Tampak Depan').peran === 'lain')
console.log(gagal ? `\n${gagal} GAGAL` : '\nSemua lolos'); process.exit(gagal ? 1 : 0)
