/**
 * Borongan tukang — murni, tanpa database.
 *
 * Journey: tukang menghitung sendiri harga borongan (upah per item) di
 * kertas, estimator memasukkannya, memeriksa hitungan, lalu menambahkan
 * material per item. Hasilnya diterbitkan ke RAB sebagai AHSP milik user
 * (komponen upah + material). Semua angka di layar Borongan dihitung di sini.
 */

export type BarisBorongan = {
  id: string
  zona_id: string
  uraian: string
  satuan: string
  volume: number
  harga_upah: number | null
  total_tulisan: number | null
  dicoret?: boolean
}

export type MaterialBorongan = { koef: number; harga: number }

/** Selisih ≤ ini dianggap pembulatan tukang (mis. 86.400 ditulis 87.000). */
export const TOLERANSI_PEMBULATAN = 1000

export type StatusBaris = 'cocok' | 'pembulatan' | 'selisih' | 'tanpa_harga'

export function cekBaris(b: BarisBorongan) {
  const hitung = b.harga_upah == null ? null : Math.round(Number(b.volume) * Number(b.harga_upah))
  let status: StatusBaris
  let selisih = 0
  if (hitung == null) status = 'tanpa_harga'
  else if (b.total_tulisan == null) status = 'cocok'
  else {
    selisih = Number(b.total_tulisan) - hitung
    status = selisih === 0 ? 'cocok' : Math.abs(selisih) <= TOLERANSI_PEMBULATAN ? 'pembulatan' : 'selisih'
  }
  return { hitung, status, selisih }
}

export const LABEL_STATUS: Record<StatusBaris, string> = {
  cocok: 'Cocok',
  pembulatan: 'Pembulatan',
  selisih: 'Hitungan beda',
  tanpa_harga: 'Belum ada harga',
}

export function biayaMaterialPerSatuan(m: MaterialBorongan[]) {
  return m.reduce((t, x) => t + Number(x.koef) * Number(x.harga), 0)
}

/** Ringkasan satu zona: jumlah hitungan app vs jumlah yang ditulis tukang. */
export function ringkasZona(baris: BarisBorongan[], totalTulisanZona: number | null) {
  let hitung = 0
  let tulisanBaris = 0
  let masalah = 0
  for (const b of baris) {
    const c = cekBaris(b)
    hitung += c.hitung ?? 0
    tulisanBaris += b.total_tulisan ?? c.hitung ?? 0
    if (c.status === 'selisih' || c.status === 'tanpa_harga' || b.dicoret) masalah += 1
  }
  // Selisih penjumlahan = total yang ditulis di bawah kolom ≠ jumlah baris yang ditulis tukang sendiri.
  const selisihJumlah = totalTulisanZona == null ? 0 : Number(totalTulisanZona) - tulisanBaris
  return { hitung, tulisanBaris, selisihJumlah, masalah }
}

/* =====================================================================
 * Saran material per jenis pekerjaan
 * Koefisien = kebutuhan per 1 satuan pekerjaan (m², m', unit, titik).
 * `cari` = pola nama di database Material (ilike) + satuannya; bila tidak
 * ada, pakai `cadangan` (nama, satuan, harga perkiraan) — estimator tinggal
 * melengkapi dan bisa mendaftarkannya ke database.
 * ===================================================================== */
export type SaranMaterial = {
  cari: string | null
  satuanDb: string | null
  koef: number
  cadangan: { nama: string; satuan: string; harga: number }
}

export type PresetBorongan = {
  kunci: string
  label: string
  cocok: (uraian: string, satuan: string) => boolean
  material: SaranMaterial[]
}

const S = (cari: string | null, satuanDb: string | null, koef: number, nama: string, satuan: string, harga: number): SaranMaterial => ({
  cari,
  satuanDb,
  koef,
  cadangan: { nama, satuan, harga },
})

const ada = (u: string, ...re: RegExp[]) => re.some((r) => r.test(u))
const per = (s: string, ...sat: string[]) => sat.includes(s)

