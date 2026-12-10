/** Uji borongan tukang memakai data kertas nyata (5 foto). npx tsx scripts/uji-borongan.mts */
import fs from 'node:fs'
import { cekBaris, presetUntuk, ringkasZona } from '../src/lib/borongan.ts'
let gagal = 0
const cek = (n: string, ok: boolean, i?: unknown) => { if (ok) console.log('  ✓', n); else { gagal++; console.log('  ✗', n, i ?? '') } }
const p = process.argv[2] ?? new URL('./fixtures/borongan-contoh.json', import.meta.url).pathname
if (!fs.existsSync(p)) { console.log('data contoh tidak ada — lewati'); process.exit(0) }
const { Z, SUB } = JSON.parse(fs.readFileSync(p, 'utf8'))
let total = 0, jumZona = 0
const selisih: string[] = [], tanpa: string[] = [], tidakKenal: string[] = []
for (const [kode, , tot, rows] of Z) {
  const baris = rows.map((r: any[], i: number) => ({ id: `${kode}${i}`, zona_id: kode, uraian: r[0], harga_upah: r[1], satuan: r[2], volume: r[3], total_tulisan: r[4], dicoret: r[6] }))
  const rz = ringkasZona(baris, tot)
  if (rz.selisihJumlah) selisih.push(`${kode}: jumlah kolom ${rz.selisihJumlah}`)
  for (const b of baris) {
    const c = cekBaris(b)
    if (c.status === 'selisih') selisih.push(`${kode} ${b.uraian}: ${c.selisih}`)
    if (c.status === 'tanpa_harga') tanpa.push(`${kode} ${b.uraian}`)
    if (!presetUntuk(b.uraian, b.satuan)) tidakKenal.push(`${kode} ${b.uraian} [${b.satuan}]`)
    total += c.hitung ?? 0
  }
  jumZona += tot ?? 0
}
console.log('Total dihitung app:', total, '| subtotal kertas:', SUB, '| jumlah total zona kertas:', jumZona)
console.log('Selisih:', selisih)
console.log('Tanpa harga:', tanpa)
console.log('Tidak dikenali preset:', tidakKenal)
cek('jumlah total zona ≠ subtotal tertulis terdeteksi (52.736.000 vs 52.701.000)', jumZona - SUB === 35000)
cek('selisih zona C (1.000 pembulatan tidak dianggap masalah per baris)', !selisih.some((s) => s.startsWith('C Pembersihan')))
cek('zona F: jumlah kolom selisih -25.000', selisih.includes('F: jumlah kolom -25000'))
cek('H lampu 1 titik ditulis 120.000 terdeteksi', selisih.some((s) => s.startsWith('H Lampu')))
cek('N pembersihan 288.000 vs 240.000 terdeteksi', selisih.some((s) => s.startsWith('N Pembersihan')))
cek('3 baris tanpa harga (R paralon, S scaffolding, T mobilisasi)', tanpa.length === 3)
cek('semua baris dikenali pola material', tidakKenal.length === 0, tidakKenal)

// ---- material per zona ----
{
  const { materialPerZona } = await import('../src/lib/borongan.ts')
  const mz = materialPerZona(
    [
      { id: 'a', zona_id: 'A', volume: 10 },
      { id: 'b', zona_id: 'B', volume: 4 },
      { id: 'c', zona_id: 'A', volume: 99, dicoret: true },
    ],
    [
      { item_id: 'a', material_id: 'CAT', nama: 'Cat', satuan: 'kg', koef: 0.3, harga: 30000 },
      { item_id: 'b', material_id: 'CAT', nama: 'Cat', satuan: 'kg', koef: 0.3, harga: 30000 },
      { item_id: 'b', material_id: null, nama: 'Kuas ', satuan: 'bh', koef: 0.25, harga: 15000 },
      { item_id: 'c', material_id: 'CAT', nama: 'Cat', satuan: 'kg', koef: 1, harga: 30000 },
    ],
  )
  const cat = mz.find((x) => x.kunci === 'CAT')!
  cek('cat zona A = 10 × 0,3', Math.abs(cat.perZona.A - 3) < 1e-9)
  cek('cat zona B = 4 × 0,3', Math.abs(cat.perZona.B - 1.2) < 1e-9)
  cek('baris dicoret tidak menambah material', Math.abs(cat.total - 4.2) < 1e-9)
  cek('material ketikan dikunci nama+satuan', mz.some((x) => x.kunci === 'kuas|bh' && x.perZona.B === 1))
}
console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSemua uji borongan lolos.')
process.exit(gagal ? 1 : 0)
