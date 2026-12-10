/**
 * Pustaka pekerjaan Take-off — murni, tanpa database.
 *
 * Satu ukuran di denah (garis, bidang, titik) bisa melahirkan BEBERAPA item RAB.
 * Contoh: satu garis dinding → pasangan bata, plester 2 sisi, acian 2 sisi, cat.
 * Rumus tiap turunan ditulis di sini dan HANYA di sini; layar, rekap, dan
 * "Kirim ke RAB" semuanya membaca `kontribusiMark()`.
 *
 * Parameter khusus `tinggi`, `tebal`, `pengurang` disimpan di kolom mark
 * (dipakai juga oleh tampilan 3D); parameter lain di `params` (jsonb).
 */
import { luasPx, panjangPx, TIPE_INFO, ukur, type MarkUkur, type TipeUkur } from './takeoff-ukur'

export type KategoriKey =
  | 'persiapan'
  | 'struktur'
  | 'dinding'
  | 'lantai'
  | 'plafon'
  | 'atap'
  | 'pintu'
  | 'jendela'
  | 'plumbing'
  | 'elektrikal'
  | 'mekanikal'
  | 'finishing'
  | 'pagar'
  | 'taman'
  | 'tangga'

export const KATEGORI: { key: KategoriKey; label: string; warna: string; ikon: string; ringkas: string }[] = [
  { key: 'persiapan', label: 'Persiapan', warna: '#64748b', ikon: 'flag', ringkas: 'Bouwplank, pagar sementara, pembersihan' },
  { key: 'struktur', label: 'Struktur', warna: '#0f766e', ikon: 'columns', ringkas: 'Pondasi, sloof, kolom, balok, plat' },
  { key: 'dinding', label: 'Dinding', warna: '#fd6701', ikon: 'brick', ringkas: 'Bata, hebel, plester, acian' },
  { key: 'lantai', label: 'Lantai', warna: '#16a34a', ikon: 'grid', ringkas: 'Keramik, granit, rabat, plint' },
  { key: 'plafon', label: 'Plafon', warna: '#0891b2', ikon: 'panel', ringkas: 'Gypsum, GRC, list, cat plafon' },
  { key: 'atap', label: 'Atap', warna: '#b45309', ikon: 'roof', ringkas: 'Rangka, penutup, nok, talang, lisplang' },
  { key: 'pintu', label: 'Pintu', warna: '#7c3aed', ikon: 'door', ringkas: 'Kusen, daun, kunci & engsel' },
  { key: 'jendela', label: 'Jendela', warna: '#2563eb', ikon: 'window', ringkas: 'Kusen, kaca, aksesoris' },
  { key: 'plumbing', label: 'Plumbing', warna: '#0284c7', ikon: 'droplet', ringkas: 'Air bersih, air kotor, sanitair' },
  { key: 'elektrikal', label: 'Elektrikal', warna: '#ca8a04', ikon: 'zap', ringkas: 'Titik lampu, stop kontak, kabel, panel' },
  { key: 'mekanikal', label: 'Mekanikal', warna: '#be123c', ikon: 'fan', ringkas: 'AC, pompa, exhaust' },
  { key: 'finishing', label: 'Finishing', warna: '#9333ea', ikon: 'brush', ringkas: 'Cat, waterproofing, pelapis' },
  { key: 'tangga', label: 'Tangga', warna: '#a16207', ikon: 'stairs', ringkas: 'Tangga beton, tangga putar, tangga besi/kayu, railing' },
  { key: 'pagar', label: 'Pagar', warna: '#475569', ikon: 'fence', ringkas: 'Pagar tembok, besi/hollow, BRC, kolom & pintu pagar' },
  { key: 'taman', label: 'Taman & lansekap', warna: '#15803d', ikon: 'tree', ringkas: 'Rumput, paving, pohon, kanstin, saluran, kolam, lampu taman' },
]

export type ParamDef = { key: string; label: string; satuan: string; awal: number; langkah?: number; bantuan?: string }

/** Besaran dasar hasil ukur di denah, sudah dalam meter. */
export type Geo = { panjang: number; luas: number; keliling: number; n: number }

export type TurunanDef = {
  kunci: string
  label: string
  satuan: 'm' | 'm²' | 'm³' | 'bh' | 'kg' | 'ls'
  rumus: (g: Geo, p: Record<string, number>) => number
  /** Teks rumus untuk ditampilkan ke estimator. */
  teks: string
  /** Kata kunci untuk mencocokkan item AHSP secara otomatis (semua harus ada di nama). */
  cari: string[][]
}

export type PresetDef = {
  key: string
  kategori: KategoriKey
  label: string
  deskripsi: string
  tipe: TipeUkur
  params: ParamDef[]
  turunan: TurunanDef[]
  /** Preset induk untuk gambar 2D/3D & deteksi bukaan (mis. semua varian pintu → 'pintu'). */
  dasar?: string
}

const sudut = (deg: number) => Math.cos((Math.min(Math.max(deg, 0), 75) * Math.PI) / 180) || 1

