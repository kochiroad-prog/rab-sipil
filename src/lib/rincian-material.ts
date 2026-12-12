/**
 * Rincian material proyek — dari mana angka "Material" di Harga & Margin berasal.
 *
 * Angka material = Σ (volume baris RAB × koefisien komponen material AHSP × harga satuan komponen),
 * diskalakan bila harga satuan baris RAB disunting dari harga AHSP-nya.
 *
 * Spesifikasi per proyek (merk, tipe, harga) disimpan di `project_material_specs` dengan
 * KUNCI YANG SAMA dengan Purchasing (`aggregateMaterials`): material_id, atau
 * `name:<nama>:<satuan>` untuk komponen yang tidak tertaut ke database material.
 * Satu kunci, dua pembaca — jangan buat rumus kunci kedua.
 */

export type KomponenHarga = {
  ahsp_item_id?: string
  component_type: string
  coefficient: number
  unit_price: number
  material_id?: string | null
  name?: string | null
  unit?: string | null
}

export type SpekMaterial = {
  kunci: string
  harga: number | null
  merk: string | null
  spesifikasi: string | null
  material_id: string | null
  supplier_id: string | null
  catatan: string | null
  /** Koreksi kebutuhan (± dalam satuan material) dari penilaian estimator/PM. */
  koreksi_qty?: number
  alasan_koreksi?: string | null
  koreksi_oleh?: string | null
  koreksi_at?: string | null
}

const num = (n: unknown) => {
  const v = Number(n)
  return Number.isFinite(v) ? v : 0
}

