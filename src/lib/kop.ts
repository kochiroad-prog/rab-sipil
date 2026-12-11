import type { CompanyProfile } from '@/types/database'
import type { Perusahaan } from '@/lib/pdf-gostruc'

/** Satu-satunya pemetaan Profil Perusahaan → kop surat PDF & pratinjau. */
export function kopDari(p: Partial<CompanyProfile> | null | undefined, cadangan = 'Nama Perusahaan Anda'): Perusahaan {
  const rekening =
    p?.bank_rekening && [p.bank_nama, p.bank_rekening, p.bank_atas_nama && `a.n. ${p.bank_atas_nama}`].filter(Boolean).join(' ')
  return {
    nama: p?.company_name || cadangan,
    alamat: p?.address,
    telepon: p?.phone,
    email: p?.email,
    logoUrl: p?.logo_url,
    website: p?.website,
    npwp: p?.npwp,
    catatanKaki: p?.catatan_kaki || (rekening ? `Rekening: ${rekening}` : null),
  }
}

/** Penanda tangan dokumen bawaan dari profil. */
export function ttdDari(p: Partial<CompanyProfile> | null | undefined, judul = 'Hormat kami,') {
  return {
    judul,
    nama: p?.penandatangan || p?.company_name || 'Nama Perusahaan Anda',
    jabatan: p?.penandatangan ? [p.jabatan_penandatangan, p.company_name].filter(Boolean).join(', ') : undefined,
  }
}