export const PRESET: PresetDef[] = [
  // ---------------- Persiapan ----------------
  {
    key: 'bouwplank',
    kategori: 'persiapan',
    label: 'Bouwplank / uitzet',
    deskripsi: 'Telusuri keliling bangunan, jarak bouwplank ditambahkan tiap sisi.',
    tipe: 'luas',
    params: [{ key: 'jarak', label: 'Jarak dari bangunan', satuan: 'm', awal: 1, langkah: 0.1 }],
    turunan: [
      { kunci: 'bouwplank', label: 'Pengukuran & bouwplank', satuan: 'm', teks: 'keliling + 8 × jarak', rumus: (g, p) => g.keliling + 8 * p.jarak, cari: [['bouwplank'], ['uitzet']] },
    ],
  },
  {
    key: 'pagar_sementara',
    kategori: 'persiapan',
    label: 'Pagar sementara',
    deskripsi: 'Garis pagar seng/kalsiboard proyek.',
    tipe: 'panjang',
    params: [],
    turunan: [{ kunci: 'pagar', label: 'Pagar sementara', satuan: 'm', teks: 'panjang', rumus: (g) => g.panjang, cari: [['pagar', 'sementara']] }],
  },
  {
    key: 'pembersihan',
    kategori: 'persiapan',
    label: 'Pembersihan lahan',
    deskripsi: 'Bidang lahan yang dibersihkan / diratakan.',
    tipe: 'luas',
    params: [],
    turunan: [{ kunci: 'bersih', label: 'Pembersihan lapangan', satuan: 'm²', teks: 'luas', rumus: (g) => g.luas, cari: [['pembersihan'], ['bersih', 'lapangan']] }],
  },

  // ---------------- Struktur ----------------
  {
    key: 'pondasi_batu_kali',
    kategori: 'struktur',
    label: 'Pondasi batu kali',
    deskripsi: 'Telusuri as pondasi. Penampang trapesium.',
    tipe: 'panjang',
    params: [
      { key: 'lebar_atas', label: 'Lebar atas', satuan: 'm', awal: 0.3, langkah: 0.05 },
      { key: 'lebar_bawah', label: 'Lebar bawah', satuan: 'm', awal: 0.6, langkah: 0.05 },
      { key: 'tinggi_pondasi', label: 'Tinggi pondasi', satuan: 'm', awal: 0.7, langkah: 0.05 },
      { key: 'kedalaman', label: 'Kedalaman galian', satuan: 'm', awal: 0.85, langkah: 0.05 },
    ],
    turunan: [
      { kunci: 'galian', label: 'Galian tanah pondasi', satuan: 'm³', teks: 'p × (lebar bawah + 0,2) × kedalaman', rumus: (g, p) => g.panjang * (p.lebar_bawah + 0.2) * p.kedalaman, cari: [['galian', 'tanah']] },
      { kunci: 'pasir', label: 'Urugan pasir bawah pondasi', satuan: 'm³', teks: 'p × lebar bawah × 0,05', rumus: (g, p) => g.panjang * p.lebar_bawah * 0.05, cari: [['urug', 'pasir']] },
      { kunci: 'aanstamping', label: 'Aanstamping', satuan: 'm³', teks: 'p × lebar bawah × 0,15', rumus: (g, p) => g.panjang * p.lebar_bawah * 0.15, cari: [['aanstamping'], ['batu', 'kosong']] },
      { kunci: 'batu_kali', label: 'Pasangan batu kali', satuan: 'm³', teks: 'p × ½(lebar atas + bawah) × tinggi', rumus: (g, p) => g.panjang * ((p.lebar_atas + p.lebar_bawah) / 2) * p.tinggi_pondasi, cari: [['pasangan', 'batu', 'kali'], ['batu', 'kali']] },
      { kunci: 'urug_kembali', label: 'Urugan tanah kembali', satuan: 'm³', teks: '⅓ × galian', rumus: (g, p) => (g.panjang * (p.lebar_bawah + 0.2) * p.kedalaman) / 3, cari: [['urug', 'tanah', 'kembali'], ['urugan', 'tanah']] },
    ],
  },
  {
    key: 'footplat',
    kategori: 'struktur',
    label: 'Footplat',
    deskripsi: 'Klik tiap titik footplat.',
    tipe: 'jumlah',
    params: [
      { key: 'panjang_fp', label: 'Panjang', satuan: 'm', awal: 1, langkah: 0.1 },
      { key: 'lebar_fp', label: 'Lebar', satuan: 'm', awal: 1, langkah: 0.1 },
      { key: 'tebal_fp', label: 'Tebal', satuan: 'm', awal: 0.25, langkah: 0.05 },
      { key: 'kedalaman', label: 'Kedalaman galian', satuan: 'm', awal: 1.2, langkah: 0.1 },
      { key: 'rasio_besi', label: 'Rasio besi', satuan: 'kg/m³', awal: 100, langkah: 10 },
    ],
    turunan: [
      { kunci: 'galian', label: 'Galian tanah', satuan: 'm³', teks: 'n × (p+0,4) × (l+0,4) × kedalaman', rumus: (g, p) => g.n * (p.panjang_fp + 0.4) * (p.lebar_fp + 0.4) * p.kedalaman, cari: [['galian', 'tanah']] },
      { kunci: 'beton', label: 'Beton footplat', satuan: 'm³', teks: 'n × p × l × tebal', rumus: (g, p) => g.n * p.panjang_fp * p.lebar_fp * p.tebal_fp, cari: [['beton', 'footplat'], ['beton', 'k-225'], ['beton', 'fc']] },
      { kunci: 'besi', label: 'Pembesian', satuan: 'kg', teks: 'volume beton × rasio besi', rumus: (g, p) => g.n * p.panjang_fp * p.lebar_fp * p.tebal_fp * p.rasio_besi, cari: [['pembesian'], ['besi', 'beton']] },
      { kunci: 'bekisting', label: 'Bekisting footplat', satuan: 'm²', teks: 'n × 2(p+l) × tebal', rumus: (g, p) => g.n * 2 * (p.panjang_fp + p.lebar_fp) * p.tebal_fp, cari: [['bekisting', 'pondasi'], ['bekisting']] },
    ],
  },
  {
    key: 'sloof',
    kategori: 'struktur',
    label: 'Sloof',
    deskripsi: 'Telusuri as sloof di atas pondasi.',
    tipe: 'panjang',
    params: [
      { key: 'b', label: 'Lebar (b)', satuan: 'm', awal: 0.15, langkah: 0.05 },
      { key: 'h', label: 'Tinggi (h)', satuan: 'm', awal: 0.2, langkah: 0.05 },
      { key: 'rasio_besi', label: 'Rasio besi', satuan: 'kg/m³', awal: 150, langkah: 10 },
    ],
    turunan: [
      { kunci: 'beton', label: 'Beton sloof', satuan: 'm³', teks: 'p × b × h', rumus: (g, p) => g.panjang * p.b * p.h, cari: [['beton', 'sloof'], ['beton', 'k-225'], ['beton', 'fc']] },
      { kunci: 'bekisting', label: 'Bekisting sloof', satuan: 'm²', teks: 'p × 2h', rumus: (g, p) => g.panjang * 2 * p.h, cari: [['bekisting', 'sloof'], ['bekisting']] },
      { kunci: 'besi', label: 'Pembesian sloof', satuan: 'kg', teks: 'volume × rasio besi', rumus: (g, p) => g.panjang * p.b * p.h * p.rasio_besi, cari: [['pembesian'], ['besi', 'beton']] },
    ],
  },
  {
    key: 'kolom',
    kategori: 'struktur',
    label: 'Kolom beton',
    deskripsi: 'Klik tiap kolom pada denah.',
    tipe: 'jumlah',
    params: [
      { key: 'b', label: 'Lebar (b)', satuan: 'm', awal: 0.15, langkah: 0.05 },
      { key: 'h', label: 'Tebal (h)', satuan: 'm', awal: 0.15, langkah: 0.05 },
      { key: 'tinggi_kolom', label: 'Tinggi kolom', satuan: 'm', awal: 3.5, langkah: 0.1 },
      { key: 'rasio_besi', label: 'Rasio besi', satuan: 'kg/m³', awal: 180, langkah: 10 },
    ],
    turunan: [
      { kunci: 'beton', label: 'Beton kolom', satuan: 'm³', teks: 'n × b × h × tinggi', rumus: (g, p) => g.n * p.b * p.h * p.tinggi_kolom, cari: [['beton', 'kolom'], ['beton', 'k-225'], ['beton', 'fc']] },
      { kunci: 'bekisting', label: 'Bekisting kolom', satuan: 'm²', teks: 'n × 2(b+h) × tinggi', rumus: (g, p) => g.n * 2 * (p.b + p.h) * p.tinggi_kolom, cari: [['bekisting', 'kolom'], ['bekisting']] },
      { kunci: 'besi', label: 'Pembesian kolom', satuan: 'kg', teks: 'volume × rasio besi', rumus: (g, p) => g.n * p.b * p.h * p.tinggi_kolom * p.rasio_besi, cari: [['pembesian'], ['besi', 'beton']] },
    ],
  },
  {
    key: 'balok',
    kategori: 'struktur',
    label: 'Balok / ring balok',
    deskripsi: 'Telusuri as balok.',
    tipe: 'panjang',
    params: [
      { key: 'b', label: 'Lebar (b)', satuan: 'm', awal: 0.15, langkah: 0.05 },
      { key: 'h', label: 'Tinggi (h)', satuan: 'm', awal: 0.3, langkah: 0.05 },
      { key: 'rasio_besi', label: 'Rasio besi', satuan: 'kg/m³', awal: 160, langkah: 10 },
    ],
    turunan: [
      { kunci: 'beton', label: 'Beton balok', satuan: 'm³', teks: 'p × b × h', rumus: (g, p) => g.panjang * p.b * p.h, cari: [['beton', 'balok'], ['beton', 'k-225'], ['beton', 'fc']] },
      { kunci: 'bekisting', label: 'Bekisting balok', satuan: 'm²', teks: 'p × (2h + b)', rumus: (g, p) => g.panjang * (2 * p.h + p.b), cari: [['bekisting', 'balok'], ['bekisting']] },
      { kunci: 'besi', label: 'Pembesian balok', satuan: 'kg', teks: 'volume × rasio besi', rumus: (g, p) => g.panjang * p.b * p.h * p.rasio_besi, cari: [['pembesian'], ['besi', 'beton']] },
    ],
  },
  {
    key: 'plat_beton',
    kategori: 'struktur',
    label: 'Plat lantai beton',
    deskripsi: 'Klik sudut plat. Tebal di panel.',
    tipe: 'plat',
    params: [
      { key: 'tebal', label: 'Tebal plat', satuan: 'm', awal: 0.12, langkah: 0.01 },
      { key: 'rasio_besi', label: 'Rasio besi', satuan: 'kg/m³', awal: 110, langkah: 10 },
    ],
    turunan: [
      { kunci: 'beton', label: 'Beton plat', satuan: 'm³', teks: 'luas × tebal', rumus: (g, p) => g.luas * p.tebal, cari: [['beton', 'plat'], ['beton', 'k-225'], ['beton', 'fc']] },
      { kunci: 'bekisting', label: 'Bekisting plat', satuan: 'm²', teks: 'luas + keliling × tebal', rumus: (g, p) => g.luas + g.keliling * p.tebal, cari: [['bekisting', 'plat'], ['bekisting', 'lantai'], ['bekisting']] },
      { kunci: 'besi', label: 'Pembesian plat', satuan: 'kg', teks: 'volume × rasio besi', rumus: (g, p) => g.luas * p.tebal * p.rasio_besi, cari: [['pembesian'], ['besi', 'beton']] },
    ],
  },

  // ---------------- Dinding ----------------
  {
    key: 'dinding_bata',
    kategori: 'dinding',
    label: 'Dinding bata + plester',
    deskripsi: 'Telusuri as dinding. Satu garis → bata, plester, acian, cat.',
    tipe: 'dinding',
    params: [
      { key: 'tinggi', label: 'Tinggi dinding', satuan: 'm', awal: 3, langkah: 0.1 },
      { key: 'pengurang', label: 'Bukaan pintu/jendela', satuan: 'm²', awal: 0, langkah: 0.1, bantuan: 'Isi otomatis dari pintu/jendela di lembar ini lewat tombol di panel' },
      { key: 'sisi', label: 'Sisi diplester', satuan: 'sisi', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'bata', label: 'Pasangan bata merah', satuan: 'm²', teks: 'p × tinggi − bukaan', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang), cari: [['pasangan', 'bata'], ['bata', 'merah']] },
      { kunci: 'plester', label: 'Plesteran', satuan: 'm²', teks: '(p × tinggi − bukaan) × sisi', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * p.sisi, cari: [['plester'], ['plesteran']] },
      { kunci: 'acian', label: 'Acian', satuan: 'm²', teks: 'sama dengan plester', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * p.sisi, cari: [['acian']] },
      { kunci: 'cat', label: 'Cat dinding', satuan: 'm²', teks: 'sama dengan plester', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * p.sisi, cari: [['cat', 'dinding'], ['pengecatan', 'dinding'], ['cat', 'tembok']] },
    ],
  },
  {
    key: 'dinding_hebel',
    kategori: 'dinding',
    label: 'Dinding hebel (bata ringan)',
    deskripsi: 'Telusuri as dinding. Bata ringan + acian langsung.',
    tipe: 'dinding',
    params: [
      { key: 'tinggi', label: 'Tinggi dinding', satuan: 'm', awal: 3, langkah: 0.1 },
      { key: 'pengurang', label: 'Bukaan pintu/jendela', satuan: 'm²', awal: 0, langkah: 0.1 },
      { key: 'sisi', label: 'Sisi diaci', satuan: 'sisi', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'hebel', label: 'Pasangan bata ringan', satuan: 'm²', teks: 'p × tinggi − bukaan', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang), cari: [['bata', 'ringan'], ['hebel'], ['celcon']] },
      { kunci: 'acian', label: 'Acian', satuan: 'm²', teks: '(p × tinggi − bukaan) × sisi', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * p.sisi, cari: [['acian']] },
      { kunci: 'cat', label: 'Cat dinding', satuan: 'm²', teks: 'sama dengan acian', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * p.sisi, cari: [['cat', 'dinding'], ['pengecatan', 'dinding'], ['cat', 'tembok']] },
    ],
  },
  {
    key: 'partisi_gypsum',
    kategori: 'dinding',
    label: 'Partisi gypsum',
    deskripsi: 'Telusuri as partisi rangka hollow/metal.',
    tipe: 'dinding',
    params: [
      { key: 'tinggi', label: 'Tinggi partisi', satuan: 'm', awal: 3, langkah: 0.1 },
      { key: 'pengurang', label: 'Bukaan', satuan: 'm²', awal: 0, langkah: 0.1 },
    ],
    turunan: [
      { kunci: 'partisi', label: 'Partisi gypsum 2 muka', satuan: 'm²', teks: 'p × tinggi − bukaan', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang), cari: [['partisi'], ['dinding', 'gypsum']] },
      { kunci: 'cat', label: 'Cat partisi (2 sisi)', satuan: 'm²', teks: '(p × tinggi − bukaan) × 2', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * 2, cari: [['cat', 'dinding'], ['pengecatan']] },
    ],
  },

  // ---------------- Lantai ----------------
  {
    key: 'lantai_keramik',
    kategori: 'lantai',
    label: 'Lantai keramik / granit',
    deskripsi: 'Klik sudut ruangan. Plint dihitung dari keliling.',
    tipe: 'luas',
    params: [
      { key: 'pengurang', label: 'Pengurang (kolom, void)', satuan: 'm²', awal: 0, langkah: 0.1 },
      { key: 'lebar_pintu', label: 'Total lebar pintu', satuan: 'm', awal: 0.9, langkah: 0.1, bantuan: 'Mengurangi panjang plint' },
      { key: 'tebal_pasir', label: 'Tebal urugan pasir', satuan: 'm', awal: 0.05, langkah: 0.01 },
    ],
    turunan: [
      { kunci: 'keramik', label: 'Pasang keramik lantai', satuan: 'm²', teks: 'luas − pengurang', rumus: (g, p) => Math.max(0, g.luas - p.pengurang), cari: [['keramik', 'lantai'], ['granit'], ['keramik']] },
      { kunci: 'pasir', label: 'Urugan pasir bawah lantai', satuan: 'm³', teks: 'luas × tebal pasir', rumus: (g, p) => g.luas * p.tebal_pasir, cari: [['urug', 'pasir'], ['pasir', 'bawah', 'lantai']] },
      { kunci: 'plint', label: 'Plint keramik', satuan: 'm', teks: 'keliling − lebar pintu', rumus: (g, p) => Math.max(0, g.keliling - p.lebar_pintu), cari: [['plint']] },
    ],
  },
  {
    key: 'lantai_kerja',
    kategori: 'lantai',
    label: 'Rabat / lantai kerja',
    deskripsi: 'Bidang rabat beton tumbuk.',
    tipe: 'luas',
    params: [{ key: 'tebal_rabat', label: 'Tebal rabat', satuan: 'm', awal: 0.05, langkah: 0.01 }],
    turunan: [{ kunci: 'rabat', label: 'Lantai kerja / rabat', satuan: 'm³', teks: 'luas × tebal', rumus: (g, p) => g.luas * p.tebal_rabat, cari: [['lantai', 'kerja'], ['rabat'], ['beton', 'tumbuk']] }],
  },
  {
    key: 'urugan_peninggian',
    kategori: 'lantai',
    label: 'Urugan peninggian lantai',
    deskripsi: 'Bidang yang ditinggikan dengan tanah urug.',
    tipe: 'luas',
    params: [{ key: 'tebal_urug', label: 'Tebal urugan', satuan: 'm', awal: 0.3, langkah: 0.05 }],
    turunan: [{ kunci: 'urug', label: 'Urugan tanah peninggian', satuan: 'm³', teks: 'luas × tebal', rumus: (g, p) => g.luas * p.tebal_urug, cari: [['urug', 'tanah'], ['urugan']] }],
  },

  // ---------------- Plafon ----------------
  {
    key: 'plafon_gypsum',
    kategori: 'plafon',
    label: 'Plafon gypsum',
    deskripsi: 'Klik sudut ruangan. List dari keliling.',
    tipe: 'luas',
    params: [{ key: 'pengurang', label: 'Pengurang (void)', satuan: 'm²', awal: 0, langkah: 0.1 }],
    turunan: [
      { kunci: 'plafon', label: 'Plafon gypsum + rangka', satuan: 'm²', teks: 'luas − pengurang', rumus: (g, p) => Math.max(0, g.luas - p.pengurang), cari: [['plafon', 'gypsum'], ['plafond', 'gypsum'], ['gypsum']] },
      { kunci: 'list', label: 'List plafon', satuan: 'm', teks: 'keliling', rumus: (g) => g.keliling, cari: [['list', 'plafon'], ['list', 'plafond'], ['list', 'gypsum']] },
      { kunci: 'cat', label: 'Cat plafon', satuan: 'm²', teks: 'luas − pengurang', rumus: (g, p) => Math.max(0, g.luas - p.pengurang), cari: [['cat', 'plafon'], ['cat', 'plafond'], ['pengecatan', 'plafon']] },
    ],
  },
  {
    key: 'plafon_grc',
    kategori: 'plafon',
    label: 'Plafon GRC / kalsiboard',
    deskripsi: 'Klik sudut area plafon (teras, luar).',
    tipe: 'luas',
    params: [],
    turunan: [
      { kunci: 'plafon', label: 'Plafon GRC + rangka', satuan: 'm²', teks: 'luas', rumus: (g) => g.luas, cari: [['plafon', 'grc'], ['plafon', 'kalsi'], ['grc']] },
      { kunci: 'list', label: 'List plafon', satuan: 'm', teks: 'keliling', rumus: (g) => g.keliling, cari: [['list', 'plafon']] },
    ],
  },

  {
    key: 'plafon_pvc',
    kategori: 'plafon',
    dasar: 'plafon_gypsum',
    label: 'Plafon PVC',
    deskripsi: 'Klik sudut ruangan. Panel PVC + rangka hollow, list dari keliling.',
    tipe: 'luas',
    params: [{ key: 'pengurang', label: 'Pengurang (void)', satuan: 'm²', awal: 0, langkah: 0.1 }],
    turunan: [
      { kunci: 'plafon', label: 'Plafon PVC', satuan: 'm²', teks: 'luas − pengurang', rumus: (g, p) => Math.max(0, g.luas - p.pengurang), cari: [['plafon', 'pvc'], ['plafond', 'pvc'], ['platon', 'pvc']] },
      { kunci: 'rangka', label: 'Rangka plafon hollow', satuan: 'm²', teks: 'luas − pengurang', rumus: (g, p) => Math.max(0, g.luas - p.pengurang), cari: [['rangka', 'plafon', 'hollow'], ['rangka', 'hollow']] },
      { kunci: 'list', label: 'List PVC', satuan: 'm', teks: 'keliling', rumus: (g) => g.keliling, cari: [['list', 'pvc'], ['list', 'plafon']] },
    ],
  },

  // ---------------- Atap ----------------
  {
    key: 'atap_genteng',
    kategori: 'atap',
    label: 'Atap genteng + baja ringan',
    deskripsi: 'Klik sudut DENAH atap (proyeksi). Luas miring dihitung dari kemiringan.',
    tipe: 'luas',
    params: [
      { key: 'kemiringan', label: 'Kemiringan', satuan: '°', awal: 30, langkah: 5 },
      { key: 'overstek', label: 'Overstek', satuan: 'm', awal: 0.6, langkah: 0.1 },
      { key: 'panjang_nok', label: 'Panjang nok/bubungan', satuan: 'm', awal: 0, langkah: 0.5, bantuan: 'Ukur di denah atap atau isi manual' },
    ],
    turunan: [
      { kunci: 'rangka', label: 'Rangka atap baja ringan', satuan: 'm²', teks: '(luas + keliling × overstek) ÷ cos(kemiringan)', rumus: (g, p) => (g.luas + g.keliling * p.overstek) / sudut(p.kemiringan), cari: [['rangka', 'baja', 'ringan'], ['baja', 'ringan']] },
      { kunci: 'penutup', label: 'Penutup atap genteng', satuan: 'm²', teks: 'sama dengan rangka', rumus: (g, p) => (g.luas + g.keliling * p.overstek) / sudut(p.kemiringan), cari: [['genteng'], ['penutup', 'atap']] },
      { kunci: 'nok', label: 'Bubungan / nok', satuan: 'm', teks: 'panjang nok', rumus: (_g, p) => p.panjang_nok, cari: [['bubungan'], ['nok']] },
      { kunci: 'lisplang', label: 'Lisplang', satuan: 'm', teks: 'keliling + 8 × overstek', rumus: (g, p) => g.keliling + 8 * p.overstek, cari: [['lisplang']] },
    ],
  },
  {
    key: 'talang',
    kategori: 'atap',
    label: 'Talang',
    deskripsi: 'Telusuri jalur talang.',
    tipe: 'panjang',
    params: [],
    turunan: [{ kunci: 'talang', label: 'Talang', satuan: 'm', teks: 'panjang', rumus: (g) => g.panjang, cari: [['talang']] }],
  },
  {
    key: 'kanopi',
    kategori: 'atap',
    label: 'Kanopi / atap datar',
    deskripsi: 'Klik sudut kanopi (alderon, polycarbonate, spandek).',
    tipe: 'luas',
    params: [{ key: 'kemiringan', label: 'Kemiringan', satuan: '°', awal: 5, langkah: 1 }],
    turunan: [{ kunci: 'kanopi', label: 'Kanopi', satuan: 'm²', teks: 'luas ÷ cos(kemiringan)', rumus: (g, p) => g.luas / sudut(p.kemiringan), cari: [['kanopi'], ['spandek'], ['alderon'], ['polycarbonate']] }],
  },

  {
    key: 'atap_upvc',
    kategori: 'atap',
    dasar: 'atap_genteng',
    label: 'Atap uPVC + baja ringan',
    deskripsi: 'Klik sudut DENAH atap (proyeksi). Lembaran uPVC di atas rangka baja ringan.',
    tipe: 'luas',
    params: [
      { key: 'kemiringan', label: 'Kemiringan', satuan: '°', awal: 20, langkah: 5 },
      { key: 'overstek', label: 'Overstek', satuan: 'm', awal: 0.6, langkah: 0.1 },
      { key: 'panjang_nok', label: 'Panjang nok/bubungan', satuan: 'm', awal: 0, langkah: 0.5 },
    ],
    turunan: [
      { kunci: 'rangka', label: 'Rangka atap baja ringan', satuan: 'm²', teks: '(luas + keliling × overstek) ÷ cos(kemiringan)', rumus: (g, p) => (g.luas + g.keliling * p.overstek) / sudut(p.kemiringan), cari: [['rangka', 'baja', 'ringan'], ['baja', 'ringan']] },
      { kunci: 'penutup', label: 'Penutup atap uPVC', satuan: 'm²', teks: 'sama dengan rangka', rumus: (g, p) => (g.luas + g.keliling * p.overstek) / sudut(p.kemiringan), cari: [['atap', 'upvc'], ['upvc']] },
      { kunci: 'nok', label: 'Nok uPVC', satuan: 'm', teks: 'panjang nok', rumus: (_g, p) => p.panjang_nok, cari: [['nok', 'upvc'], ['bubung'], ['nok']] },
      { kunci: 'lisplang', label: 'Lisplang', satuan: 'm', teks: 'keliling + 8 × overstek', rumus: (g, p) => g.keliling + 8 * p.overstek, cari: [['lisplang']] },
    ],
  },
  {
    key: 'atap_kayu',
    kategori: 'atap',
    dasar: 'atap_genteng',
    label: 'Atap kuda-kuda kayu + genteng',
    deskripsi: 'Klik sudut DENAH atap. Kuda-kuda, gording, usuk & reng kayu; genteng di atasnya.',
    tipe: 'luas',
    params: [
      { key: 'kemiringan', label: 'Kemiringan', satuan: '°', awal: 30, langkah: 5 },
      { key: 'overstek', label: 'Overstek', satuan: 'm', awal: 0.6, langkah: 0.1 },
      { key: 'panjang_nok', label: 'Panjang nok/bubungan', satuan: 'm', awal: 0, langkah: 0.5 },
      { key: 'jarak_kuda', label: 'Jarak antar kuda-kuda', satuan: 'm', awal: 3, langkah: 0.5 },
      { key: 'kayu_kuda', label: 'Volume kayu per kuda-kuda', satuan: 'm³', awal: 0.2, langkah: 0.02, bantuan: 'Bentang ±6 m ≈ 0,2 m³ (balok 8/12)' },
    ],
    turunan: [
      { kunci: 'kuda', label: 'Kuda-kuda kayu', satuan: 'm³', teks: '(⌈panjang bangunan ÷ jarak⌉ + 1) × kayu per kuda-kuda; panjang ≈ keliling ÷ 4', rumus: (g, p) => (Math.ceil(g.keliling / 4 / Math.max(0.5, p.jarak_kuda)) + 1) * p.kayu_kuda, cari: [['kuda-kuda', 'konvensional'], ['kuda-kuda', 'kayu'], ['kuda-kuda']] },
      { kunci: 'rangka', label: 'Gording, usuk & reng kayu', satuan: 'm²', teks: '(luas + keliling × overstek) ÷ cos(kemiringan)', rumus: (g, p) => (g.luas + g.keliling * p.overstek) / sudut(p.kemiringan), cari: [['rangka', 'atap', 'genteng', 'kayu'], ['rangka', 'atap', 'kayu']] },
      { kunci: 'penutup', label: 'Penutup atap genteng', satuan: 'm²', teks: 'sama dengan rangka', rumus: (g, p) => (g.luas + g.keliling * p.overstek) / sudut(p.kemiringan), cari: [['genteng'], ['penutup', 'atap']] },
      { kunci: 'nok', label: 'Bubungan / nok', satuan: 'm', teks: 'panjang nok', rumus: (_g, p) => p.panjang_nok, cari: [['bubung', 'genteng'], ['nok']] },
      { kunci: 'lisplang', label: 'Lisplang', satuan: 'm', teks: 'keliling + 8 × overstek', rumus: (g, p) => g.keliling + 8 * p.overstek, cari: [['lisplang']] },
      { kunci: 'cat', label: 'Pengawet / cat kayu ekspos', satuan: 'm²', teks: 'keliling × overstek', rumus: (g, p) => g.keliling * p.overstek, cari: [['cat', 'kayu'], ['pengawet']] },
    ],
  },

  // ---------------- Pintu ----------------
  {
    key: 'pintu',
    kategori: 'pintu',
    label: 'Pintu (kusen + daun)',
    deskripsi: 'Klik tiap pintu bertipe sama.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_pintu', label: 'Lebar', satuan: 'm', awal: 0.9, langkah: 0.05 },
      { key: 'tinggi_pintu', label: 'Tinggi', satuan: 'm', awal: 2.1, langkah: 0.05 },
      { key: 'daun', label: 'Daun per pintu', satuan: 'daun', awal: 1, langkah: 1 },
    ],
    turunan: [
      { kunci: 'kusen', label: 'Kusen pintu', satuan: 'm', teks: 'n × (2 × tinggi + lebar)', rumus: (g, p) => g.n * (2 * p.tinggi_pintu + p.lebar_pintu), cari: [['kusen', 'pintu'], ['kusen']] },
      { kunci: 'daun', label: 'Daun pintu', satuan: 'bh', teks: 'n × daun', rumus: (g, p) => g.n * p.daun, cari: [['daun', 'pintu'], ['pintu', 'panel'], ['pintu']] },
      { kunci: 'kunci', label: 'Kunci + engsel', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['kunci', 'pintu'], ['kunci', 'tanam'], ['engsel']] },
      { kunci: 'cat', label: 'Cat/plitur kusen & daun', satuan: 'm²', teks: 'n × lebar × tinggi × 2', rumus: (g, p) => g.n * p.lebar_pintu * p.tinggi_pintu * 2, cari: [['cat', 'kayu'], ['plitur'], ['melamin']] },
    ],
  },

  {
    key: 'pintu_kayu',
    kategori: 'pintu',
    dasar: 'pintu',
    label: 'Pintu kayu panel',
    deskripsi: 'Klik tiap pintu kayu bertipe sama.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_pintu', label: 'Lebar', satuan: 'm', awal: 0.9, langkah: 0.05 },
      { key: 'tinggi_pintu', label: 'Tinggi', satuan: 'm', awal: 2.1, langkah: 0.05 },
      { key: 'daun', label: 'Daun per pintu', satuan: 'daun', awal: 1, langkah: 1 },
    ],
    turunan: [
      { kunci: 'kusen', label: 'Kusen kayu', satuan: 'm', teks: 'n × (2 × tinggi + lebar)', rumus: (g, p) => g.n * (2 * p.tinggi_pintu + p.lebar_pintu), cari: [['kusen', 'kayu'], ['kusen', 'pintu']] },
      { kunci: 'daun', label: 'Daun pintu panel kayu', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_pintu * p.tinggi_pintu, cari: [['daun', 'pintu', 'panel'], ['daun', 'pintu']] },
      { kunci: 'kunci', label: 'Kunci tanam', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['kunci', 'tanam', 'silinder'], ['kunci', 'tanam']] },
      { kunci: 'engsel', label: 'Engsel pintu', satuan: 'bh', teks: 'n × daun × 3', rumus: (g, p) => g.n * p.daun * 3, cari: [['engsel', 'pintu']] },
      { kunci: 'cat', label: 'Cat / plitur kayu', satuan: 'm²', teks: 'n × lebar × tinggi × 2', rumus: (g, p) => g.n * p.lebar_pintu * p.tinggi_pintu * 2, cari: [['cat', 'kayu'], ['plitur']] },
    ],
  },
  {
    key: 'pintu_aluminium_kaca',
    kategori: 'pintu',
    dasar: 'pintu',
    label: 'Pintu aluminium kaca',
    deskripsi: 'Klik tiap pintu aluminium kaca (toko, kantor, teras).',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_pintu', label: 'Lebar', satuan: 'm', awal: 0.9, langkah: 0.05 },
      { key: 'tinggi_pintu', label: 'Tinggi', satuan: 'm', awal: 2.15, langkah: 0.05 },
      { key: 'daun', label: 'Daun per pintu', satuan: 'daun', awal: 1, langkah: 1 },
    ],
    turunan: [
      { kunci: 'kusen', label: 'Kusen aluminium', satuan: 'm', teks: 'n × (2 × tinggi + lebar)', rumus: (g, p) => g.n * (2 * p.tinggi_pintu + p.lebar_pintu), cari: [['kusen', 'aluminium']] },
      { kunci: 'daun', label: 'Daun pintu kaca rangka aluminium', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_pintu * p.tinggi_pintu, cari: [['pintu', 'kaca', 'aluminium'], ['pintu', 'aluminium']] },
      { kunci: 'kunci', label: 'Kunci / handle pintu', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['kunci', 'tanam', 'silinder'], ['kunci', 'tanam']] },
      { kunci: 'engsel', label: 'Engsel / floor hinge', satuan: 'bh', teks: 'n × daun', rumus: (g, p) => g.n * p.daun, cari: [['floor', 'hinge'], ['engsel', 'tanam'], ['engsel']] },
    ],
  },
  {
    key: 'pintu_pvc_km',
    kategori: 'pintu',
    dasar: 'pintu',
    label: 'Pintu PVC kamar mandi',
    deskripsi: 'Klik tiap pintu kamar mandi PVC.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_pintu', label: 'Lebar', satuan: 'm', awal: 0.7, langkah: 0.05 },
      { key: 'tinggi_pintu', label: 'Tinggi', satuan: 'm', awal: 2.0, langkah: 0.05 },
      { key: 'daun', label: 'Daun per pintu', satuan: 'daun', awal: 1, langkah: 1 },
    ],
    turunan: [
      { kunci: 'pintu', label: 'Pintu PVC + kusen', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['pintu', 'upvc', '70'], ['pintu', 'upvc'], ['pintu', 'pvc']] },
      { kunci: 'kunci', label: 'Kunci kamar mandi', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['kunci', 'kamar', 'mandi'], ['kunci', 'tanam']] },
    ],
  },

  // ---------------- Jendela ----------------
  {
    key: 'jendela',
    kategori: 'jendela',
    label: 'Jendela (kusen + kaca)',
    deskripsi: 'Klik tiap jendela bertipe sama.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_jendela', label: 'Lebar', satuan: 'm', awal: 1.2, langkah: 0.05 },
      { key: 'tinggi_jendela', label: 'Tinggi', satuan: 'm', awal: 1.2, langkah: 0.05 },
    ],
    turunan: [
      { kunci: 'kusen', label: 'Kusen jendela', satuan: 'm', teks: 'n × 2(lebar + tinggi)', rumus: (g, p) => g.n * 2 * (p.lebar_jendela + p.tinggi_jendela), cari: [['kusen', 'jendela'], ['kusen', 'aluminium'], ['kusen']] },
      { kunci: 'kaca', label: 'Kaca', satuan: 'm²', teks: 'n × lebar × tinggi × 0,85', rumus: (g, p) => g.n * p.lebar_jendela * p.tinggi_jendela * 0.85, cari: [['kaca']] },
      { kunci: 'aksesoris', label: 'Aksesoris jendela', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['aksesoris', 'jendela'], ['engsel', 'jendela'], ['grendel']] },
    ],
  },
  {
    key: 'boven',
    kategori: 'jendela',
    label: 'Bouvenlight / ventilasi',
    deskripsi: 'Klik tiap bouvenlight.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_bv', label: 'Lebar', satuan: 'm', awal: 0.9, langkah: 0.05 },
      { key: 'tinggi_bv', label: 'Tinggi', satuan: 'm', awal: 0.4, langkah: 0.05 },
    ],
    turunan: [
      { kunci: 'kusen', label: 'Kusen bouvenlight', satuan: 'm', teks: 'n × 2(lebar + tinggi)', rumus: (g, p) => g.n * 2 * (p.lebar_bv + p.tinggi_bv), cari: [['kusen']] },
      { kunci: 'kaca', label: 'Kaca bouvenlight', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_bv * p.tinggi_bv, cari: [['kaca']] },
    ],
  },

  {
    key: 'jendela_kayu',
    kategori: 'jendela',
    dasar: 'jendela',
    label: 'Jendela kayu (daun kaca)',
    deskripsi: 'Kusen & daun kayu berkaca, engsel kupu-kupu.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_jendela', label: 'Lebar', satuan: 'm', awal: 1.2, langkah: 0.05 },
      { key: 'tinggi_jendela', label: 'Tinggi', satuan: 'm', awal: 1.2, langkah: 0.05 },
      { key: 'daun', label: 'Daun per jendela', satuan: 'daun', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'kusen', label: 'Kusen kayu', satuan: 'm', teks: 'n × 2(lebar + tinggi)', rumus: (g, p) => g.n * 2 * (p.lebar_jendela + p.tinggi_jendela), cari: [['kusen', 'kayu'], ['kusen', 'jendela']] },
      { kunci: 'daun', label: 'Daun jendela kaca kayu', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_jendela * p.tinggi_jendela, cari: [['jendela', 'kaca', 'kayu'], ['pintu', 'jendela', 'kaca']] },
      { kunci: 'kaca', label: 'Kaca polos 5 mm', satuan: 'm²', teks: 'n × lebar × tinggi × 0,75', rumus: (g, p) => g.n * p.lebar_jendela * p.tinggi_jendela * 0.75, cari: [['kaca', 'polos', '5 mm'], ['kaca', 'polos']] },
      { kunci: 'engsel', label: 'Engsel kupu-kupu', satuan: 'bh', teks: 'n × daun × 2', rumus: (g, p) => g.n * p.daun * 2, cari: [['engsel', 'kupu'], ['engsel', 'jendela']] },
      { kunci: 'aksesoris', label: 'Hak angin + grendel', satuan: 'bh', teks: 'n × daun', rumus: (g, p) => g.n * p.daun, cari: [['engsel', 'angin'], ['grendel']] },
      { kunci: 'cat', label: 'Cat / plitur kayu', satuan: 'm²', teks: 'n × 2(lebar + tinggi) × 0,25', rumus: (g, p) => g.n * 2 * (p.lebar_jendela + p.tinggi_jendela) * 0.25, cari: [['cat', 'kayu'], ['plitur']] },
    ],
  },
  {
    key: 'jendela_aluminium',
    kategori: 'jendela',
    dasar: 'jendela',
    label: 'Jendela aluminium (casement)',
    deskripsi: 'Kusen & daun aluminium, buka samping/atas.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_jendela', label: 'Lebar', satuan: 'm', awal: 1.2, langkah: 0.05 },
      { key: 'tinggi_jendela', label: 'Tinggi', satuan: 'm', awal: 1.2, langkah: 0.05 },
      { key: 'daun', label: 'Daun per jendela', satuan: 'daun', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'jendela', label: 'Jendela kaca rangka aluminium', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_jendela * p.tinggi_jendela, cari: [['jendela', 'kaca', 'aluminium'], ['jendela', 'aluminium']] },
      { kunci: 'kusen', label: 'Kusen aluminium', satuan: 'm', teks: 'n × 2(lebar + tinggi)', rumus: (g, p) => g.n * 2 * (p.lebar_jendela + p.tinggi_jendela), cari: [['kusen', 'aluminium']] },
      { kunci: 'aksesoris', label: 'Handle + engsel jendela', satuan: 'bh', teks: 'n × daun', rumus: (g, p) => g.n * p.daun, cari: [['handle', 'jendela'], ['engsel', 'jendela']] },
    ],
  },
  {
    key: 'jendela_geser',
    kategori: 'jendela',
    dasar: 'jendela',
    label: 'Jendela geser aluminium (sliding)',
    deskripsi: 'Dua daun geser di rel, kusen aluminium.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_jendela', label: 'Lebar', satuan: 'm', awal: 1.5, langkah: 0.05 },
      { key: 'tinggi_jendela', label: 'Tinggi', satuan: 'm', awal: 1.2, langkah: 0.05 },
      { key: 'daun', label: 'Daun per jendela', satuan: 'daun', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'jendela', label: 'Jendela kaca rangka aluminium', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_jendela * p.tinggi_jendela, cari: [['jendela', 'kaca', 'aluminium'], ['jendela', 'aluminium']] },
      { kunci: 'kusen', label: 'Kusen aluminium + rel', satuan: 'm', teks: 'n × 2(lebar + tinggi)', rumus: (g, p) => g.n * 2 * (p.lebar_jendela + p.tinggi_jendela), cari: [['kusen', 'aluminium']] },
      { kunci: 'kunci', label: 'Kunci geser', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['kunci', 'slot'], ['grendel']] },
    ],
  },
  {
    key: 'jendela_upvc',
    kategori: 'jendela',
    dasar: 'jendela',
    label: 'Jendela uPVC',
    deskripsi: 'Jendela kaca uPVC lengkap kusen & aksesoris.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_jendela', label: 'Lebar', satuan: 'm', awal: 1.15, langkah: 0.05 },
      { key: 'tinggi_jendela', label: 'Tinggi', satuan: 'm', awal: 1.3, langkah: 0.05 },
      { key: 'daun', label: 'Daun per jendela', satuan: 'daun', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'jendela', label: 'Jendela kaca uPVC', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['jendela', 'upvc', '2 daun'], ['jendela', 'upvc']] },
    ],
  },
  {
    key: 'jendela_nako',
    kategori: 'jendela',
    dasar: 'jendela',
    label: 'Jendela nako',
    deskripsi: 'Kaca nako bilah dengan rangka aluminium.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_jendela', label: 'Lebar', satuan: 'm', awal: 0.6, langkah: 0.05 },
      { key: 'tinggi_jendela', label: 'Tinggi', satuan: 'm', awal: 1.2, langkah: 0.05 },
      { key: 'daun', label: 'Daun per jendela', satuan: 'daun', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'jendela', label: 'Jendela nako aluminium', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_jendela * p.tinggi_jendela, cari: [['nako', 'aluminium'], ['nako']] },
      { kunci: 'kusen', label: 'Kusen', satuan: 'm', teks: 'n × 2(lebar + tinggi)', rumus: (g, p) => g.n * 2 * (p.lebar_jendela + p.tinggi_jendela), cari: [['kusen', 'aluminium'], ['kusen']] },
    ],
  },
  {
    key: 'jendela_mati',
    kategori: 'jendela',
    dasar: 'jendela',
    label: 'Jendela kaca mati (fixed)',
    deskripsi: 'Kaca tidak bisa dibuka, kusen aluminium.',
    tipe: 'jumlah',
    params: [
      { key: 'lebar_jendela', label: 'Lebar', satuan: 'm', awal: 1.0, langkah: 0.05 },
      { key: 'tinggi_jendela', label: 'Tinggi', satuan: 'm', awal: 1.5, langkah: 0.05 },
      { key: 'daun', label: 'Daun per jendela', satuan: 'daun', awal: 2, langkah: 1 },
    ],
    turunan: [
      { kunci: 'kusen', label: 'Kusen aluminium', satuan: 'm', teks: 'n × 2(lebar + tinggi)', rumus: (g, p) => g.n * 2 * (p.lebar_jendela + p.tinggi_jendela), cari: [['kusen', 'aluminium']] },
      { kunci: 'kaca', label: 'Kaca polos 5 mm', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar_jendela * p.tinggi_jendela, cari: [['kaca', 'polos', '5 mm'], ['kaca', 'polos']] },
    ],
  },

  // ---------------- Plumbing ----------------
  {
    key: 'pipa_air_bersih',
    kategori: 'plumbing',
    label: 'Pipa air bersih',
    deskripsi: 'Telusuri jalur pipa PVC/PPR. Ditambah faktor fitting.',
    tipe: 'panjang',
    params: [
      { key: 'naik_turun', label: 'Naik/turun dinding', satuan: 'm', awal: 0, langkah: 0.5 },
      { key: 'faktor', label: 'Tambahan fitting', satuan: '%', awal: 10, langkah: 5 },
    ],
    turunan: [{ kunci: 'pipa', label: 'Instalasi pipa air bersih', satuan: 'm', teks: '(p + naik/turun) × (1 + fitting%)', rumus: (g, p) => (g.panjang + p.naik_turun) * (1 + p.faktor / 100), cari: [['pipa', 'air', 'bersih'], ['pipa', 'ppr'], ['pipa', 'pvc']] }],
  },
  {
    key: 'pipa_air_kotor',
    kategori: 'plumbing',
    label: 'Pipa air kotor / bekas',
    deskripsi: 'Telusuri jalur pipa pembuangan.',
    tipe: 'panjang',
    params: [{ key: 'faktor', label: 'Tambahan fitting', satuan: '%', awal: 10, langkah: 5 }],
    turunan: [{ kunci: 'pipa', label: 'Instalasi pipa air kotor', satuan: 'm', teks: 'p × (1 + fitting%)', rumus: (g, p) => g.panjang * (1 + p.faktor / 100), cari: [['pipa', 'air', 'kotor'], ['pipa', 'pembuangan'], ['pipa', 'pvc']] }],
  },
  {
    key: 'titik_air',
    kategori: 'plumbing',
    label: 'Titik kran / air bersih',
    deskripsi: 'Klik tiap titik kran.',
    tipe: 'jumlah',
    params: [],
    turunan: [
      { kunci: 'titik', label: 'Titik instalasi air bersih', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['titik', 'air', 'bersih'], ['titik', 'kran']] },
      { kunci: 'kran', label: 'Kran air', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['kran'], ['keran']] },
    ],
  },
  {
    key: 'sanitair',
    kategori: 'plumbing',
    label: 'Sanitair (closet, wastafel, floor drain)',
    deskripsi: 'Klik tiap unit sanitair bertipe sama.',
    tipe: 'jumlah',
    params: [],
    turunan: [{ kunci: 'unit', label: 'Unit sanitair', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['closet'], ['kloset'], ['wastafel'], ['floor', 'drain']] }],
  },
  {
    key: 'septictank',
    kategori: 'plumbing',
    label: 'Septictank / sumur resapan',
    deskripsi: 'Klik lokasi septictank.',
    tipe: 'jumlah',
    params: [],
    turunan: [{ kunci: 'unit', label: 'Septictank', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['septic'], ['septictank'], ['sumur', 'resapan']] }],
  },

  // ---------------- Elektrikal ----------------
  {
    key: 'titik_lampu',
    kategori: 'elektrikal',
    label: 'Titik lampu',
    deskripsi: 'Klik tiap titik lampu.',
    tipe: 'jumlah',
    params: [],
    turunan: [
      { kunci: 'instalasi', label: 'Instalasi titik lampu', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['titik', 'lampu'], ['instalasi', 'lampu']] },
      { kunci: 'armatur', label: 'Armatur / lampu', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['lampu', 'led'], ['downlight'], ['armatur']] },
    ],
  },
  {
    key: 'stop_kontak',
    kategori: 'elektrikal',
    label: 'Stop kontak',
    deskripsi: 'Klik tiap stop kontak.',
    tipe: 'jumlah',
    params: [],
    turunan: [{ kunci: 'titik', label: 'Titik stop kontak', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['stop', 'kontak'], ['stopkontak']] }],
  },
  {
    key: 'saklar',
    kategori: 'elektrikal',
    label: 'Saklar',
    deskripsi: 'Klik tiap saklar.',
    tipe: 'jumlah',
    params: [],
    turunan: [{ kunci: 'titik', label: 'Titik saklar', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['saklar']] }],
  },
  {
    key: 'jalur_kabel',
    kategori: 'elektrikal',
    label: 'Jalur kabel / konduit',
    deskripsi: 'Telusuri jalur kabel utama (panel → ruang).',
    tipe: 'panjang',
    params: [{ key: 'faktor', label: 'Tambahan lekukan', satuan: '%', awal: 15, langkah: 5 }],
    turunan: [{ kunci: 'kabel', label: 'Kabel + pipa konduit', satuan: 'm', teks: 'p × (1 + tambahan%)', rumus: (g, p) => g.panjang * (1 + p.faktor / 100), cari: [['kabel'], ['konduit']] }],
  },
  {
    key: 'panel_listrik',
    kategori: 'elektrikal',
    label: 'Panel / MCB box',
    deskripsi: 'Klik lokasi panel.',
    tipe: 'jumlah',
    params: [],
    turunan: [{ kunci: 'panel', label: 'Panel listrik', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['panel', 'listrik'], ['mcb'], ['panel']] }],
  },

  // ---------------- Mekanikal ----------------
  {
    key: 'ac_split',
    kategori: 'mekanikal',
    label: 'AC split',
    deskripsi: 'Klik tiap unit indoor.',
    tipe: 'jumlah',
    params: [{ key: 'pipa_per_unit', label: 'Pipa per unit', satuan: 'm', awal: 5, langkah: 1 }],
    turunan: [
      { kunci: 'unit', label: 'Pemasangan AC split', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['ac', 'split'], ['pemasangan', 'ac']] },
      { kunci: 'pipa', label: 'Instalasi pipa AC', satuan: 'm', teks: 'n × pipa per unit', rumus: (g, p) => g.n * p.pipa_per_unit, cari: [['pipa', 'ac'], ['instalasi', 'ac']] },
    ],
  },
  {
    key: 'exhaust',
    kategori: 'mekanikal',
    label: 'Exhaust fan',
    deskripsi: 'Klik tiap exhaust fan.',
    tipe: 'jumlah',
    params: [],
    turunan: [{ kunci: 'unit', label: 'Exhaust fan', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['exhaust']] }],
  },
  {
    key: 'pompa',
    kategori: 'mekanikal',
    label: 'Pompa air / toren',
    deskripsi: 'Klik lokasi pompa atau toren.',
    tipe: 'jumlah',
    params: [],
    turunan: [{ kunci: 'unit', label: 'Pompa / tandon air', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['pompa'], ['toren'], ['tandon']] }],
  },

  // ---------------- Finishing ----------------
  {
    key: 'cat_ulang',
    kategori: 'finishing',
    label: 'Cat ulang dinding (renovasi)',
    deskripsi: 'Telusuri dinding yang dicat ulang saja.',
    tipe: 'dinding',
    params: [
      { key: 'tinggi', label: 'Tinggi', satuan: 'm', awal: 3, langkah: 0.1 },
      { key: 'pengurang', label: 'Bukaan', satuan: 'm²', awal: 0, langkah: 0.1 },
      { key: 'sisi', label: 'Sisi dicat', satuan: 'sisi', awal: 1, langkah: 1 },
    ],
    turunan: [
      { kunci: 'kerok', label: 'Kerok cat lama', satuan: 'm²', teks: '(p × tinggi − bukaan) × sisi', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * p.sisi, cari: [['kerok'], ['bongkar', 'cat']] },
      { kunci: 'cat', label: 'Cat dinding', satuan: 'm²', teks: '(p × tinggi − bukaan) × sisi', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang) * p.sisi, cari: [['cat', 'dinding'], ['pengecatan', 'dinding'], ['cat', 'tembok']] },
    ],
  },
  {
    key: 'cat_plafon',
    kategori: 'finishing',
    dasar: 'plafon_gypsum',
    label: 'Cat finishing plafon',
    deskripsi: 'Klik sudut plafon yang dicat (baru maupun cat ulang).',
    tipe: 'luas',
    params: [
      { key: 'pengurang', label: 'Pengurang (void, downlight)', satuan: 'm²', awal: 0, langkah: 0.1 },
      { key: 'eksterior', label: 'Plafon luar/teras (1 = ya)', satuan: '', awal: 0, langkah: 1 },
    ],
    turunan: [
      { kunci: 'plamir', label: 'Plamir & amplas', satuan: 'm²', teks: 'luas − pengurang', rumus: (g, p) => Math.max(0, g.luas - p.pengurang), cari: [['plamir', 'plafon'], ['plamir']] },
      { kunci: 'cat', label: 'Cat plafon (1 dasar + 2 penutup)', satuan: 'm²', teks: 'luas − pengurang', rumus: (g, p) => Math.max(0, g.luas - p.pengurang), cari: [['pengecatan', 'plafon', 'interior'], ['cat', 'plafon'], ['pengecatan', 'plafon']] },
    ],
  },
  {
    key: 'waterproofing',
    kategori: 'finishing',
    label: 'Waterproofing (KM, dak)',
    deskripsi: 'Klik sudut bidang. Naik dinding dari keliling.',
    tipe: 'luas',
    params: [{ key: 'naik', label: 'Naik dinding', satuan: 'm', awal: 0.3, langkah: 0.05 }],
    turunan: [{ kunci: 'wp', label: 'Waterproofing', satuan: 'm²', teks: 'luas + keliling × naik', rumus: (g, p) => g.luas + g.keliling * p.naik, cari: [['waterproof'], ['pelapis', 'kedap']] }],
  },
  {
    key: 'keramik_dinding',
    kategori: 'finishing',
    label: 'Keramik dinding (KM/dapur)',
    deskripsi: 'Telusuri dinding yang dilapis keramik.',
    tipe: 'dinding',
    params: [
      { key: 'tinggi', label: 'Tinggi lapisan', satuan: 'm', awal: 1.8, langkah: 0.1 },
      { key: 'pengurang', label: 'Bukaan', satuan: 'm²', awal: 0, langkah: 0.1 },
    ],
    turunan: [{ kunci: 'keramik', label: 'Keramik dinding', satuan: 'm²', teks: 'p × tinggi − bukaan', rumus: (g, p) => Math.max(0, g.panjang * p.tinggi - p.pengurang), cari: [['keramik', 'dinding']] }],
  },
  // ---------------- Pagar ----------------
  {
    key: 'pagar_tembok',
    kategori: 'pagar',
    label: 'Pagar tembok bata',
    deskripsi: 'Telusuri as pagar. Pondasi batu kali, sloof, bata dua sisi plester-aci-cat, kolom praktis tiap jarak.',
    tipe: 'panjang',
    params: [
      { key: 'tinggi', label: 'Tinggi pagar', satuan: 'm', awal: 1.8, langkah: 0.1 },
      { key: 'jarak_kolom', label: 'Jarak kolom praktis', satuan: 'm', awal: 3, langkah: 0.5 },
      { key: 'lebar_pondasi', label: 'Lebar pondasi rata-rata', satuan: 'm', awal: 0.4, langkah: 0.05 },
      { key: 'tinggi_pondasi', label: 'Tinggi pondasi', satuan: 'm', awal: 0.6, langkah: 0.05 },
    ],
    turunan: [
      { kunci: 'galian', label: 'Galian tanah pondasi pagar', satuan: 'm³', teks: 'p × (lebar + 0,2) × (tinggi pondasi + 0,1)', rumus: (g, p) => g.panjang * (p.lebar_pondasi + 0.2) * (p.tinggi_pondasi + 0.1), cari: [['galian', 'tanah', 'pondasi'], ['galian', 'tanah']] },
      { kunci: 'pondasi', label: 'Pondasi batu kali pagar', satuan: 'm³', teks: 'p × lebar × tinggi pondasi', rumus: (g, p) => g.panjang * p.lebar_pondasi * p.tinggi_pondasi, cari: [['pondasi', 'batu', 'kali'], ['pasangan', 'batu', 'kali']] },
      { kunci: 'sloof', label: 'Sloof pagar 15/20', satuan: 'm³', teks: 'p × 0,15 × 0,2', rumus: (g) => g.panjang * 0.15 * 0.2, cari: [['sloof'], ['beton', 'sloof']] },
      { kunci: 'kolom', label: 'Kolom praktis pagar', satuan: 'm³', teks: '(p ÷ jarak + 1) × 0,15 × 0,15 × tinggi', rumus: (g, p) => (Math.ceil(g.panjang / Math.max(0.5, p.jarak_kolom)) + 1) * 0.15 * 0.15 * p.tinggi, cari: [['kolom', 'praktis'], ['kolom']] },
      { kunci: 'bata', label: 'Pasangan bata pagar', satuan: 'm²', teks: 'p × tinggi', rumus: (g, p) => g.panjang * p.tinggi, cari: [['pasangan', 'bata'], ['dinding', 'bata']] },
      { kunci: 'plester', label: 'Plester pagar 2 sisi', satuan: 'm²', teks: 'p × tinggi × 2', rumus: (g, p) => g.panjang * p.tinggi * 2, cari: [['plester'], ['plesteran']] },
      { kunci: 'aci', label: 'Acian pagar 2 sisi', satuan: 'm²', teks: 'p × tinggi × 2', rumus: (g, p) => g.panjang * p.tinggi * 2, cari: [['acian'], ['aci']] },
      { kunci: 'cat', label: 'Cat tembok luar pagar', satuan: 'm²', teks: 'p × tinggi × 2', rumus: (g, p) => g.panjang * p.tinggi * 2, cari: [['cat', 'tembok', 'luar'], ['cat', 'dinding', 'luar'], ['cat', 'tembok']] },
    ],
  },
  {
    key: 'pagar_besi',
    kategori: 'pagar',
    label: 'Pagar besi / hollow',
    deskripsi: 'Telusuri garis pagar besi di atas dinding rendah (atau langsung di tanah bila tinggi dinding 0).',
    tipe: 'panjang',
    params: [
      { key: 'tinggi', label: 'Tinggi besi', satuan: 'm', awal: 1.2, langkah: 0.1 },
      { key: 'tinggi_dinding', label: 'Dinding bawah', satuan: 'm', awal: 0.6, langkah: 0.1 },
    ],
    turunan: [
      { kunci: 'besi', label: 'Pagar besi hollow', satuan: 'm²', teks: 'p × tinggi besi', rumus: (g, p) => g.panjang * p.tinggi, cari: [['pagar', 'besi'], ['pagar', 'hollow'], ['rangka', 'hollow', 'galvanis', '20x40'], ['hollow']] },
      { kunci: 'cat_besi', label: 'Cat besi pagar 2 sisi', satuan: 'm²', teks: 'p × tinggi × 2', rumus: (g, p) => g.panjang * p.tinggi * 2, cari: [['cat', 'besi'], ['meni']] },
      { kunci: 'bata', label: 'Dinding bawah pagar', satuan: 'm²', teks: 'p × dinding bawah', rumus: (g, p) => g.panjang * p.tinggi_dinding, cari: [['pasangan', 'bata'], ['dinding', 'bata']] },
      { kunci: 'plester', label: 'Plester + aci dinding bawah 2 sisi', satuan: 'm²', teks: 'p × dinding bawah × 2', rumus: (g, p) => g.panjang * p.tinggi_dinding * 2, cari: [['plester'], ['plesteran']] },
    ],
  },
  {
    key: 'pagar_brc',
    kategori: 'pagar',
    label: 'Pagar BRC / panel',
    deskripsi: 'Telusuri garis pagar BRC galvanis atau panel beton pracetak.',
    tipe: 'panjang',
    params: [
      { key: 'tinggi', label: 'Tinggi panel', satuan: 'm', awal: 1.2, langkah: 0.1 },
      { key: 'jarak_tiang', label: 'Jarak tiang', satuan: 'm', awal: 2.4, langkah: 0.1 },
    ],
    turunan: [
      { kunci: 'brc', label: 'Pagar BRC', satuan: 'm²', teks: 'p × tinggi', rumus: (g, p) => g.panjang * p.tinggi, cari: [['pagar', 'brc'], ['brc'], ['panel', 'beton', 'pagar']] },
      { kunci: 'tiang', label: 'Tiang pagar', satuan: 'bh', teks: 'p ÷ jarak + 1', rumus: (g, p) => Math.ceil(g.panjang / Math.max(0.5, p.jarak_tiang)) + 1, cari: [['tiang', 'pagar']] },
    ],
  },
  {
    key: 'kolom_pagar',
    kategori: 'pagar',
    label: 'Kolom pagar (pilar)',
    deskripsi: 'Klik tiap pilar pagar. Ukuran & tinggi dari parameter.',
    tipe: 'jumlah',
    params: [
      { key: 'b', label: 'Sisi pilar', satuan: 'm', awal: 0.3, langkah: 0.05 },
      { key: 'tinggi', label: 'Tinggi pilar', satuan: 'm', awal: 2, langkah: 0.1 },
    ],
    turunan: [
      { kunci: 'beton', label: 'Beton kolom pilar', satuan: 'm³', teks: 'n × b² × tinggi', rumus: (g, p) => g.n * p.b * p.b * p.tinggi, cari: [['beton', 'kolom'], ['kolom']] },
      { kunci: 'plester', label: 'Plester + aci pilar', satuan: 'm²', teks: 'n × 4b × tinggi', rumus: (g, p) => g.n * 4 * p.b * p.tinggi, cari: [['plester'], ['plesteran']] },
    ],
  },
  {
    key: 'pintu_pagar',
    kategori: 'pagar',
    label: 'Pintu pagar / gerbang',
    deskripsi: 'Klik tiap pintu pagar. Lebar total (dua daun dihitung satu bukaan).',
    tipe: 'jumlah',
    params: [
      { key: 'lebar', label: 'Lebar bukaan', satuan: 'm', awal: 3, langkah: 0.1 },
      { key: 'tinggi', label: 'Tinggi', satuan: 'm', awal: 1.8, langkah: 0.1 },
    ],
    turunan: [
      { kunci: 'pintu', label: 'Pintu pagar besi', satuan: 'm²', teks: 'n × lebar × tinggi', rumus: (g, p) => g.n * p.lebar * p.tinggi, cari: [['pintu', 'pagar'], ['gerbang'], ['pagar', 'besi'], ['hollow']] },
      { kunci: 'cat', label: 'Cat besi pintu pagar 2 sisi', satuan: 'm²', teks: 'n × lebar × tinggi × 2', rumus: (g, p) => g.n * p.lebar * p.tinggi * 2, cari: [['cat', 'besi']] },
      { kunci: 'rel', label: 'Rel / engsel & kunci', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['rel', 'pintu'], ['engsel'], ['kunci']] },
    ],
  },

  // ---------------- Taman & lansekap ----------------
  {
    key: 'rumput',
    kategori: 'taman',
    label: 'Rumput',
    deskripsi: 'Klik sudut area rumput. Tanah humus ikut dihitung.',
    tipe: 'luas',
    params: [{ key: 'tebal_humus', label: 'Tebal tanah humus', satuan: 'm', awal: 0.1, langkah: 0.05 }],
    turunan: [
      { kunci: 'rumput', label: 'Penanaman rumput', satuan: 'm²', teks: 'luas', rumus: (g) => g.luas, cari: [['penanaman', 'rumput'], ['rumput']] },
      { kunci: 'humus', label: 'Urugan tanah humus', satuan: 'm³', teks: 'luas × tebal humus', rumus: (g, p) => g.luas * p.tebal_humus, cari: [['humus'], ['tanah', 'subur'], ['urug', 'tanah']] },
    ],
  },
  {
    key: 'paving',
    kategori: 'taman',
    label: 'Paving block / carport',
    deskripsi: 'Klik sudut area paving. Pasir alas & kanstin keliling opsional.',
    tipe: 'luas',
    params: [
      { key: 'tebal_pasir', label: 'Tebal pasir alas', satuan: 'm', awal: 0.05, langkah: 0.01 },
      { key: 'kanstin', label: 'Kanstin keliling (1 = ya)', satuan: '', awal: 0, langkah: 1 },
    ],
    turunan: [
      { kunci: 'paving', label: 'Pasang paving block', satuan: 'm²', teks: 'luas', rumus: (g) => g.luas, cari: [['paving', 'block', '6', 'cm', 'manual'], ['paving', 'block'], ['paving']] },
      { kunci: 'pasir', label: 'Pasir alas paving', satuan: 'm³', teks: 'luas × tebal pasir', rumus: (g, p) => g.luas * p.tebal_pasir, cari: [['urug', 'pasir'], ['pasir', 'urug']] },
      { kunci: 'kanstin', label: 'Kanstin keliling', satuan: 'm', teks: 'keliling × (kanstin ? 1 : 0)', rumus: (g, p) => (p.kanstin >= 1 ? g.keliling : 0), cari: [['kanstin', '10x20'], ['kanstin']] },
    ],
  },
  {
    key: 'batu_koral',
    kategori: 'taman',
    label: 'Batu koral / batu alam',
    deskripsi: 'Klik sudut area koral sikat, batu taman, atau batu alam.',
    tipe: 'luas',
    params: [],
    turunan: [{ kunci: 'koral', label: 'Batu koral / batu alam', satuan: 'm²', teks: 'luas', rumus: (g) => g.luas, cari: [['koral'], ['batu', 'alam'], ['batu', 'sikat']] }],
  },
  {
    key: 'kanstin',
    kategori: 'taman',
    label: 'Kanstin / topi-topi',
    deskripsi: 'Telusuri garis kanstin pembatas taman/jalan.',
    tipe: 'panjang',
    params: [],
    turunan: [{ kunci: 'kanstin', label: 'Pasang kanstin', satuan: 'm', teks: 'panjang', rumus: (g) => g.panjang, cari: [['kanstin', '10x20'], ['kanstin']] }],
  },
  {
    key: 'saluran',
    kategori: 'taman',
    label: 'Saluran / U-ditch',
    deskripsi: 'Telusuri saluran drainase halaman. Tutup grill opsional.',
    tipe: 'panjang',
    params: [{ key: 'tutup', label: 'Pakai tutup (1 = ya)', satuan: '', awal: 1, langkah: 1 }],
    turunan: [
      { kunci: 'saluran', label: 'Saluran U-ditch', satuan: 'm', teks: 'panjang', rumus: (g) => g.panjang, cari: [['u-ditch', '30x30'], ['u-ditch'], ['saluran']] },
      { kunci: 'tutup', label: 'Tutup / grill saluran', satuan: 'm', teks: 'panjang × (tutup ? 1 : 0)', rumus: (g, p) => (p.tutup >= 1 ? g.panjang : 0), cari: [['grill', 'saluran'], ['tutup', 'u-ditch']] },
    ],
  },
  {
    key: 'pohon',
    kategori: 'taman',
    label: 'Pohon / tanaman',
    deskripsi: 'Klik tiap pohon atau tanaman besar.',
    tipe: 'jumlah',
    params: [{ key: 'tinggi', label: 'Tinggi tanaman', satuan: 'm', awal: 2, langkah: 0.5 }],
    turunan: [{ kunci: 'pohon', label: 'Penanaman pohon', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['penanaman', 'pohon', 'kecil'], ['penaman', 'pohon'], ['pohon']] }],
  },
  {
    key: 'planter',
    kategori: 'taman',
    label: 'Bak tanaman / planter box',
    deskripsi: 'Telusuri dinding bak tanaman (bata, plester, aci dua sisi).',
    tipe: 'panjang',
    params: [{ key: 'tinggi', label: 'Tinggi bak', satuan: 'm', awal: 0.5, langkah: 0.05 }],
    turunan: [
      { kunci: 'bata', label: 'Pasangan bata bak tanaman', satuan: 'm²', teks: 'p × tinggi', rumus: (g, p) => g.panjang * p.tinggi, cari: [['pasangan', 'bata'], ['dinding', 'bata']] },
      { kunci: 'plester', label: 'Plester + aci bak 2 sisi', satuan: 'm²', teks: 'p × tinggi × 2', rumus: (g, p) => g.panjang * p.tinggi * 2, cari: [['plester'], ['plesteran']] },
    ],
  },
  {
    key: 'kolam',
    kategori: 'taman',
    label: 'Kolam ikan / hias',
    deskripsi: 'Klik sudut kolam. Galian, lantai & dinding beton, waterproofing.',
    tipe: 'luas',
    params: [{ key: 'dalam', label: 'Kedalaman', satuan: 'm', awal: 0.8, langkah: 0.1 }],
    turunan: [
      { kunci: 'galian', label: 'Galian kolam', satuan: 'm³', teks: 'luas × (dalam + 0,15)', rumus: (g, p) => g.luas * (p.dalam + 0.15), cari: [['galian', 'tanah']] },
      { kunci: 'lantai', label: 'Beton lantai kolam t=12 cm', satuan: 'm³', teks: 'luas × 0,12', rumus: (g) => g.luas * 0.12, cari: [['beton', 'lantai'], ['beton', 'mutu']] },
      { kunci: 'dinding', label: 'Dinding kolam (bata/beton)', satuan: 'm²', teks: 'keliling × dalam', rumus: (g, p) => g.keliling * p.dalam, cari: [['pasangan', 'bata'], ['dinding', 'bata']] },
      { kunci: 'wp', label: 'Waterproofing kolam', satuan: 'm²', teks: 'luas + keliling × dalam', rumus: (g, p) => g.luas + g.keliling * p.dalam, cari: [['waterproof'], ['pelapis', 'kedap']] },
    ],
  },
  {
    key: 'lampu_taman',
    kategori: 'taman',
    label: 'Lampu taman',
    deskripsi: 'Klik tiap lampu taman / lampu tiang.',
    tipe: 'jumlah',
    params: [],
    turunan: [
      { kunci: 'unit', label: 'Lampu taman + tiang', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['lampu', 'taman', 'tiang'], ['lampu', 'taman']] },
      { kunci: 'titik', label: 'Instalasi titik lampu taman', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['instalasi', 'lampu', 'taman'], ['lampu', 'luar']] },
    ],
  },
  // ---------------- Tangga ----------------
  {
    key: 'tangga_beton',
    kategori: 'tangga',
    label: 'Tangga beton',
    deskripsi: 'Telusuri as tangga dari anak tangga pertama ke atas. Belokan/bordes = titik tambahan. Panjang garis = panjang datar tangga.',
    tipe: 'panjang',
    params: [
      { key: 'tinggi_naik', label: 'Tinggi naik (lantai ke lantai)', satuan: 'm', awal: 3.5, langkah: 0.05 },
      { key: 'lebar', label: 'Lebar tangga', satuan: 'm', awal: 1, langkah: 0.05 },
      { key: 'optrede', label: 'Tinggi anak tangga (optrede)', satuan: 'm', awal: 0.17, langkah: 0.01 },
      { key: 'tebal_pelat', label: 'Tebal pelat tangga', satuan: 'm', awal: 0.12, langkah: 0.01 },
      { key: 'sisi_railing', label: 'Sisi railing (0/1/2)', satuan: '', awal: 1, langkah: 1 },
    ],
    turunan: [
      {
        kunci: 'beton',
        label: 'Beton tangga (pelat + anak tangga)',
        satuan: 'm³',
        teks: 'lebar × (tebal × √(L² + H²) + L × optrede ÷ 2)',
        rumus: (g, p) => p.lebar * (p.tebal_pelat * Math.hypot(g.panjang, p.tinggi_naik) + (g.panjang * p.optrede) / 2),
        cari: [['beton', 'mutu'], ['beton', 'fc'], ['beton', 'k-225'], ['beton']],
      },
      {
        kunci: 'bekisting',
        label: 'Bekisting tangga',
        satuan: 'm²',
        teks: 'lebar × √(L²+H²) + 2 sisi + tegakan',
        rumus: (g, p) => {
          const S = Math.hypot(g.panjang, p.tinggi_naik)
          const n = Math.ceil(p.tinggi_naik / Math.max(0.1, p.optrede))
          return p.lebar * S + 2 * (p.tebal_pelat * S + (g.panjang * p.optrede) / 2) + n * p.optrede * p.lebar
        },
        cari: [['bekisting', 'tangga'], ['bekisting']],
      },
      {
        kunci: 'besi',
        label: 'Pembesian tangga (±150 kg/m³)',
        satuan: 'kg',
        teks: 'volume beton × 150',
        rumus: (g, p) => 150 * p.lebar * (p.tebal_pelat * Math.hypot(g.panjang, p.tinggi_naik) + (g.panjang * p.optrede) / 2),
        cari: [['pembesian'], ['besi', 'beton']],
      },
      {
        kunci: 'keramik',
        label: 'Keramik injakan + tegakan',
        satuan: 'm²',
        teks: '(L + H) × lebar',
        rumus: (g, p) => (g.panjang + p.tinggi_naik) * p.lebar,
        cari: [['keramik', 'tangga'], ['granit', 'tangga'], ['keramik']],
      },
      {
        kunci: 'nosing',
        label: 'Step nosing',
        satuan: 'm',
        teks: 'jumlah anak tangga × lebar',
        rumus: (g, p) => Math.ceil(p.tinggi_naik / Math.max(0.1, p.optrede)) * p.lebar,
        cari: [['step', 'nosing']],
      },
      {
        kunci: 'railing',
        label: 'Railing tangga',
        satuan: 'm',
        teks: '√(L² + H²) × sisi railing',
        rumus: (g, p) => Math.hypot(g.panjang, p.tinggi_naik) * Math.max(0, Math.round(p.sisi_railing)),
        cari: [['railing', 'tangga'], ['railing']],
      },
    ],
  },
  {
    key: 'tangga_besi',
    kategori: 'tangga',
    label: 'Tangga besi / baja (injakan kayu atau plat)',
    deskripsi: 'Telusuri as tangga. Dua ibu tangga (stringer) baja + anak tangga papan/plat bordes.',
    tipe: 'panjang',
    params: [
      { key: 'tinggi_naik', label: 'Tinggi naik', satuan: 'm', awal: 3.5, langkah: 0.05 },
      { key: 'lebar', label: 'Lebar tangga', satuan: 'm', awal: 0.9, langkah: 0.05 },
      { key: 'optrede', label: 'Tinggi anak tangga', satuan: 'm', awal: 0.18, langkah: 0.01 },
      { key: 'berat_stringer', label: 'Berat profil ibu tangga', satuan: 'kg/m', awal: 9.36, langkah: 0.1 },
      { key: 'sisi_railing', label: 'Sisi railing (0/1/2)', satuan: '', awal: 1, langkah: 1 },
    ],
    turunan: [
      {
        kunci: 'rangka',
        label: 'Ibu tangga baja (2 batang)',
        satuan: 'kg',
        teks: '2 × √(L²+H²) × berat profil',
        rumus: (g, p) => 2 * Math.hypot(g.panjang, p.tinggi_naik) * p.berat_stringer,
        cari: [['baja', 'profil'], ['besi', 'profil'], ['rangka', 'baja'], ['baja']],
      },
      {
        kunci: 'injakan',
        label: 'Anak tangga (papan / plat bordes)',
        satuan: 'm²',
        teks: 'L × lebar',
        rumus: (g, p) => g.panjang * p.lebar,
        cari: [['plat', 'bordes'], ['papan'], ['kayu']],
      },
      {
        kunci: 'railing',
        label: 'Railing tangga',
        satuan: 'm',
        teks: '√(L² + H²) × sisi railing',
        rumus: (g, p) => Math.hypot(g.panjang, p.tinggi_naik) * Math.max(0, Math.round(p.sisi_railing)),
        cari: [['railing', 'tangga'], ['railing']],
      },
      {
        kunci: 'cat',
        label: 'Cat besi tangga',
        satuan: 'm²',
        teks: '2 × √(L²+H²) × 0,3 + railing × 0,25',
        rumus: (g, p) => {
          const S = Math.hypot(g.panjang, p.tinggi_naik)
          return 2 * S * 0.3 + S * Math.max(0, Math.round(p.sisi_railing)) * 0.25
        },
        cari: [['cat', 'besi'], ['meni']],
      },
    ],
  },
  {
    key: 'tangga_putar',
    kategori: 'tangga',
    label: 'Tangga putar (spiral)',
    deskripsi: 'Klik titik pusat tiang tangga putar.',
    tipe: 'jumlah',
    params: [
      { key: 'diameter', label: 'Diameter', satuan: 'm', awal: 1.6, langkah: 0.1 },
      { key: 'tinggi_naik', label: 'Tinggi naik', satuan: 'm', awal: 3.5, langkah: 0.05 },
      { key: 'optrede', label: 'Tinggi anak tangga', satuan: 'm', awal: 0.2, langkah: 0.01 },
      { key: 'putaran', label: 'Putaran', satuan: '°', awal: 360, langkah: 15 },
    ],
    turunan: [
      { kunci: 'unit', label: 'Tangga putar (set)', satuan: 'bh', teks: 'n', rumus: (g) => g.n, cari: [['tangga', 'putar'], ['tangga', 'spiral'], ['tangga']] },
      {
        kunci: 'anak',
        label: 'Anak tangga',
        satuan: 'bh',
        teks: 'n × tinggi ÷ optrede',
        rumus: (g, p) => g.n * Math.ceil(p.tinggi_naik / Math.max(0.1, p.optrede)),
        cari: [['anak', 'tangga']],
      },
      {
        kunci: 'railing',
        label: 'Railing spiral',
        satuan: 'm',
        teks: 'n × √((π·d·putaran/360)² + H²)',
        rumus: (g, p) => g.n * Math.hypot((Math.PI * p.diameter * p.putaran) / 360, p.tinggi_naik),
        cari: [['railing', 'tangga'], ['railing']],
      },
      {
        kunci: 'cat',
        label: 'Cat besi tangga putar',
        satuan: 'm²',
        teks: 'n × (anak tangga × r × 0,3 × 2 + tiang)',
        rumus: (g, p) => g.n * (Math.ceil(p.tinggi_naik / Math.max(0.1, p.optrede)) * (p.diameter / 2) * 0.3 * 2 + Math.PI * 0.15 * p.tinggi_naik),
        cari: [['cat', 'besi'], ['meni']],
      },
    ],
  },
  {
    key: 'railing',
    kategori: 'tangga',
    label: 'Railing / balkon',
    deskripsi: 'Telusuri railing balkon, void, atau tepi dak.',
    tipe: 'panjang',
    params: [{ key: 'tinggi', label: 'Tinggi railing', satuan: 'm', awal: 1, langkah: 0.05 }],
    turunan: [
      { kunci: 'railing', label: 'Railing besi pengaman', satuan: 'm', teks: 'panjang', rumus: (g) => g.panjang, cari: [['railing', 'besi', 'pengaman'], ['railing']] },
      { kunci: 'cat', label: 'Cat besi railing', satuan: 'm²', teks: 'panjang × tinggi × 0,5', rumus: (g, p) => g.panjang * p.tinggi * 0.5, cari: [['cat', 'besi']] },
    ],
  },
]

