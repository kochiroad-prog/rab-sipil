/**
 * Pilar kesiapan produksi GoStruc — murni.
 *
 * Aturan keras: UANG TIDAK KELUAR sebelum proyek resmi produksi (status 'active').
 * Semua pilar adalah FAKTA yang dibaca dari data, bukan centang — supaya tidak
 * ada yang bisa menyatakan "DP sudah masuk" tanpa DP-nya masuk.
 *
 * Dipakai halaman Produksi, tombol Mulai Produksi, DAN pemeriksaan ulang di server.
 */

export type FaktaKesiapan = {
  jumlahBarisRab: number
  hargaJual: number
  marginPct: number
  marginFloorPct: number
  penawaranDiterima: number
  spk: { status: string }[]
  totalUangMasuk: number
}

export type Pilar = { key: string; label: string; ok: boolean; detail: string; href: string }

export function bacaPilar(f: FaktaKesiapan, projectId: string): Pilar[] {
  const spkAktif = f.spk.filter((s) => s.status !== 'cancelled')
  const spkDraft = spkAktif.filter((s) => s.status === 'draft').length
  const base = `/projects/${projectId}`
  return [
    {
      key: 'rab',
      label: 'RAB & volume tersusun',
      ok: f.jumlahBarisRab > 0,
      detail: f.jumlahBarisRab > 0 ? `${f.jumlahBarisRab} baris pekerjaan` : 'Belum ada baris RAB',
      href: base,
    },
    {
      key: 'margin',
      label: 'Harga di atas batas bawah margin',
      ok: f.hargaJual > 0 && f.marginPct >= f.marginFloorPct - 1e-9,
      detail:
        f.hargaJual > 0
          ? `Margin ${f.marginPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% (batas ${f.marginFloorPct}%)`
          : 'Harga jual belum terbentuk',
      href: `${base}/harga`,
    },
    {
      key: 'penawaran',
      label: 'Penawaran diterima klien',
      ok: f.penawaranDiterima > 0,
      detail: f.penawaranDiterima > 0 ? 'Ada surat penawaran berstatus Diterima' : 'Belum ada penawaran berstatus Diterima',
      href: `${base}/quotation`,
    },
    {
      key: 'spk',
      label: 'SPK upah terkunci (Nilai Final)',
      ok: spkAktif.length > 0 && spkDraft === 0,
      detail:
        spkAktif.length === 0
          ? 'Belum ada SPK'
          : spkDraft > 0
            ? `${spkDraft} dari ${spkAktif.length} SPK masih draft`
            : `${spkAktif.length} SPK sudah final`,
      href: `${base}/manpower/spk`,
    },
    {
      key: 'dp',
      label: 'DP klien sudah masuk',
      ok: f.totalUangMasuk > 0,
      detail: f.totalUangMasuk > 0 ? `Uang masuk Rp ${Math.round(f.totalUangMasuk).toLocaleString('id-ID')}` : 'Belum ada uang masuk tercatat',
      href: `${base}/produksi`,
    },
  ]
}

export const siapProduksi = (p: Pilar[]) => p.every((x) => x.ok)
export const pilarBelum = (p: Pilar[]) => p.filter((x) => !x.ok)

/** Status proyek yang mengizinkan uang keluar. */
export const bolehUangKeluar = (status: string) => status === 'active'

// ------------------------------------------------------------------ kontrol biaya

export type BarisKontrol = {
  key: string
  label: string
  anggaran: number
  komitmen: number | null
  realisasi: number | null
}

/** Status satu baris kontrol biaya terhadap anggarannya. */
export function statusKontrol(b: BarisKontrol): 'aman' | 'waspada' | 'lewat' | 'belum' {
  const pakai = Math.max(b.komitmen ?? 0, b.realisasi ?? 0)
  if (b.komitmen === null && b.realisasi === null) return 'belum'
  if (b.anggaran <= 0) return pakai > 0 ? 'lewat' : 'aman'
  const r = pakai / b.anggaran
  return r > 1 + 1e-9 ? 'lewat' : r > 0.9 ? 'waspada' : 'aman'
}
