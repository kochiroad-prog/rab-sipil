import { rincianMaterialProyek, koreksiPerBaris } from '../src/lib/rincian-material'
import { potretRks, bandingkanRks } from '../src/lib/rks'

let gagal = 0
const cek = (n: string, ok: boolean) => { console.log(ok ? '✓' : '✗', n); if (!ok) gagal++ }
const komp = new Map([['A', [{ component_type: 'material', coefficient: 0.2, unit_price: 50000, material_id: null, name: 'Thinner', unit: 'liter' }]]])
const harga = new Map([['A', 10000]])
const baris = [
  { id: 'r1', name: 'Cat 1', unit: 'm2', volume: 10, unit_price: 10000, ahsp_item_id: 'A', material_klien: false },
  { id: 'r2', name: 'Cat 2', unit: 'm2', volume: 30, unit_price: 10000, ahsp_item_id: 'A', material_klien: false },
]
const spek = [{ kunci: 'name:thinner:liter', harga: null, merk: null, spesifikasi: null, material_id: null, supplier_id: null, catatan: null, koreksi_qty: 2 }]
const tanpa = rincianMaterialProyek(baris, harga, komp as never, [])
const dengan = rincianMaterialProyek(baris, harga, komp as never, spek)
cek('kebutuhan AHSP 8 liter', Math.abs(tanpa[0].qty - 8) < 1e-9)
cek('koreksi +2 → 10 liter', Math.abs(dengan[0].qty - 10) < 1e-9 && dengan[0].qty_ahsp === 8)
cek('biaya naik 2 × harga efektif', Math.abs(dengan[0].biaya_pakai - tanpa[0].biaya_pakai * 10 / 8) < 1e-6)
const per = koreksiPerBaris(dengan)
const tambah = dengan[0].biaya_pakai - tanpa[0].biaya_pakai
cek('dibagi 1:3 ke baris RAB', Math.abs(per.get('r1')! - tambah / 4) < 1e-6 && Math.abs(per.get('r2')! - (tambah * 3) / 4) < 1e-6)
const a = potretRks(1000000, 2, tanpa)
const b = potretRks(1100000, 2, dengan)
const beda = bandingkanRks(a, b)
cek('RKS mendeteksi HPP & qty berubah', beda.some((p) => p.jenis === 'hpp') && beda.some((p) => p.jenis === 'qty'))
cek('RKS sama → tidak ada perubahan', bandingkanRks(a, potretRks(1000000, 2, tanpa)).length === 0)
console.log(gagal ? `${gagal} GAGAL` : 'Semua uji koreksi & RKS lolos.')
if (gagal) process.exit(1)
