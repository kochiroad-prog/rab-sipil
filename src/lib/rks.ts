/**
 * RKS — cek ulang kebutuhan oleh PM sebelum penawaran boleh dicetak.
 *
 * Yang dipotret saat disetujui hanya KEBUTUHAN & BIAYA (HPP, qty & harga tiap material,
 * jumlah baris RAB) — bukan markup. Sales tetap bebas mengatur markup/diskon sesudah RKS;
 * yang membuat RKS "perlu dicek ulang" hanyalah perubahan isi pekerjaan atau material.
 * Bukan file "use server": dipakai halaman Harga, Penawaran, dan aksi persetujuan.
 */
import type { BarisRincianMaterial } from './rincian-material'

export type PotretRks = {
  hpp: number
  baris: number
  material: Record<string, { n: string; s: string; q: number; h: number }>
}

export type PerubahanRks = { jenis: 'hpp' | 'baris' | 'tambah' | 'hapus' | 'qty' | 'harga'; teks: string }

export type StatusRks =
  | { status: 'belum'; perubahan: [] }
  | { status: 'disetujui' | 'berubah'; perubahan: PerubahanRks[]; oleh: string | null; pada: string; catatan: string | null }

const bulat = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d
const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
const rp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`

export function potretRks(hppLangsung: number, jumlahBaris: number, rincian: BarisRincianMaterial[]): PotretRks {
  const material: PotretRks['material'] = {}
  for (const r of rincian) material[r.kunci] = { n: r.nama, s: r.satuan, q: bulat(r.qty), h: Math.round(r.harga_pakai) }
  return { hpp: Math.round(hppLangsung), baris: jumlahBaris, material }
}

export function bandingkanRks(lama: PotretRks, kini: PotretRks): PerubahanRks[] {
  const out: PerubahanRks[] = []
  if (lama.baris !== kini.baris) out.push({ jenis: 'baris', teks: `Jumlah pekerjaan RAB ${lama.baris} → ${kini.baris}` })
  for (const [k, b] of Object.entries(kini.material)) {
    const a = lama.material[k]
    if (!a) out.push({ jenis: 'tambah', teks: `Material baru: ${b.n} ${angka(b.q)} ${b.s}` })
    else {
      if (Math.abs(a.q - b.q) > 1e-3) out.push({ jenis: 'qty', teks: `${b.n}: ${angka(a.q)} → ${angka(b.q)} ${b.s} (${b.q > a.q ? '+' : ''}${angka(b.q - a.q)})` })
      if (a.h !== b.h) out.push({ jenis: 'harga', teks: `${b.n}: harga ${rp(a.h)} → ${rp(b.h)} per ${b.s}` })
    }
  }
  for (const [k, a] of Object.entries(lama.material)) if (!kini.material[k]) out.push({ jenis: 'hapus', teks: `Material hilang: ${a.n} ${angka(a.q)} ${a.s}` })
  if (Math.abs(lama.hpp - kini.hpp) >= 1) out.unshift({ jenis: 'hpp', teks: `HPP langsung ${rp(lama.hpp)} → ${rp(kini.hpp)}` })
  return out
}

export function statusRks(
  proyek: { rks_disetujui_at?: string | null; rks_disetujui_oleh?: string | null; rks_catatan?: string | null; rks_potret?: unknown },
  kini: PotretRks,
): StatusRks {
  if (!proyek.rks_disetujui_at || !proyek.rks_potret) return { status: 'belum', perubahan: [] }
  const perubahan = bandingkanRks(proyek.rks_potret as PotretRks, kini)
  return {
    status: perubahan.length ? 'berubah' : 'disetujui',
    perubahan,
    oleh: proyek.rks_disetujui_oleh ?? null,
    pada: proyek.rks_disetujui_at,
    catatan: proyek.rks_catatan ?? null,
  }
}
