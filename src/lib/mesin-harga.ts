/**
 * MESIN HARGA GOSTRUC — satu-satunya penghitung HPP, harga jual & margin.
 *
 * Murni (tanpa database, tanpa React) supaya bisa dipakai server, client,
 * dan skrip uji dengan hasil yang identik. Halaman Harga & Margin, surat
 * penawaran, dan simulasi negosiasi WAJIB lewat fungsi di sini — jangan
 * menulis ulang rumusnya di tempat lain (pelajaran "angka uang punya cermin").
 *
 * Struktur harga:
 *   HPP langsung  = material + upah + alat + lainnya (dari AHSP, tanpa OH standar AHSP)
 *                 + biaya non-AHSP (pengawasan, gambar kerja, perijinan, sewa alat, lain-lain)
 *   Total biaya   = HPP langsung + overhead kantor (%) + cadangan risiko (%)
 *   Harga jual    = Σ HPP × (1 + markup komponen) + overhead + cadangan + fee material klien
 *   Laba          = Harga jual − diskon − Total biaya
 *   Margin        = Laba / (Harga jual − diskon)
 *
 * Overhead & cadangan dibebankan ke setiap baris sebanding HPP-nya, jadi
 * baris penawaran sudah membawa semuanya dan jumlah baris = harga jual.
 */

export type KomponenRab = 'material' | 'upah' | 'alat' | 'lainnya'
export type KategoriExtra = 'pengawasan' | 'gambar_kerja' | 'perijinan' | 'sewa_alat' | 'lainnya'
export type KelompokRingkas = 'material' | 'upah' | 'alat' | 'manajerial' | 'perijinan' | 'lainnya'

export type RincianSatuan = { material: number; upah: number; alat: number }

export type BarisRabInput = {
  id: string
  section: string | null
  name: string
  unit: string
  volume: number
  unit_price: number
  material_klien: boolean
  /** Biaya langsung per satuan per komponen (sudah tanpa overhead standar AHSP). null = tanpa rincian. */
  rincian: RincianSatuan | null
}

export type ExtraInput = {
  id: string
  kategori: KategoriExtra
  name: string
  qty: number
  unit: string
  unit_cost: number
  markup_pct: number
}

export type PengaturanHarga = {
  markup_material: number
  markup_upah: number
  markup_alat: number
  markup_lainnya: number
  fee_material_klien_pct: number
  overhead_kantor_pct: number
  contingency_pct: number
  margin_floor_pct: number
  target_margin_pct: number
  ppn_percent: number
}

export type BarisPenawaran = {
  ref: string
  jenis: 'rab' | 'extra' | 'fee'
  section: string
  name: string
  unit: string
  volume: number
  harga_satuan: number
  jumlah: number
  hpp: number
  material_klien: boolean
}

export type StatusMargin = 'aman' | 'di_bawah_target' | 'di_bawah_batas'

export type HasilHarga = {
  per_kelompok: Record<KelompokRingkas, { hpp: number; jual: number }>
  hpp_langsung: number
  overhead: number
  cadangan: number
  total_biaya: number
  nilai_material_klien: number
  fee_material_klien: number
  harga_jual: number
  diskon: number
  harga_setelah_diskon: number
  ppn: number
  total_dengan_ppn: number
  laba: number
  margin_pct: number
  markup_atas_biaya_pct: number
  status: StatusMargin
  /** Harga jual (setelah diskon) minimum agar margin = batas bawah */
  harga_minimum: number
  baris: BarisPenawaran[]
}

export const KELOMPOK_LABEL: Record<KelompokRingkas, string> = {
  material: 'Material',
  upah: 'Upah tenaga kerja',
  alat: 'Sewa peralatan',
  manajerial: 'Manajerial proyek',
  perijinan: 'Perijinan',
  lainnya: 'Lain-lain',
}

export const KATEGORI_EXTRA: Record<KategoriExtra, { label: string; kelompok: KelompokRingkas; section: string; markupBawaan: number; contoh: string }> = {
  pengawasan: { label: 'Pengawasan proyek', kelompok: 'manajerial', section: 'Manajemen Proyek', markupBawaan: 20, contoh: 'Pengawas lapangan 60 hari' },
  gambar_kerja: { label: 'Instruksi & gambar kerja', kelompok: 'manajerial', section: 'Manajemen Proyek', markupBawaan: 20, contoh: 'Shop drawing & as-built' },
  perijinan: { label: 'Perijinan', kelompok: 'perijinan', section: 'Perijinan', markupBawaan: 10, contoh: 'Pengurusan PBG' },
  sewa_alat: { label: 'Sewa alat', kelompok: 'alat', section: 'Sewa Peralatan', markupBawaan: 15, contoh: 'Scaffolding 2 bulan' },
  lainnya: { label: 'Lain-lain', kelompok: 'lainnya', section: 'Lain-lain', markupBawaan: 15, contoh: 'Mobilisasi, kebersihan' },
}

