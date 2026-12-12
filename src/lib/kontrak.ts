/**
 * Kontrak proyek — murni, tanpa database: nilai kontrak awal (SPK / penawaran),
 * pekerjaan tambah kurang (CCO), dan nilai tiap BAST. Dipakai halaman SPK, Tambah Kurang,
 * BAST, dan PDF-nya supaya semua angka satu sumber.
 */
export type ItemCco = { jenis: 'tambah' | 'kurang'; volume: number; harga_satuan: number }
export type Cco = { id: string; status: string; items: ItemCco[] }

/** Batas lazim perubahan nilai tambah tanpa addendum besar (Perpres 16/2018 jo. 12/2021: 10%). */
export const BATAS_TAMBAH_PCT = 10

export const KATEGORI_CCO: Record<string, string> = {
  permintaan_klien: 'Permintaan pemilik/klien',
  perubahan_desain: 'Perubahan desain / gambar',
  kondisi_lapangan: 'Kondisi lapangan berbeda',
  koreksi_volume: 'Koreksi volume (MC-0 / opname)',
  lainnya: 'Lainnya',
}

export const STATUS_CCO: Record<string, { label: string; warna: string }> = {
  draft: { label: 'Draf', warna: 'bg-slate-100 text-slate-600' },
  diajukan: { label: 'Menunggu persetujuan', warna: 'bg-amber-100 text-amber-800' },
  disetujui: { label: 'Disetujui', warna: 'bg-emerald-100 text-emerald-700' },
  ditolak: { label: 'Ditolak', warna: 'bg-red-100 text-red-700' },
}

export function nilaiCco(items: ItemCco[]) {
  let tambah = 0
  let kurang = 0
  for (const i of items) {
    const n = Math.round(Number(i.volume) * Number(i.harga_satuan))
    if (i.jenis === 'tambah') tambah += n
    else kurang += n
  }
  return { tambah, kurang, selisih: tambah - kurang }
}

export function rekapKontrak(nilaiAwal: number, cco: Cco[]) {
  let tambah = 0
  let kurang = 0
  let menunggu = 0
  for (const c of cco) {
    const n = nilaiCco(c.items)
    if (c.status === 'disetujui') {
      tambah += n.tambah
      kurang += n.kurang
    } else if (c.status === 'diajukan') menunggu += n.selisih
  }
  const akhir = nilaiAwal + tambah - kurang
  const pctTambah = nilaiAwal > 0 ? (tambah / nilaiAwal) * 100 : 0
  const pctUbah = nilaiAwal > 0 ? ((akhir - nilaiAwal) / nilaiAwal) * 100 : 0
  return { awal: nilaiAwal, tambah, kurang, akhir, menunggu, pctTambah, pctUbah, lewatBatas: pctTambah > BATAS_TAMBAH_PCT }
}

// ---------------- BAST ----------------
export const JENIS_BAST: Record<string, { label: string; singkat: string; ket: string }> = {
  tahap: { label: 'BAST Pekerjaan Bertahap (Opname Termin)', singkat: 'BAST Tahap', ket: 'Serah terima sebagian pekerjaan sesuai progres opname — dasar penagihan termin.' },
  pho: { label: 'BAST Pertama / PHO (Provisional Hand Over)', singkat: 'PHO', ket: 'Pekerjaan selesai 100%. Mulai masa pemeliharaan; retensi masih ditahan.' },
  fho: { label: 'BAST Akhir / FHO (Final Hand Over)', singkat: 'FHO', ket: 'Masa pemeliharaan selesai & cacat diperbaiki. Retensi dibayarkan.' },
}

export type BastRingkas = { id: string; jenis: string; status: string; progres_pct: number; nilai_tagihan: number; retensi_nominal: number; tanggal: string }

/**
 * Hitung tagihan BAST baru. Tahap/PHO: nilai diserahkan = progres × nilai kontrak akhir;
 * tagihan = (diserahkan − sudah diserahkan sebelumnya) − retensi. FHO: tagihan = retensi tertahan.
 */