export function normTeks(s: string | null | undefined): string {
  return (s || '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Kunci identitas komponen material — sama persis dengan Purchasing. */
export function kunciKomponen(k: { material_id?: string | null; name?: string | null; unit?: string | null }): string {
  return k.material_id ?? `name:${normTeks(k.name)}:${normTeks(k.unit)}`
}

/** Faktor skala baris RAB terhadap AHSP-nya (1 bila harga baris tidak disunting). */
export function skalaBaris(barisUnitPrice: number, ahspUnitPrice: number, komponen: KomponenHarga[]): number {
  if (ahspUnitPrice > 0) return barisUnitPrice / ahspUnitPrice
  let total = 0
  for (const k of komponen) total += num(k.coefficient) * num(k.unit_price)
  return total > 0 ? barisUnitPrice / (total * 1.1) : 0
}

/**
 * Selisih biaya material per satuan baris RAB akibat harga spesifikasi proyek.
 * Positif = merk yang dipilih lebih mahal dari harga di AHSP.
 */
export function selisihSpekPerSatuan(
  barisUnitPrice: number,
  ahspUnitPrice: number,
  komponen: KomponenHarga[],
  hargaSpek: Map<string, number>,
): number {
  if (hargaSpek.size === 0) return 0
  const skala = skalaBaris(barisUnitPrice, ahspUnitPrice, komponen)
  let delta = 0
  for (const k of komponen) {
    if (k.component_type !== 'material') continue
    const h = hargaSpek.get(kunciKomponen(k))
    if (h === undefined) continue
    delta += num(k.coefficient) * (h - num(k.unit_price)) * skala
  }
  return delta
}

export type SumberMaterial = {
  rab_id: string
  rab_nama: string
  volume: number
  satuan_rab: string
  koefisien: number
  qty: number
  material_klien: boolean
}

export type BarisRincianMaterial = {
  kunci: string
  nama: string
  satuan: string
  material_id: string | null
  qty: number
  /** Harga satuan rata-rata tertimbang dari komponen AHSP. */
  harga_ahsp: number
  /** Harga yang dipakai menghitung HPP (spesifikasi proyek bila ada). */
  harga_pakai: number
  biaya_ahsp: number
  biaya_pakai: number
  /** Bagian yang dibeli klien sendiri (keluar dari HPP). */
  biaya_klien: number
  /** Kebutuhan hitungan AHSP sebelum koreksi. */
  qty_ahsp: number
  /** Koreksi ± yang sudah termasuk di `qty` & `biaya_pakai`. */
  koreksi: number
  spek: SpekMaterial | null
  sumber: SumberMaterial[]
}

export function rincianMaterialProyek(
  baris: { id: string; name: string; unit: string; volume: number; unit_price: number; ahsp_item_id: string | null; material_klien: boolean }[],
  hargaAhsp: Map<string, number>,
  komponen: Map<string, KomponenHarga[]>,
  spek: SpekMaterial[],
): BarisRincianMaterial[] {
  const spekPer = new Map(spek.map((s) => [s.kunci, s]))
  const hasil = new Map<string, BarisRincianMaterial & { _bobot: number }>()

  for (const b of baris) {
    if (!b.ahsp_item_id) continue
    const komps = komponen.get(b.ahsp_item_id) ?? []
    const skala = skalaBaris(num(b.unit_price), hargaAhsp.get(b.ahsp_item_id) ?? 0, komps)
    for (const k of komps) {
      if (k.component_type !== 'material') continue
      const kunci = kunciKomponen(k)
      const s = spekPer.get(kunci) ?? null
      const qty = num(k.coefficient) * num(b.volume)
      const hargaPakai = s?.harga ?? num(k.unit_price)
      const biayaAhsp = qty * num(k.unit_price) * skala
      const biayaPakai = qty * hargaPakai * skala
      let r = hasil.get(kunci)
      if (!r) {
        r = {
          kunci,
          nama: k.name ?? '-',
          satuan: k.unit ?? '',
          material_id: k.material_id ?? null,
          qty: 0,
          harga_ahsp: 0,
          harga_pakai: 0,
          biaya_ahsp: 0,
          biaya_pakai: 0,
          biaya_klien: 0,
          qty_ahsp: 0,
          koreksi: 0,
          spek: s,
          sumber: [],
          _bobot: 0,
        }
        hasil.set(kunci, r)
      }
      r.qty += qty
      r._bobot += qty * num(k.unit_price)
      r.biaya_ahsp += biayaAhsp
      r.biaya_pakai += biayaPakai
      if (b.material_klien) r.biaya_klien += biayaPakai
      r.sumber.push({
        rab_id: b.id,
        rab_nama: b.name,
        volume: num(b.volume),
        satuan_rab: b.unit,
        koefisien: num(k.coefficient),
        qty,
        material_klien: b.material_klien,
      })
    }
  }

  return [...hasil.values()]
    .map(({ _bobot, ...r }) => {
      const hargaAhsp = r.qty > 0 ? _bobot / r.qty : 0
      const out = { ...r, qty_ahsp: r.qty, harga_ahsp: hargaAhsp, harga_pakai: r.spek?.harga ?? hargaAhsp }
      // Koreksi kebutuhan: dibiayai dengan harga efektif material ini (termasuk skala baris).
      const k = Math.max(-r.qty, num(r.spek?.koreksi_qty))
      if (k !== 0 && r.qty > 0) {
        const efektif = r.biaya_pakai / r.qty
        out.koreksi = k
        out.qty = r.qty + k
        out.biaya_pakai = r.biaya_pakai + k * efektif
        if (r.biaya_klien > 0) out.biaya_klien = r.biaya_klien * (out.qty / r.qty)
      }
      return out
    })
    .sort((a, b) => b.biaya_pakai - a.biaya_pakai)
}

/**
 * Tambahan biaya koreksi per baris RAB (Rp, bukan per satuan): koreksi satu material
 * dibagi ke baris-baris yang memakainya menurut porsi kebutuhannya. Dengan begitu
 * harga penawaran per baris ikut naik/turun dan jumlahnya tetap sama dengan HPP.
 */
export function koreksiPerBaris(rincian: BarisRincianMaterial[]): Map<string, number> {
  const per = new Map<string, number>()
  for (const r of rincian) {
    if (!r.koreksi || r.qty_ahsp <= 0) continue
    const tambahan = r.biaya_pakai - (r.biaya_pakai / r.qty) * r.qty_ahsp
    for (const s of r.sumber) per.set(s.rab_id, (per.get(s.rab_id) ?? 0) + (tambahan * s.qty) / r.qty_ahsp)
  }
  return per
}

/**
 * Terapkan spesifikasi proyek ke baris Purchasing: merk/tipe ikut tampil, dan harga
 * spesifikasi dipakai bila satuan belinya sama dengan satuan AHSP (harga spesifikasi
 * disimpan per satuan AHSP — tidak ditebak konversinya).
 */
export function terapkanSpekKeBelanja<
  T extends { kunciSpek?: string; costUnit: string; purchaseUnit: string; purchaseQty: number; unitPrice: number; subtotal: number; merk?: string | null; spesifikasi?: string | null },
>(rows: T[], spek: SpekMaterial[]): T[] {
  if (spek.length === 0) return rows
  const per = new Map(spek.map((s) => [s.kunci, s]))
  return rows.map((r) => {
    const s = r.kunciSpek ? per.get(r.kunciSpek) : undefined
    if (!s) return r
    const out = { ...r, merk: s.merk, spesifikasi: s.spesifikasi }
    if (s.harga !== null && normTeks(r.costUnit) === normTeks(r.purchaseUnit)) {
      out.unitPrice = s.harga
      out.subtotal = s.harga * r.purchaseQty
    }
    return out
  })
}

/**
 * Teks merk untuk surat penawaran, per baris RAB: "Merk: Roman (setara)".
 * Sumbernya merk yang diisi di Harga & Margin › Rincian material (project_material_specs.merk),
 * dibawa ke setiap baris RAB yang memakai material itu. Satu material → hanya merknya;
 * lebih dari satu → disebut materialnya supaya klien tahu merk mana untuk apa.
 */
export function merkPerBarisRab(rincian: BarisRincianMaterial[]): Map<string, string> {
  const per = new Map<string, { nama: string; merk: string }[]>()
  for (const r of rincian) {
    const merk = r.spek?.merk?.trim()
    if (!merk) continue
    for (const s of r.sumber) {
      const daftar = per.get(s.rab_id) ?? []
      if (!daftar.some((d) => d.merk.toLowerCase() === merk.toLowerCase() && d.nama === r.nama)) daftar.push({ nama: r.nama, merk })
      per.set(s.rab_id, daftar)
    }
  }
  const out = new Map<string, string>()
  for (const [id, d] of per) {
    out.set(id, d.length === 1 ? `Merk: ${d[0].merk} (setara)` : `Merk: ${d.map((x) => `${x.merk} (setara) untuk ${x.nama}`).join('; ')}`)
  }
  return out
}