export const PENGATURAN_BAWAAN: PengaturanHarga = {
  markup_material: 15,
  markup_upah: 40,
  markup_alat: 20,
  markup_lainnya: 20,
  fee_material_klien_pct: 10,
  overhead_kantor_pct: 8,
  contingency_pct: 3,
  margin_floor_pct: 15,
  target_margin_pct: 30,
  ppn_percent: 11,
}

const pct = (n: number) => (Number.isFinite(n) ? n : 0) / 100
const num = (n: number) => (Number.isFinite(n) ? n : 0)

/** Biaya langsung per satuan per komponen setelah aturan "material dibeli klien". */
export function biayaSatuan(b: BarisRabInput) {
  const r = b.rincian
  const materialAsli = r ? num(r.material) : 0
  return {
    material: b.material_klien ? 0 : materialAsli,
    upah: r ? num(r.upah) : 0,
    alat: r ? num(r.alat) : 0,
    lainnya: r ? 0 : num(b.unit_price),
    material_klien: b.material_klien ? materialAsli : 0,
  }
}

export function hitungHarga(
  barisRab: BarisRabInput[],
  extras: ExtraInput[],
  set: PengaturanHarga,
  opsi: { diskon_pct?: number } = {},
): HasilHarga {
  const beban = pct(set.overhead_kantor_pct) + pct(set.contingency_pct)
  const mk = {
    material: pct(set.markup_material),
    upah: pct(set.markup_upah),
    alat: pct(set.markup_alat),
    lainnya: pct(set.markup_lainnya),
  }

  const per: HasilHarga['per_kelompok'] = {
    material: { hpp: 0, jual: 0 },
    upah: { hpp: 0, jual: 0 },
    alat: { hpp: 0, jual: 0 },
    manajerial: { hpp: 0, jual: 0 },
    perijinan: { hpp: 0, jual: 0 },
    lainnya: { hpp: 0, jual: 0 },
  }
  const baris: BarisPenawaran[] = []
  let nilaiMaterialKlien = 0

  for (const b of barisRab) {
    const v = num(b.volume)
    const s = biayaSatuan(b)
    const hppSatuan = s.material + s.upah + s.alat + s.lainnya
    const jualSatuan =
      s.material * (1 + mk.material) +
      s.upah * (1 + mk.upah) +
      s.alat * (1 + mk.alat) +
      s.lainnya * (1 + mk.lainnya) +
      hppSatuan * beban

    per.material.hpp += v * s.material
    per.material.jual += v * s.material * (1 + mk.material)
    per.upah.hpp += v * s.upah
    per.upah.jual += v * s.upah * (1 + mk.upah)
    per.alat.hpp += v * s.alat
    per.alat.jual += v * s.alat * (1 + mk.alat)
    per.lainnya.hpp += v * s.lainnya
    per.lainnya.jual += v * s.lainnya * (1 + mk.lainnya)
    nilaiMaterialKlien += v * s.material_klien

    const hargaSatuan = Math.round(jualSatuan)
    baris.push({
      ref: b.id,
      jenis: 'rab',
      section: b.section?.trim() || 'Lainnya',
      name: b.name,
      unit: b.unit,
      volume: v,
      harga_satuan: hargaSatuan,
      jumlah: Math.round(v * hargaSatuan),
      hpp: v * hppSatuan,
      material_klien: b.material_klien,
    })
  }

  for (const e of extras) {
    const meta = KATEGORI_EXTRA[e.kategori] ?? KATEGORI_EXTRA.lainnya
    const q = num(e.qty)
    const hppSatuan = num(e.unit_cost)
    const m = pct(e.markup_pct)
    per[meta.kelompok].hpp += q * hppSatuan
    per[meta.kelompok].jual += q * hppSatuan * (1 + m)
    const hargaSatuan = Math.round(hppSatuan * (1 + m + beban))
    baris.push({
      ref: e.id,
      jenis: 'extra',
      section: meta.section,
      name: e.name,
      unit: e.unit,
      volume: q,
      harga_satuan: hargaSatuan,
      jumlah: Math.round(q * hargaSatuan),
      hpp: q * hppSatuan,
      material_klien: false,
    })
  }

  const fee = Math.round(nilaiMaterialKlien * pct(set.fee_material_klien_pct))
  if (fee > 0) {
    baris.push({
      ref: 'fee-material-klien',
      jenis: 'fee',
      section: 'Manajemen Proyek',
      name: 'Fee pengelolaan & pengawasan material yang disediakan pemilik',
      unit: 'ls',
      volume: 1,
      harga_satuan: fee,
      jumlah: fee,
      hpp: 0,
      material_klien: false,
    })
  }

  const hppLangsung = Object.values(per).reduce((s, k) => s + k.hpp, 0)
  const overhead = hppLangsung * pct(set.overhead_kantor_pct)
  const cadangan = hppLangsung * pct(set.contingency_pct)
  const totalBiaya = hppLangsung + overhead + cadangan

  // Harga jual = jumlah baris yang sudah dibulatkan — sumber yang sama dengan penawaran.
  const hargaJual = baris.reduce((s, b) => s + b.jumlah, 0)
  const diskon = Math.round(hargaJual * pct(opsi.diskon_pct ?? 0))
  const setelahDiskon = hargaJual - diskon
  const ppn = Math.round(setelahDiskon * pct(set.ppn_percent))
  const laba = setelahDiskon - totalBiaya
  const marginPct = setelahDiskon > 0 ? (laba / setelahDiskon) * 100 : 0

  const floor = num(set.margin_floor_pct)
  const target = num(set.target_margin_pct)
  const status: StatusMargin =
    setelahDiskon <= 0 ? 'di_bawah_batas' : marginPct < floor - 1e-9 ? 'di_bawah_batas' : marginPct < target - 1e-9 ? 'di_bawah_target' : 'aman'

  const hargaMinimum = floor < 100 ? Math.ceil(totalBiaya / (1 - floor / 100)) : Infinity

  return {
    per_kelompok: per,
    hpp_langsung: hppLangsung,
    overhead,
    cadangan,
    total_biaya: totalBiaya,
    nilai_material_klien: nilaiMaterialKlien,
    fee_material_klien: fee,
    harga_jual: hargaJual,
    diskon,
    harga_setelah_diskon: setelahDiskon,
    ppn,
    total_dengan_ppn: setelahDiskon + ppn,
    laba,
    margin_pct: marginPct,
    markup_atas_biaya_pct: totalBiaya > 0 ? (laba / totalBiaya) * 100 : 0,
    status,
    harga_minimum: hargaMinimum,
    baris,
  }
}

