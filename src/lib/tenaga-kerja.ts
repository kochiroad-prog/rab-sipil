import type { SkillKategori } from '@/types/database'

export const KATEGORI_TUKANG: Record<SkillKategori, string> = {
  tukang_batu: 'Tukang Batu',
  tukang_besi: 'Tukang Besi',
  tukang_kayu: 'Tukang Kayu',
  tukang_cat: 'Tukang Cat',
  tukang_keramik: 'Tukang Keramik',
  tukang_listrik: 'Tukang Listrik',
  tukang_pipa: 'Tukang Pipa / Plumbing',
  tukang_las: 'Tukang Las',
  tukang_gypsum: 'Tukang Gypsum / Plafon',
  tukang_taman: 'Tukang Taman',
  mandor: 'Mandor',
  operator_alat: 'Operator Alat',
  helper: 'Kenek / Helper',
  lainnya: 'Lainnya',
}

export const LEVEL_TUKANG = { junior: 'Junior', regular: 'Regular', senior: 'Senior', expert: 'Expert' } as const

export const SPESIALISASI_SIPIL = [
  'Galian & Pondasi',
  'Beton & Cor',
  'Pembesian',
  'Bekisting',
  'Pasangan Bata/Hebel',
  'Plester & Aci',
  'Keramik & Granit',
  'Rangka Atap Baja Ringan',
  'Rangka Atap Kayu',
  'Gypsum & Plafon',
  'Kusen & Pintu',
  'Cat & Finishing',
  'Waterproofing',
  'Instalasi Listrik',
  'Plumbing & Sanitair',
  'Las & Kanopi',
  'Pagar',
  'Paving & Taman',
  'Bongkaran',
] as const

export const STATUS_KERJA = {
  aktif: { label: 'Aktif', cls: 'bg-emerald-50 text-emerald-700' },
  peringatan: { label: 'Peringatan', cls: 'bg-amber-50 text-amber-800' },
  blacklist: { label: 'Blacklist', cls: 'bg-red-50 text-red-700' },
} as const

/** Satu kalimat rekening untuk WhatsApp/antrean bayar — ditulis dari kolom terstruktur. */
export function teksRekening(l: { bank_name?: string | null; account_number?: string | null; account_name?: string | null; bank_info?: string | null }) {
  if (l.account_number) return `${l.bank_name ?? ''} ${l.account_number}${l.account_name ? ` a.n. ${l.account_name}` : ''}`.trim()
  return l.bank_info ?? null
}

/** Sembunyikan aktivitas bawaan yang sudah punya salinan milik user. */
export function aktivitasEfektif<T extends { id: string; menggantikan_id?: string | null }>(rows: T[]): T[] {
  const diganti = new Set(rows.map((r) => r.menggantikan_id).filter(Boolean))
  return rows.filter((r) => !diganti.has(r.id))
}
