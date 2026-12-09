/**
 * Aturan SPK GoStruc — murni (tanpa database), dipakai tombol, server action, dan uji.
 *
 * TIGA TAHAP:  draft  →  final  →  agreed (disepakati)
 *   draft  : rencana; item, nilai, termin, peran boleh diubah
 *   final  : "Nilai Final" — nilai beku, memenuhi pilar SPK di gerbang produksi
 *   agreed : disepakati & ditandatangani pemborong — baru termin boleh dibayar
 *
 * SKEMA UPAH + BONUS (berlaku untuk semua proyek):
 *   grand_total SPK = nilai upah PENUH (100%) yang dianggarkan di HPP.
 *   Dibayar pasti   = porsi tetap (mandor 70%, tukang 80%, kenek 90%) lewat termin.
 *   Bonus kinerja   = sisa porsi, cair sesuai penilaian per kriteria.
 *   Bonus yang tidak tercapai tidak dibayar → kembali menjadi margin proyek.
 */

export type PeranSpk = 'mandor' | 'tukang' | 'kenek'
export type StatusSpk = 'draft' | 'final' | 'agreed' | 'in_progress' | 'done' | 'cancelled'

export type KriteriaBonus = {
  key: string
  label: string
  /** bobot relatif di dalam porsi bonus */
  bobot: number
  /** dari mana angka pendukungnya diambil */
  sumber: string
}

export const SKEMA_PERAN: Record<PeranSpk, { label: string; rumus: string; porsiTetap: number; kriteria: KriteriaBonus[] }> = {
  mandor: {
    label: 'Mandor',
    rumus: '7 – 2 – 1',
    porsiTetap: 70,
    kriteria: [
      { key: 'jadwal_biaya', label: 'Proyek sesuai jadwal & biaya terkendali', bobot: 20, sumber: 'Kontrol biaya & tanggal selesai SPK' },
      { key: 'selesai_qc', label: 'Proyek selesai & lolos pengecekan', bobot: 10, sumber: 'Status proyek & hasil QC laporan harian' },
    ],
  },
  tukang: {
    label: 'Tukang',
    rumus: '8 – 2',
    porsiTetap: 80,
    kriteria: [
      { key: 'volume_standar', label: 'Jumlah pekerjaan yang memenuhi standar', bobot: 20, sumber: 'Volume lolos QC di laporan harian ÷ volume SPK' },
    ],
  },
  kenek: {
    label: 'Kenek',
    rumus: '9 – 1',
    porsiTetap: 90,
    kriteria: [
      { key: 'tanggung_jawab', label: 'Tanggung jawab', bobot: 1, sumber: 'Penilaian mandor' },
      { key: 'disiplin', label: 'Disiplin', bobot: 1, sumber: 'Kehadiran di laporan harian' },
      { key: 'hasil_kerja', label: 'Hasil kerja', bobot: 1, sumber: 'Penilaian mandor' },
    ],
  },
}

export const STATUS_SPK_LABEL: Record<string, string> = {
  draft: 'Draft',
  final: 'Nilai Final',
  agreed: 'Disepakati',
  in_progress: 'Berjalan',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
}

const bulat = (n: number) => Math.round(Number.isFinite(n) ? n : 0)

/** Hanya draft yang nilainya boleh diubah. */
export const bolehUbahNilai = (status: string) => status === 'draft'

/** SPK yang menahan pilar "SPK upah terkunci" hanyalah yang masih draft. */
export const spkMasihDraft = (status: string) => status === 'draft'

/** Termin boleh dibayar hanya bila SPK sudah disepakati (atau sesudahnya). */
export const spkBolehDibayar = (status: string) => ['agreed', 'in_progress', 'done'].includes(status)

export function nilaiTetap(grandTotal: number, porsiTetapPct: number) {
  return bulat((Number(grandTotal) * Number(porsiTetapPct)) / 100)
}

export type TerminRingkas = {
  id: string
  amount: number
  status: string
  sort: number
  created_at: string
  is_bonus?: boolean
  is_retensi?: boolean
  description?: string | null
}

export function syaratNilaiFinal(s: {
  grand_total: number
  porsi_tetap_pct: number
  worker_name: string | null
  worker_phone: string | null
  jumlahItem: number
  termins: TerminRingkas[]
}): string[] {
  const kurang: string[] = []
  if (s.jumlahItem === 0) kurang.push('Belum ada rincian pekerjaan')
  if (!(Number(s.grand_total) > 0)) kurang.push('Nilai SPK masih Rp 0')
  if (!s.worker_name?.trim()) kurang.push('Nama pemborong/tukang belum diisi')
  if (!s.worker_phone?.trim()) kurang.push('No. HP pemborong/tukang belum diisi')
  const tetap = nilaiTetap(s.grand_total, s.porsi_tetap_pct)
  const totalTermin = s.termins.filter((t) => !t.is_bonus).reduce((a, t) => a + Number(t.amount), 0)
  if (s.termins.filter((t) => !t.is_bonus).length === 0) kurang.push('Belum ada termin pembayaran')
  else if (Math.abs(totalTermin - tetap) > 1)
    kurang.push(`Total termin ${fmt(totalTermin)} harus sama dengan upah tetap ${fmt(tetap)} (${s.porsi_tetap_pct}% dari nilai SPK)`)
  return kurang
}