/** Diskon maksimum (%) yang masih menjaga margin di atas batas bawah. */
export function diskonMaksimum(h: HasilHarga) {
  if (h.harga_jual <= 0) return 0
  const d = (1 - h.harga_minimum / h.harga_jual) * 100
  return Math.max(0, Math.floor(d * 10) / 10)
}

/**
 * Cari markup per komponen agar margin mencapai target, dengan menjaga
 * PERBANDINGAN antar-markup yang sekarang (upah tetap lebih tinggi dari material, dst).
 */
export function markupUntukTarget(
  barisRab: BarisRabInput[],
  extras: ExtraInput[],
  set: PengaturanHarga,
  targetPct: number,
): Pick<PengaturanHarga, 'markup_material' | 'markup_upah' | 'markup_alat' | 'markup_lainnya'> | null {
  const dasar = {
    markup_material: set.markup_material,
    markup_upah: set.markup_upah,
    markup_alat: set.markup_alat,
    markup_lainnya: set.markup_lainnya,
  }
  const semuaNol = Object.values(dasar).every((v) => !v)
  const pola = semuaNol
    ? { markup_material: 15, markup_upah: 40, markup_alat: 20, markup_lainnya: 20 }
    : dasar
  const coba = (k: number) => {
    const s = {
      ...set,
      markup_material: pola.markup_material * k,
      markup_upah: pola.markup_upah * k,
      markup_alat: pola.markup_alat * k,
      markup_lainnya: pola.markup_lainnya * k,
    }
    return hitungHarga(barisRab, extras, s).margin_pct
  }
  if (coba(0) >= targetPct) return { markup_material: 0, markup_upah: 0, markup_alat: 0, markup_lainnya: 0 }
  let lo = 0
  let hi = 1
  while (coba(hi) < targetPct) {
    hi *= 2
    if (hi > 4096) return null
  }
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (coba(mid) < targetPct) lo = mid
    else hi = mid
  }
  const r = (v: number) => Math.ceil(v * hi * 2) / 2 // bulatkan ke atas 0,5%
  return {
    markup_material: r(pola.markup_material),
    markup_upah: r(pola.markup_upah),
    markup_alat: r(pola.markup_alat),
    markup_lainnya: r(pola.markup_lainnya),
  }
}

// =====================================================================
// Skor risiko 12 variabel → tingkat risiko → saran target margin & cadangan
// =====================================================================

export type VariabelRisiko = { key: string; label: string; pilihan: [string, string, string] }