export function hitungBast(opsi: {
  jenis: string
  progresPct: number
  nilaiKontrak: number
  retensiPct: number
  sebelumnya: BastRingkas[]
  abaikanId?: string
}) {
  const sah = opsi.sebelumnya.filter((b) => b.status !== 'batal' && b.id !== opsi.abaikanId)
  const progresLalu = Math.max(0, ...sah.filter((b) => b.jenis !== 'fho').map((b) => Number(b.progres_pct)))
  const retensiTertahan = sah.filter((b) => b.jenis !== 'fho').reduce((s, b) => s + Number(b.retensi_nominal), 0)
  const retensiCair = sah.filter((b) => b.jenis === 'fho').reduce((s, b) => s + Number(b.nilai_tagihan), 0)
  if (opsi.jenis === 'fho') {
    const sisa = Math.max(0, retensiTertahan - retensiCair)
    return { progresLalu, progres: 100, diserahkan: opsi.nilaiKontrak, nilaiPeriode: 0, retensi: 0, tagihan: sisa, retensiTertahan: sisa }
  }
  const progres = opsi.jenis === 'pho' ? 100 : Math.min(100, Math.max(0, opsi.progresPct))
  const diserahkan = Math.round((opsi.nilaiKontrak * progres) / 100)
  const nilaiPeriode = Math.max(0, diserahkan - Math.round((opsi.nilaiKontrak * progresLalu) / 100))
  const retensi = Math.round((nilaiPeriode * opsi.retensiPct) / 100)
  return { progresLalu, progres, diserahkan, nilaiPeriode, retensi, tagihan: nilaiPeriode - retensi, retensiTertahan: retensiTertahan + retensi }
}

export const CHECKLIST_BAST: Record<string, string[]> = {
  tahap: ['Volume terpasang sesuai opname bersama', 'Mutu pekerjaan diperiksa & diterima', 'Foto dokumentasi terlampir', 'Material sisa/bongkaran dibersihkan dari area'],
  pho: [
    'Seluruh pekerjaan selesai 100% sesuai kontrak & addendum/CCO',
    'Daftar cacat (punch list) nihil atau disepakati diperbaiki di masa pemeliharaan',
    'Uji fungsi instalasi (listrik, air, sanitasi) lulus',
    'Gambar terbangun (as built drawing) diserahkan',
    'Kunci, kartu garansi & manual peralatan diserahkan',
    'Lokasi bersih dari sisa material & peralatan',
  ],
  fho: ['Masa pemeliharaan telah berakhir', 'Seluruh cacat selama masa pemeliharaan sudah diperbaiki', 'Tidak ada klaim terbuka dari pemilik', 'Jaminan/retensi siap dicairkan'],
}

/** Nomor dokumen berurutan per proyek: 001/CCO/GS/XII/2026. */
export function nomorDokumen(jenis: string, urut: number, tanggal = new Date()) {
  const romawi = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][tanggal.getMonth()]
  return `${String(urut).padStart(3, '0')}/${jenis}/GS/${romawi}/${tanggal.getFullYear()}`
}

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']
export function terbilang(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n < 12) return SATUAN[n]
  if (n < 20) return `${terbilang(n - 10)} belas`
  if (n < 100) return `${terbilang(Math.floor(n / 10))} puluh ${terbilang(n % 10)}`.trim()
  if (n < 200) return `seratus ${terbilang(n - 100)}`.trim()
  if (n < 1000) return `${terbilang(Math.floor(n / 100))} ratus ${terbilang(n % 100)}`.trim()
  if (n < 2000) return `seribu ${terbilang(n - 1000)}`.trim()
  if (n < 1e6) return `${terbilang(Math.floor(n / 1000))} ribu ${terbilang(n % 1000)}`.trim()
  if (n < 1e9) return `${terbilang(Math.floor(n / 1e6))} juta ${terbilang(n % 1e6)}`.trim()
  if (n < 1e12) return `${terbilang(Math.floor(n / 1e9))} miliar ${terbilang(n % 1e9)}`.trim()
  return `${terbilang(Math.floor(n / 1e12))} triliun ${terbilang(n % 1e12)}`.trim()
}
export const terbilangRupiah = (n: number) => {
  const t = terbilang(n).replace(/\s+/g, ' ').trim()
  return t ? `${t.charAt(0).toUpperCase()}${t.slice(1)} rupiah` : 'Nol rupiah'
}