export const PRESET_BY_KEY = new Map(PRESET.map((p) => [p.key, p]))
export const KATEGORI_BY_KEY = new Map(KATEGORI.map((k) => [k.key, k]))

export type MarkPustaka = MarkUkur & {
  kategori?: string | null
  preset?: string | null
  params?: Record<string, number> | null
  tautan?: Record<string, string> | null
}

/** Kolom mark yang menyimpan parameter tertentu (dibaca juga tampilan 3D). */
export const PARAM_KOLOM: Record<string, 'tinggi' | 'tebal' | 'pengurang'> = { tinggi: 'tinggi', tebal: 'tebal', pengurang: 'pengurang' }

export function geoMark(m: Pick<MarkUkur, 'tipe' | 'points'>, pxPerM: number | null): Geo {
  const n = m.points.length
  if (!pxPerM || pxPerM <= 0) return { panjang: 0, luas: 0, keliling: 0, n: m.tipe === 'jumlah' ? n : 0 }
  const poligon = TIPE_INFO[m.tipe].poligon
  return {
    panjang: panjangPx(m.points, false) / pxPerM,
    luas: poligon ? luasPx(m.points) / (pxPerM * pxPerM) : 0,
    keliling: poligon ? panjangPx(m.points, true) / pxPerM : 0,
    n,
  }
}