export const VARIABEL_RISIKO: VariabelRisiko[] = [
  { key: 'nilai', label: 'Nilai proyek', pilihan: ['> Rp 500 jt', 'Rp 100–500 jt', '< Rp 100 jt'] },
  { key: 'durasi', label: 'Durasi pekerjaan', pilihan: ['< 1 bulan', '1–3 bulan', '> 3 bulan'] },
  { key: 'kompleksitas', label: 'Kompleksitas teknis', pilihan: ['Sederhana', 'Menengah', 'Kompleks / struktur'] },
  { key: 'eksisting', label: 'Kondisi bangunan', pilihan: ['Bangun baru', 'Renovasi ringan', 'Renovasi berat / bongkar'] },
  { key: 'gambar', label: 'Kelengkapan gambar', pilihan: ['Lengkap (DED)', 'Sebagian', 'Tanpa gambar'] },
  { key: 'akses', label: 'Akses lokasi', pilihan: ['Mudah', 'Terbatas (gang, lantai atas)', 'Sulit'] },
  { key: 'klien', label: 'Karakter klien', pilihan: ['Jelas & cepat memutuskan', 'Biasa', 'Sering berubah keputusan'] },
  { key: 'bayar', label: 'Skema pembayaran', pilihan: ['DP ≥ 30% + termin rapat', 'DP 10–30%', 'DP < 10% / bayar di akhir'] },
  { key: 'harga_material', label: 'Fluktuasi harga material', pilihan: ['Stabil', 'Agak fluktuatif', 'Sangat fluktuatif'] },
  { key: 'tenaga', label: 'Ketersediaan tukang', pilihan: ['Tim sendiri siap', 'Sebagian', 'Harus cari baru'] },
  { key: 'cuaca', label: 'Cuaca / musim', pilihan: ['Kemarau / dalam ruang', 'Peralihan', 'Musim hujan, kerja luar'] },
  { key: 'lingkungan', label: 'Perijinan & lingkungan', pilihan: ['Tidak perlu', 'Ringan', 'Rumit (PBG, warga, pengelola)'] },
]

export type TingkatRisiko = 'rendah' | 'sedang' | 'tinggi' | 'sangat_tinggi'

export const TINGKAT_RISIKO: Record<TingkatRisiko, { label: string; targetMargin: number; cadangan: number }> = {
  rendah: { label: 'Rendah', targetMargin: 25, cadangan: 2 },
  sedang: { label: 'Sedang', targetMargin: 30, cadangan: 3 },
  tinggi: { label: 'Tinggi', targetMargin: 35, cadangan: 5 },
  sangat_tinggi: { label: 'Sangat tinggi', targetMargin: 40, cadangan: 8 },
}

export function nilaiRisiko(skor: Record<string, number>) {
  const terisi = VARIABEL_RISIKO.map((v) => skor[v.key]).filter((s) => s === 1 || s === 2 || s === 3)
  if (terisi.length === 0) return { terisi: 0, rata: 0, tingkat: null as TingkatRisiko | null }
  const rata = terisi.reduce((a, b) => a + b, 0) / terisi.length
  const tingkat: TingkatRisiko = rata < 1.5 ? 'rendah' : rata < 2 ? 'sedang' : rata < 2.5 ? 'tinggi' : 'sangat_tinggi'
  return { terisi: terisi.length, rata, tingkat }
}

// =====================================================================
// Rincian AHSP → biaya satuan per komponen untuk baris RAB
// =====================================================================

/**
 * Ubah komponen AHSP menjadi biaya langsung per satuan untuk sebuah baris RAB.
 * Harga baris RAB bisa sudah disunting dari harga AHSP-nya; rinciannya
 * diskalakan mengikuti, dan overhead standar AHSP (umumnya 10%) dilepas.
 */
export function rincianDariAhsp(
  barisUnitPrice: number,
  ahspUnitPrice: number,
  komponen: { component_type: string; coefficient: number; unit_price: number }[],
): RincianSatuan | null {
  const sum = { material: 0, upah: 0, alat: 0 }
  for (const k of komponen) {
    const v = num(k.coefficient) * num(k.unit_price)
    if (k.component_type === 'material') sum.material += v
    else if (k.component_type === 'labor') sum.upah += v
    else if (k.component_type === 'equipment') sum.alat += v
  }
  const total = sum.material + sum.upah + sum.alat
  if (total <= 0) return null
  const skala = ahspUnitPrice > 0 ? barisUnitPrice / ahspUnitPrice : barisUnitPrice / (total * 1.1)
  return { material: sum.material * skala, upah: sum.upah * skala, alat: sum.alat * skala }
}
