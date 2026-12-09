/** Rincian material & spesifikasi proyek. npx tsx scripts/uji-rincian-material.mts */
import { rincianDariAhsp } from '../src/lib/mesin-harga.ts'
import { kunciKomponen, rincianMaterialProyek, selisihSpekPerSatuan, terapkanSpekKeBelanja } from '../src/lib/rincian-material.ts'
let gagal = 0
const cek = (n: string, ok: boolean, i?: unknown) => { if (ok) console.log('  ✓', n); else { gagal++; console.log('  ✗', n, i ?? '') } }
const dekat = (a: number, b: number) => Math.abs(a - b) < 0.01

// AHSP plesteran 1 m²: semen 6,24 kg @1.500, pasir 0,024 m³ @250.000, upah 30.000
const komp = [
  { component_type: 'material', coefficient: 6.24, unit_price: 1500, material_id: 'SEMEN', name: 'Semen PC', unit: 'kg' },
  { component_type: 'material', coefficient: 0.024, unit_price: 250000, material_id: null, name: 'Pasir  Pasang', unit: 'm3' },
  { component_type: 'labor', coefficient: 1, unit_price: 30000, material_id: null, name: 'Tukang', unit: 'OH' },
]
const hargaAhsp = 9360 + 6000 + 30000
cek('kunci material_id dipakai apa adanya', kunciKomponen(komp[0]) === 'SEMEN')
cek('kunci nama dinormalkan seperti Purchasing', kunciKomponen(komp[1]) === 'name:pasir pasang:m3')

const spek = [{ kunci: 'SEMEN', harga: 1800, merk: 'Tiga Roda', spesifikasi: 'PCC 50 kg', material_id: 'SEMEN', supplier_id: null, catatan: null }]
const hs = new Map([['SEMEN', 1800]])
cek('selisih spesifikasi per m² = 6,24 × 300', dekat(selisihSpekPerSatuan(hargaAhsp, hargaAhsp, komp, hs), 1872))
cek('baris RAB disunting 2× → selisih ikut diskalakan', dekat(selisihSpekPerSatuan(hargaAhsp * 2, hargaAhsp, komp, hs), 3744))
cek('tanpa spesifikasi → nol', selisihSpekPerSatuan(hargaAhsp, hargaAhsp, komp, new Map()) === 0)

const r0 = rincianDariAhsp(hargaAhsp, hargaAhsp, komp)!
cek('rincian AHSP material = 15.360', dekat(r0.material, 15360))

const baris = [
  { id: 'a', name: 'Plester dinding', unit: 'm2', volume: 100, unit_price: hargaAhsp, ahsp_item_id: 'P', material_klien: false },
  { id: 'b', name: 'Plester kamar mandi', unit: 'm2', volume: 20, unit_price: hargaAhsp, ahsp_item_id: 'P', material_klien: true },
  { id: 'c', name: 'Item tanpa AHSP', unit: 'ls', volume: 1, unit_price: 500000, ahsp_item_id: null, material_klien: false },
]
const rm = rincianMaterialProyek(baris, new Map([['P', hargaAhsp]]), new Map([['P', komp]]), spek)
const semen = rm.find((r) => r.kunci === 'SEMEN')!
cek('dua material (upah & item tanpa AHSP tidak ikut)', rm.length === 2, rm.map((r) => r.kunci))
cek('kebutuhan semen = 6,24 × 120', dekat(semen.qty, 748.8))
cek('sumber semen = 2 baris RAB', semen.sumber.length === 2)
cek('harga dipakai = harga spesifikasi', semen.harga_pakai === 1800 && dekat(semen.harga_ahsp, 1500))
cek('biaya dipakai = 748,8 × 1800', dekat(semen.biaya_pakai, 1347840))
cek('bagian dibeli klien = 20 m²', dekat(semen.biaya_klien, 6.24 * 20 * 1800))
cek('urut biaya terbesar dulu', rm[0].biaya_pakai >= rm[1].biaya_pakai)

const belanja = terapkanSpekKeBelanja(
  [
    { kunciSpek: 'SEMEN', costUnit: 'kg', purchaseUnit: 'kg', purchaseQty: 750, unitPrice: 1500, subtotal: 1125000 },
    { kunciSpek: 'SEMEN', costUnit: 'kg', purchaseUnit: 'sak', purchaseQty: 15, unitPrice: 75000, subtotal: 1125000 },
  ],
  spek,
)
cek('purchasing: satuan sama → harga spesifikasi', belanja[0].unitPrice === 1800 && belanja[0].subtotal === 1350000)
cek('purchasing: satuan beda → harga tidak ditebak, merk tetap tampil', belanja[1].unitPrice === 75000 && belanja[1].merk === 'Tiga Roda')

console.log(gagal ? `\n${gagal} GAGAL` : '\nSemua lolos')
process.exit(gagal ? 1 : 0)