/** Nilai parameter efektif: bawaan preset ← params tersimpan ← kolom mark. */
export function paramEfektif(m: MarkPustaka, preset: PresetDef): Record<string, number> {
  const out: Record<string, number> = {}
  for (const d of preset.params) {
    const kol = PARAM_KOLOM[d.key]
    const dariKolom = kol ? m[kol] : null
    const tersimpan = m.params?.[d.key]
    out[d.key] = Number(dariKolom ?? tersimpan ?? d.awal) || 0
  }
  return out
}

export type Kontribusi = { kunci: string; label: string; volume: number; satuan: string; ahsp_item_id: string | null; teks: string }

/**
 * Item RAB yang lahir dari satu ukuran. Mark polos (tanpa preset) = satu
 * kontribusi dari `ukur()` dengan tautan `ahsp_item_id` lama.
 */
export function kontribusiMark(m: MarkPustaka, pxPerM: number | null): Kontribusi[] {
  const preset = m.preset ? PRESET_BY_KEY.get(m.preset) : undefined
  if (!preset) {
    const h = ukur(m, pxPerM)
    return [{ kunci: '_', label: m.label, volume: h.nilai, satuan: h.satuan, ahsp_item_id: m.ahsp_item_id, teks: h.info }]
  }
  const g = geoMark(m, pxPerM)
  const p = paramEfektif(m, preset)
  return preset.turunan.map((t) => ({
    kunci: t.kunci,
    label: t.label,
    volume: Math.max(0, t.rumus(g, p)) || 0,
    satuan: t.satuan,
    ahsp_item_id: m.tautan?.[t.kunci] ?? null,
    teks: t.teks,
  }))
}