const CAT_INTERIOR = (k = 0.0104) => S('Cat Tembok Interior 25kg', 'pail', k, 'Cat tembok interior 25 kg', 'pail', 650000)
const CAT_EKSTERIOR = (k = 0.0104) => S('Cat Tembok Exterior 25kg', 'pail', k, 'Cat tembok eksterior 25 kg', 'pail', 750000)
const PLAMIR = (k: number) => S('Cat Dasar/Plamir 25kg', 'pail', k, 'Cat dasar / plamir 25 kg', 'pail', 380000)

export const PRESET_BORONGAN: PresetBorongan[] = [
  {
    kunci: 'tanpa_material',
    label: 'Upah saja (pembersihan, tanam ulang posisi)',
    cocok: (u) => ada(u, /^pembersihan(?! rolling)/, /pembersihan lantai/, /pembersihan hexos|exhaust/),
    material: [],
  },
  {
    kunci: 'rolling_door',
    label: 'Servis rolling door',
    cocok: (u) => ada(u, /rolling/),
    material: [S(null, null, 0.05, 'Grease / pelumas roller', 'kg', 45000)],
  },
  {
    kunci: 'cat_besi',
    label: 'Cat besi (kanopi, pergola, pagar, antikarat)',
    cocok: (u, s) => ada(u, /kanopi|pergola|pagar besi|anti ?karat|bordes|garasi/) && per(s, 'm2'),
    material: [
      S('Meni besi', 'kg', 0.1, 'Meni besi', 'kg', 39700),
      S('Cat Besi/Kayu 1kg', 'kg', 0.12, 'Cat besi', 'kg', 45000),
      S('Thinner', 'liter', 0.05, 'Thinner', 'liter', 25000),
      S('Amplas', 'lembar', 0.3, 'Amplas', 'lembar', 3900),
    ],
  },
  {
    kunci: 'cat_eksterior_khusus',
    label: 'Cat paving / batu ampyang / bibir jalan',
    cocok: (u) => ada(u, /paving|ampyang|bibir|sempadan/),
    material: [CAT_EKSTERIOR(0.01)],
  },
  {
    kunci: 'keramik_dinding',
    label: 'Ganti keramik dinding',
    cocok: (u, s) => ada(u, /keramik dinding/) && per(s, 'm2'),
    material: [
      S('Keramik 20x20 cm', 'buah', 26.5, 'Keramik dinding 20x20', 'buah', 2200),
      S('Semen Instan/Mortar 40kg', 'zak', 0.125, 'Semen instan / perekat keramik 40 kg', 'zak', 75000),
      S(null, null, 0.3, 'Nat keramik', 'kg', 15000),
    ],
  },
  {
    kunci: 'keramik_lantai',
    label: 'Ganti keramik lantai / meja',
    cocok: (u, s) => ada(u, /keramik/) && per(s, 'm2'),
    material: [
      S('Keramik 40x40 cm', 'buah', 6.6, 'Keramik 40x40', 'buah', 8100),
      S('Semen Instan/Mortar 40kg', 'zak', 0.125, 'Semen instan / perekat keramik 40 kg', 'zak', 75000),
      S(null, null, 0.25, 'Nat keramik', 'kg', 15000),
    ],
  },
  {
    kunci: 'partisi_kalsi',
    label: 'Partisi rangka + kalsiboard',
    cocok: (u) => ada(u, /partisi/) && !ada(u, /^cat|plamir/),
    material: [
      S(null, null, 0.75, 'Kalsiboard 4 mm 122x244', 'lembar', 85000),
      S('Metal Hollow 20x40 mm', "m'", 3, 'Metal hollow 20x40', "m'", 7500),
      S(null, null, 30, 'Sekrup gypsum', 'buah', 100),
    ],
  },
  {
    kunci: 'overstek',
    label: 'Ganti plafon overstek (per m)',
    cocok: (u, s) => ada(u, /ganti plafon overstek|ganti platon over/) && per(s, 'm', "m'"),
    material: [S(null, null, 0.22, 'Kalsiboard 4 mm 122x244', 'lembar', 85000), S('Metal Hollow 20x40 mm', "m'", 2, 'Metal hollow 20x40', "m'", 7500)],
  },
  {
    kunci: 'plafon_kalsi',
    label: 'Ganti plafon kalsiboard',
    cocok: (u, s) => ada(u, /ganti (plafon|platon|plafond)? ?kal/, /kalsi ?board/) && !ada(u, /cat|plamir/) && per(s, 'm2'),
    material: [
      S(null, null, 0.37, 'Kalsiboard 4 mm 122x244', 'lembar', 85000),
      S('Metal Hollow 20x40 mm', "m'", 2.5, 'Metal hollow 20x40', "m'", 7500),
      S('Besi hollow galvanis 40.40', "m'", 0.8, 'Hollow galvanis 40x40', "m'", 6250),
      S(null, null, 20, 'Sekrup gypsum', 'buah', 100),
      S('Compound gypsum', 'kg', 0.3, 'Compound gypsum', 'kg', 3500),
    ],
  },
  {
    kunci: 'plafon_pvc',
    label: 'Ganti plafon PVC',
    cocok: (u, s) => ada(u, /pvc/) && per(s, 'm2'),
    material: [
      S(null, null, 1.3, 'Panel plafon PVC 20 cm x 4 m', 'lembar', 45000),
      S('Metal Hollow 20x40 mm', "m'", 2.5, 'Metal hollow 20x40', "m'", 7500),
      S(null, null, 0.4, 'List PVC', "m'", 12000),
      S(null, null, 15, 'Sekrup gypsum', 'buah', 100),
    ],
  },
  {
    kunci: 'cat_plafon',
    label: 'Cat (+ plamir) plafon',
    cocok: (u, s) => ada(u, /plafon|platon|plafond|overstek/) && ada(u, /cat|plamir/) && per(s, 'm2', 'm', "m'"),
    material: [CAT_INTERIOR(), PLAMIR(0.006)],
  },
  {
    kunci: 'cat_dinding_luar',
    label: 'Cat (+ plamir) dinding luar',
    cocok: (u, s) => ada(u, /dinding luar/) && per(s, 'm2'),
    material: [CAT_EKSTERIOR(), PLAMIR(0.008)],
  },
  {
    kunci: 'cat_dinding',
    label: 'Cat (+ plamir) dinding',
    cocok: (u, s) => ada(u, /dinding|diniding|tembok|partisi|mandi/) && ada(u, /cat|plamir|compound/) && per(s, 'm2'),
    material: [CAT_INTERIOR(), PLAMIR(0.006), S('Compound gypsum', 'kg', 0.05, 'Compound gypsum (retak rambut)', 'kg', 3500)],
  },
  {
    kunci: 'cat_tangga',
    label: 'Dempul & cat tangga',
    cocok: (u) => ada(u, /tangga/),
    material: [
      S('Dempul', 'kg', 1.5, 'Dempul', 'kg', 33500),
      S('Cat Besi/Kayu 1kg', 'kg', 3, 'Cat besi/kayu', 'kg', 45000),
      S('Amplas', 'lembar', 8, 'Amplas', 'lembar', 3900),
      S('Thinner', 'liter', 1, 'Thinner', 'liter', 25000),
    ],
  },
  {
    kunci: 'cat_kusen',
    label: 'Dempul & cat kusen (per m)',
    cocok: (u, s) => ada(u, /kusen/) && per(s, 'm', "m'"),
    material: [
      S('Dempul', 'kg', 0.05, 'Dempul', 'kg', 33500),
      S('Cat dasar (cat kayu)', 'kg', 0.04, 'Cat dasar kayu', 'kg', 38200),
      S('Cat penutup (cat kayu)', 'kg', 0.06, 'Cat kayu', 'kg', 58500),
      S('Amplas', 'lembar', 0.3, 'Amplas', 'lembar', 3900),
    ],
  },
  {
    kunci: 'cat_pintu',
    label: 'Dempul & cat daun pintu',
    cocok: (u, s) => ada(u, /pintu/) && ada(u, /cat|dempul/) && per(s, 'unit', 'bh', 'buah'),
    material: [
      S('Dempul', 'kg', 0.4, 'Dempul', 'kg', 33500),
      S('Cat dasar (cat kayu)', 'kg', 0.4, 'Cat dasar kayu', 'kg', 38200),
      S('Cat penutup (cat kayu)', 'kg', 0.6, 'Cat kayu', 'kg', 58500),
      S('Amplas', 'lembar', 4, 'Amplas', 'lembar', 3900),
      S('Thinner', 'liter', 0.3, 'Thinner', 'liter', 25000),
    ],
  },
  {
    kunci: 'rel_sliding',
    label: 'Ganti rel pintu sliding',
    cocok: (u) => ada(u, /rel/),
    material: [S('Rel pintu dorong', 'buah', 1, 'Rel pintu sliding (set)', 'buah', 243100)],
  },
  {
    kunci: 'kunci',
    label: 'Ganti kunci / handle',
    cocok: (u) => ada(u, /kunci|handle/),
    material: [S('Kunci tanam biasa', 'buah', 1, 'Kunci + handle pintu', 'buah', 65800)],
  },
  {
    kunci: 'lampu',
    label: 'Titik lampu',
    cocok: (u) => ada(u, /lampu/),
    material: [
      S('Lampu LED 9 Watt', 'buah', 1, 'Lampu LED 9 W', 'buah', 34000),
      S('Fitting E27 + Aksesoris', 'buah', 1, 'Fitting E27', 'buah', 5200),
      S('Kabel NYM 2x1.5mm', 'm', 3, 'Kabel NYM 2x1,5', 'm', 8500),
    ],
  },
  {
    kunci: 'mcb',
    label: 'Ganti MCB',
    cocok: (u) => ada(u, /mcb/),
    material: [S(null, null, 1, 'MCB 1 phase', 'buah', 75000)],
  },
  {
    kunci: 'talang',
    label: 'Talang galvalum',
    cocok: (u) => ada(u, /talang/) && !ada(u, /paralon|pipa/),
    material: [S(null, null, 1.05, 'Talang galvalum', "m'", 45000), S(null, null, 4, 'Sekrup roofing', 'buah', 300)],
  },
  {
    kunci: 'paralon',
    label: 'Sambung / tambah paralon air hujan',
    cocok: (u) => ada(u, /paralon|pipa/),
    material: [
      S(null, null, 1.1, 'Pipa PVC 2,5" AW', "m'", 22000),
      S(null, null, 0.3, 'Sambungan / socket PVC 2,5"', 'buah', 8000),
      S('Lem', 'kg', 0.02, 'Lem PVC', 'kg', 60000),
    ],
  },
  {
    kunci: 'atap_bocor',
    label: 'Tambal atap bocor (no drop)',
    cocok: (u) => ada(u, /drop|droop|bocor/),
    material: [S('Waterproofing Acrylic Base', 'kg', 0.35, 'No drop / waterproofing acrylic', 'kg', 64000)],
  },
  {
    kunci: 'rumput',
    label: 'Tanam rumput',
    cocok: (u) => ada(u, /rumput/),
    material: [S(null, null, 1.05, 'Rumput gajah mini (lembaran)', 'm2', 35000), S('Tanah Subur', 'm3', 0.05, 'Tanah subur', 'm3', 165000)],
  },
  {
    kunci: 'scaffolding',
    label: 'Pengadaan scaffolding & kayu andang',
    cocok: (u) => ada(u, /scaf|andang|perancah/),
    material: [S(null, null, 3, 'Kayu 4x6 (ikat)', 'ikat', 150000), S(null, null, 2, 'Tali tambang', 'gulung', 35000)],
  },
  {
    kunci: 'mobilisasi',
    label: 'Mobilisasi / buang bongkaran (upah & angkut)',
    cocok: (u) => ada(u, /mobilisasi|bongkaran|puing|kotoran/),
    material: [],
  },
  {
    kunci: 'wastafel',
    label: 'Cat perbaikan wastafel / sink',
    cocok: (u) => ada(u, /westafel|wastafel|sink/),
    material: [S(null, null, 0.3, 'Cat epoxy perbaikan', 'kg', 90000), S('Amplas', 'lembar', 2, 'Amplas', 'lembar', 3900)],
  },
]

