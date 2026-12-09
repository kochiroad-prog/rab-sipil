/**
 * Uji mesin harga GoStruc. Jalankan:  node --experimental-strip-types scripts/uji-mesin-harga.mts
 * Contoh-contoh di sini adalah ATURAN — kalau ada yang gagal, rumusnya yang salah, bukan ujinya.
 */
import {
  hitungHarga,
  markupUntukTarget,
  diskonMaksimum,
  rincianDariAhsp,
  nilaiRisiko,
  PENGATURAN_BAWAAN,
  type BarisRabInput,
  type ExtraInput,
} from '../src/lib/mesin-harga.ts'

let gagal = 0
function cek(nama: string, kondisi: boolean, info?: unknown) {
  if (kondisi) console.log('  ✓', nama)
  else {
    gagal++
    console.log('  ✗', nama, info ?? '')
  }
}
const dekat = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol

const set = { ...PENGATURAN_BAWAAN }

// Pasang bata 50 m²: material 100rb, upah 50rb, alat 10rb per m² (tanpa OH AHSP)
const bata: BarisRabInput = {
  id: 'b1', section: 'Pasangan', name: 'Pasang bata merah', unit: 'm2', volume: 50,
  unit_price: 176000, material_klien: false, rincian: { material: 100000, upah: 50000, alat: 10000 },
}
const custom: BarisRabInput = {
  id: 'b2', section: 'Lain', name: 'Bongkar plafon', unit: 'ls', volume: 1,
  unit_price: 1000000, material_klien: false, rincian: null,
}
const pengawas: ExtraInput = { id: 'e1', kategori: 'pengawasan', name: 'Pengawas 30 hari', qty: 30, unit: 'hari', unit_cost: 150000, markup_pct: 20 }
const ijin: ExtraInput = { id: 'e2', kategori: 'perijinan', name: 'PBG', qty: 1, unit: 'ls', unit_cost: 2000000, markup_pct: 10 }

console.log('\n1. Komponen & beban')
{
  const h = hitungHarga([bata, custom], [pengawas, ijin], set)
  cek('HPP material = 5.000.000', dekat(h.per_kelompok.material.hpp, 5_000_000))
  cek('HPP upah = 2.500.000', dekat(h.per_kelompok.upah.hpp, 2_500_000))
  cek('HPP alat = 500.000', dekat(h.per_kelompok.alat.hpp, 500_000))
  cek('baris tanpa rincian masuk "lainnya" = 1.000.000', dekat(h.per_kelompok.lainnya.hpp, 1_000_000))
  cek('manajerial = 4.500.000', dekat(h.per_kelompok.manajerial.hpp, 4_500_000))
  cek('perijinan = 2.000.000', dekat(h.per_kelompok.perijinan.hpp, 2_000_000))
  const langsung = 5_000_000 + 2_500_000 + 500_000 + 1_000_000 + 4_500_000 + 2_000_000
  cek('HPP langsung', dekat(h.hpp_langsung, langsung))
  cek('overhead 8% & cadangan 3%', dekat(h.overhead, langsung * 0.08) && dekat(h.cadangan, langsung * 0.03))
  cek('harga jual = Σ baris penawaran (sumber tunggal)', h.harga_jual === h.baris.reduce((s, b) => s + b.jumlah, 0))
  const labaTeori = 5_000_000 * 0.15 + 2_500_000 * 0.4 + 500_000 * 0.2 + 1_000_000 * 0.2 + 4_500_000 * 0.2 + 2_000_000 * 0.1
  cek('laba = Σ markup (selisih pembulatan ≤ Rp 100)', dekat(h.laba, labaTeori, 100), { laba: h.laba, labaTeori })
}

console.log('\n2. Material dibeli klien')
{
  const sendiri = hitungHarga([{ ...bata, material_klien: true }], [], set)
  cek('HPP material jadi 0', sendiri.per_kelompok.material.hpp === 0)
  cek('nilai material klien tercatat 5.000.000', dekat(sendiri.nilai_material_klien, 5_000_000))
  cek('fee 10% = 500.000 jadi baris sendiri', sendiri.fee_material_klien === 500_000 && sendiri.baris.some((b) => b.jenis === 'fee' && b.jumlah === 500_000))
  const inklusif = hitungHarga([bata], [], set)
  cek('harga ke klien turun', sendiri.harga_jual < inklusif.harga_jual)
  cek('fee pengelolaan menaikkan margin %', sendiri.margin_pct > inklusif.margin_pct, { sendiri: sendiri.margin_pct, inklusif: inklusif.margin_pct })
}

console.log('\n3. Batas bawah margin & diskon')
{
  const awal = hitungHarga([bata, custom], [pengawas, ijin], set)
  cek('pengaturan BAWAAN sendiri tidak melanggar batas bawah', awal.margin_pct >= set.margin_floor_pct, awal.margin_pct)
  const h = hitungHarga([bata], [pengawas], set)
  const dmax = diskonMaksimum(h)
  const pas = hitungHarga([bata], [pengawas], set, { diskon_pct: dmax })
  cek(`diskon ${dmax}% masih ≥ batas 15%`, pas.margin_pct >= 15 - 1e-6, pas.margin_pct)
  const lewat = hitungHarga([bata], [pengawas], set, { diskon_pct: dmax + 1 })
  cek('diskon lebih besar → status di_bawah_batas', lewat.status === 'di_bawah_batas', lewat.margin_pct)
  cek('harga minimum memberi margin = batas', dekat((h.harga_minimum - h.total_biaya) / h.harga_minimum * 100, 15, 0.01))
}

console.log('\n4. Markup otomatis dari target margin')
{
  const m = markupUntukTarget([bata, custom], [pengawas], set, 30)
  cek('ketemu', m !== null)
  if (m) {
    const h = hitungHarga([bata, custom], [pengawas], { ...set, ...m })
    cek('margin hasil ≥ 30%', h.margin_pct >= 30 - 1e-6, h.margin_pct)
    cek('perbandingan dijaga: upah/material = 40/15', dekat(m.markup_upah / m.markup_material, 40 / 15, 0.1), m)
  }
}

console.log('\n5. Rincian dari AHSP')
{
  const komp = [
    { component_type: 'material', coefficient: 1, unit_price: 100000 },
    { component_type: 'labor', coefficient: 1, unit_price: 50000 },
    { component_type: 'equipment', coefficient: 1, unit_price: 10000 },
  ]
  const r = rincianDariAhsp(176000, 176000, komp)!
  cek('OH 10% AHSP dilepas', dekat(r.material + r.upah + r.alat, 160000))
  const r2 = rincianDariAhsp(193600, 176000, komp)!
  cek('harga baris disunting +10% → rincian ikut naik', dekat(r2.material, 110000) && dekat(r2.upah, 55000))
  cek('tanpa komponen → null', rincianDariAhsp(1000, 1000, []) === null)
}

console.log('\n6. Skor risiko')
{
  cek('kosong → tanpa tingkat', nilaiRisiko({}).tingkat === null)
  cek('semua 1 → rendah', nilaiRisiko({ nilai: 1, durasi: 1, klien: 1 }).tingkat === 'rendah')
  cek('campur 3 → sangat tinggi', nilaiRisiko({ nilai: 3, durasi: 3, klien: 2, bayar: 3 }).tingkat === 'sangat_tinggi')
}

console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSemua uji mesin harga lolos.')
process.exit(gagal ? 1 : 0)