/** Normalisasi nama untuk pencocokan kata kunci. */
const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9\-\s]/g, ' ')

const SATUAN_SETARA: Record<string, string[]> = {
  m: ['m', "m'", 'm1', 'ml', 'meter', 'm lari'],
  'm²': ['m2', 'm²'],
  'm³': ['m3', 'm³'],
  bh: ['bh', 'buah', 'unit', 'titik', 'ttk', 'set', 'pcs', 'ls'],
  kg: ['kg'],
  ls: ['ls', 'lot'],
}

/**
 * Cari item AHSP yang paling cocok untuk satu turunan: semua kata kunci ada di
 * nama DAN satuannya setara. Kelompok kata kunci dicoba berurutan; di dalam
 * kelompok yang menang, nama terpendek dipilih (paling umum).
 */
export function cocokkanAhsp<T extends { id: string; name: string; unit: string }>(t: TurunanDef, items: T[]): T | null {
  const satuanOk = (u: string) => satuanTurunanCocok(t.satuan, u)
  for (const kelompok of t.cari) {
    const kandidat = items.filter((a) => {
      const n = normal(a.name)
      return satuanOk(a.unit) && kelompok.every((k) => n.includes(k))
    })
    if (kandidat.length) return kandidat.sort((a, b) => a.name.length - b.name.length)[0]
  }
  return null
}