export function normalUraian(s: string) {
  return s
    .toLowerCase()
    .replace(/platon|plafond/g, 'plafon')
    .replace(/[^a-z0-9"\s/&.,-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalSatuan(s: string) {
  const u = s.toLowerCase().replace(/\s|\./g, '')
  if (['m2', 'm²'].includes(u)) return 'm2'
  if (['m', "m'", 'm1', 'ml'].includes(u)) return 'm'
  if (['ttk', 'titik'].includes(u)) return 'titik'
  if (['unit', 'bh', 'buah', 'set'].includes(u)) return 'unit'
  return u
}

export function presetUntuk(uraian: string, satuan: string): PresetBorongan | null {
  const u = normalUraian(uraian)
  const s = normalSatuan(satuan)
  return PRESET_BORONGAN.find((p) => p.cocok(u, s)) ?? null
}

/**
 * Kebutuhan material per zona: Σ (volume baris × koefisien material) untuk setiap
 * baris di zona itu. Material dikenali lewat material_id, atau nama+satuan bila
 * diketik manual — kunci yang sama dipakai untuk rekap seluruh lembar, jadi satu
 * material yang dipakai di beberapa zona tampil sebagai satu baris dengan kolom per zona.
 */
export type MaterialZonaMasuk = { item_id: string; material_id: string | null; nama: string; satuan: string; koef: number; harga: number }
export type BarisMaterialZona = { kunci: string; nama: string; satuan: string; harga: number; perZona: Record<string, number>; total: number; biaya: number }

export function materialPerZona(
  baris: { id: string; zona_id: string; volume: number; dicoret?: boolean }[],
  material: MaterialZonaMasuk[],
): BarisMaterialZona[] {
  const itemKe = new Map(baris.filter((b) => !b.dicoret).map((b) => [b.id, b]))
  const hasil = new Map<string, BarisMaterialZona>()
  for (const m of material) {
    const b = itemKe.get(m.item_id)
    if (!b) continue
    const kunci = m.material_id ?? `${m.nama.trim().toLowerCase()}|${m.satuan.trim().toLowerCase()}`
    const qty = Number(b.volume) * Number(m.koef)
    let r = hasil.get(kunci)
    if (!r) {
      r = { kunci, nama: m.nama, satuan: m.satuan, harga: Number(m.harga), perZona: {}, total: 0, biaya: 0 }
      hasil.set(kunci, r)
    }
    r.perZona[b.zona_id] = (r.perZona[b.zona_id] ?? 0) + qty
    r.total += qty
    r.biaya += qty * Number(m.harga)
  }
  return [...hasil.values()].sort((a, b) => b.biaya - a.biaya)
}

/** Urutan zona A, B, … Z, AA (alfabet, angka dibaca sebagai angka). */
export const urutKodeZona = (a: string, b: string) =>
  a.length - b.length || a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' })

/** Kode zona berikutnya yang belum dipakai: A, B, … Z, AA, AB, … */
export function kodeZonaBerikut(dipakai: string[]): string {
  const ada = new Set(dipakai.map((k) => k.trim().toUpperCase()))
  for (let i = 0; i < 702; i++) {
    const k = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26))
    if (!ada.has(k)) return k
  }
  return '?'
}

/** Label zona untuk nama AHSP & bagian RAB: "Zona A · Ruang kamar belakang (Lantai 1)". */
export function labelZona(z: { kode?: string | null; nama?: string | null; lantai?: string | null } | null | undefined) {
  const kode = z?.kode ?? '?'
  return `Zona ${kode}${z?.nama ? ` · ${z.nama}` : ''}${z?.lantai ? ` (${z.lantai})` : ''}`
}