/** Urutan bayar: golongan (biasa → retensi → bonus), lalu sort, lalu waktu dibuat. */
export function urutkanTermin<T extends TerminRingkas>(ts: T[]): T[] {
  const gol = (t: TerminRingkas) => (t.is_bonus ? 2 : t.is_retensi ? 1 : 0)
  return [...ts].sort((a, b) => gol(a) - gol(b) || a.sort - b.sort || a.created_at.localeCompare(b.created_at))
}

/**
 * Termin dibayar BERURUTAN: termin pending sebelumnya menahan yang berikutnya.
 * Mengembalikan termin penahan, atau null bila boleh dibayar.
 */
export function penahanTermin<T extends TerminRingkas>(semua: T[], terminId: string): T | null {
  const urut = urutkanTermin(semua)
  for (const t of urut) {
    if (t.id === terminId) return null
    if (t.status === 'pending') return t
  }
  return null
}

/** Bagi upah tetap jadi termin dengan pola persen, sisa pembulatan masuk termin terakhir. */
export function polaTermin(upahTetap: number, pola: number[]): number[] {
  const total = pola.reduce((a, b) => a + b, 0)
  const hasil = pola.map((p) => Math.floor((upahTetap * p) / total))
  hasil[hasil.length - 1] += upahTetap - hasil.reduce((a, b) => a + b, 0)
  return hasil
}

// ------------------------------------------------------------------ bonus

export type HasilBonus = {
  pool: number
  dicapai: number
  hangus: number
  perKriteria: { key: string; label: string; pool: number; persen: number | null; nilai: number }[]
  lengkap: boolean
}

export function hitungBonus(
  grandTotal: number,
  porsiTetapPct: number,
  peran: PeranSpk,
  penilaian: Record<string, number | undefined>,
): HasilBonus {
  const skema = SKEMA_PERAN[peran] ?? SKEMA_PERAN.tukang
  const pool = bulat(Number(grandTotal)) - nilaiTetap(grandTotal, porsiTetapPct)
  const totalBobot = skema.kriteria.reduce((a, k) => a + k.bobot, 0)
  let sisaPool = pool
  const perKriteria = skema.kriteria.map((k, i) => {
    const kpool = i === skema.kriteria.length - 1 ? sisaPool : Math.floor((pool * k.bobot) / totalBobot)
    sisaPool -= kpool
    const p = penilaian[k.key]
    const persen = typeof p === 'number' && Number.isFinite(p) ? Math.min(100, Math.max(0, p)) : null
    return { key: k.key, label: k.label, pool: kpool, persen, nilai: persen === null ? 0 : bulat((kpool * persen) / 100) }
  })
  const dicapai = perKriteria.reduce((a, k) => a + k.nilai, 0)
  return {
    pool,
    dicapai,
    hangus: pool - dicapai,
    perKriteria,
    lengkap: perKriteria.every((k) => k.persen !== null),
  }
}

/** Saran persen dari data lapangan. null = belum ada data, nilai manual oleh penanggung jawab. */
export function saranBonus(d: {
  peran: PeranSpk
  volumeTarget: number
  volumeLolos: number
  hariLaporan: number
  hariHadir: number
  biayaTerkendali: boolean | null
  tepatWaktu: boolean | null
  proyekSelesai: boolean
  adaGagalQc: boolean
}): Record<string, number | null> {
  const pctVol = d.volumeTarget > 0 ? Math.min(100, (d.volumeLolos / d.volumeTarget) * 100) : null
  const pctHadir = d.hariLaporan > 0 ? (d.hariHadir / d.hariLaporan) * 100 : null
  if (d.peran === 'tukang') return { volume_standar: pctVol === null ? null : Math.round(pctVol) }
  if (d.peran === 'kenek') return { tanggung_jawab: null, disiplin: pctHadir === null ? null : Math.round(pctHadir), hasil_kerja: null }
  const jb = d.biayaTerkendali === null || d.tepatWaktu === null ? null : (d.biayaTerkendali ? 50 : 0) + (d.tepatWaktu ? 50 : 0)
  return { jadwal_biaya: jb, selesai_qc: d.proyekSelesai ? (d.adaGagalQc ? 50 : 100) : null }
}

function fmt(n: number) {
  return 'Rp ' + bulat(n).toLocaleString('id-ID')
}