export function tautanOtomatis<T extends { id: string; name: string; unit: string }>(preset: PresetDef, items: T[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const t of preset.turunan) {
    const a = cocokkanAhsp(t, items)
    if (a) out[t.kunci] = a.id
  }
  return out
}

export function satuanTurunanCocok(satuanTurunan: string, unitAhsp: string) {
  const u = unitAhsp.toLowerCase().replace(/\s|\./g, '')
  return (SATUAN_SETARA[satuanTurunan] ?? [satuanTurunan]).some((x) => x.replace(/\s/g, '') === u)
}

export type RekapTakeoff = { ahsp_item_id: string; volume: number; satuanUkur: string; jumlahMark: number; asal: string[] }

/** Jumlahkan seluruh kontribusi per item AHSP — sumber angka "Kirim ke RAB". */
export function rekapTakeoff<M extends MarkPustaka>(marks: M[], pxPerMPerMark: (m: M) => number | null): RekapTakeoff[] {
  const peta = new Map<string, RekapTakeoff>()
  for (const m of marks) {
    for (const k of kontribusiMark(m, pxPerMPerMark(m))) {
      if (!k.ahsp_item_id) continue
      const r = peta.get(k.ahsp_item_id) ?? { ahsp_item_id: k.ahsp_item_id, volume: 0, satuanUkur: k.satuan, jumlahMark: 0, asal: [] }
      r.volume += k.volume
      r.jumlahMark += 1
      if (!r.asal.includes(k.label)) r.asal.push(k.label)
      peta.set(k.ahsp_item_id, r)
    }
  }
  return [...peta.values()].map((r) => ({ ...r, volume: Math.round(r.volume * 1000) / 1000 }))
}

/** Luas bukaan (m²) dari ukuran pintu/jendela — untuk mengurangi dinding di lembar yang sama. */
export function bukaanMark(m: MarkPustaka): number {
  const preset = m.preset ? PRESET_BY_KEY.get(m.preset) : undefined
  if (!preset || m.tipe !== 'jumlah') return 0
  const p = paramEfektif(m, preset)
  const n = m.points.length
  const d = preset.dasar ?? preset.key
  if (d === 'pintu') return n * p.lebar_pintu * p.tinggi_pintu
  if (d === 'jendela') return n * p.lebar_jendela * p.tinggi_jendela
  if (preset.key === 'boven') return n * p.lebar_bv * p.tinggi_bv
  return 0
}

/**
 * Tinggi yang bisa "ditarik" di 3D. Satu daftar urutan kunci supaya dinding,
 * kolom, pagar, tangga, pondasi semuanya pakai pegangan yang sama.
 * Mengembalikan kunci parameter (atau kolom) yang menyimpan tingginya.
 */
const KUNCI_TINGGI = ['tinggi_kolom', 'tinggi', 'tinggi_naik', 'tinggi_pondasi', 'dalam', 'kedalaman']

export function kunciTinggi(m: MarkPustaka): string | null {
  if (m.tipe === 'dinding') return 'tinggi'
  const pr = m.preset ? PRESET_BY_KEY.get(m.preset) : undefined
  if (!pr) return null
  return KUNCI_TINGGI.find((k) => pr.params.some((d) => d.key === k)) ?? null
}

export function nilaiTinggi(m: MarkPustaka): number | null {
  const k = kunciTinggi(m)
  if (!k) return null
  if (m.tipe === 'dinding') return Number(m.tinggi) || 3
  const pr = PRESET_BY_KEY.get(m.preset!)!
  return paramEfektif(m, pr)[k] ?? null
}

/** Salinan ukuran dengan tinggi baru — kolom tabel bila kuncinya kolom, selain itu di params. */
export function denganTinggi<T extends MarkPustaka>(m: T, nilai: number): T {
  const k = kunciTinggi(m)
  if (!k) return m
  const v = Math.round(Math.max(0.05, nilai) * 100) / 100
  if (PARAM_KOLOM[k] === 'tinggi') return { ...m, tinggi: v }
  return { ...m, params: { ...(m.params ?? {}), [k]: v } }
}

/** Preset induk untuk gambar & bukaan: varian pintu → 'pintu', varian jendela → 'jendela', dst. */
export function dasarPreset(key: string | null | undefined): string {
  if (!key) return ''
  return PRESET_BY_KEY.get(key)?.dasar ?? key
}
