/**
 * Klien integrasi OMNISALES (server saja). OMNISALES menyimpan SPK perusahaan Gostruc;
 * GoStruc membaca & mengirim SPK lewat API rahasia bersama:
 *   OMNISALES_URL                (bawaan https://omnisales-tau.vercel.app)
 *   GOSTRUC_INTEGRATION_SECRET   (nilai sama di env Vercel OMNISALES & GoStruc)
 */
export type BoqOmni = { deskripsi: string; qty: number; satuan: string; harga_satuan: number; subtotal: number }
export type TerminOmni = { label: string; persen: number; syarat: string }
export type SpkOmni = {
  id: string
  nomor: string
  tanggal: string
  jenis_pekerjaan: string
  nama_proyek: string
  pihak_i: { nama: string; jabatan: string; alamat: string; no_ktp: string }
  pihak_ii: { nama: string; jabatan: string; alamat_kantor: string; no_ktp: string }
  items: BoqOmni[]
  biaya: number
  masa_pelaksanaan: string
  termin: TerminOmni[]
  rekening: string
  cp_nama: string
  cp_kontak: string
  catatan: string
  status: 'draft' | 'aktif' | 'selesai' | 'batal'
  created_at: string
}

export const omnisalesSiap = () => Boolean(process.env.GOSTRUC_INTEGRATION_SECRET)
const dasar = () => (process.env.OMNISALES_URL || 'https://omnisales-tau.vercel.app').replace(/\/$/, '')

async function panggil<T>(path: string, init?: RequestInit): Promise<T> {
  const rahasia = process.env.GOSTRUC_INTEGRATION_SECRET
  if (!rahasia) throw new Error('Integrasi OMNISALES belum aktif: isi GOSTRUC_INTEGRATION_SECRET di Environment Variables Vercel (GoStruc & OMNISALES).')
  const r = await fetch(`${dasar()}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-gostruc-secret': rahasia, ...(init?.headers ?? {}) },
    cache: 'no-store',
  })
  const j = await r.json().catch(() => ({ error: `OMNISALES ${r.status}` }))
  if (!r.ok) throw new Error(`OMNISALES: ${j.error ?? r.status}`)
  return j as T
}

export async function daftarSpkOmni(q = ''): Promise<SpkOmni[]> {
  const j = await panggil<{ data: SpkOmni[] }>(`/api/integrasi/gostruc/spk?q=${encodeURIComponent(q)}`)
  return j.data
}
export async function ambilSpkOmni(id: string): Promise<SpkOmni | null> {
  const j = await panggil<{ data: SpkOmni[] }>(`/api/integrasi/gostruc/spk?id=${encodeURIComponent(id)}`)
  return j.data[0] ?? null
}
export async function kirimSpkOmni(spk: Partial<SpkOmni>, id?: string | null): Promise<SpkOmni> {
  const j = await panggil<{ data: SpkOmni }>(`/api/integrasi/gostruc/spk`, { method: 'POST', body: JSON.stringify({ id: id || undefined, spk }) })
  return j.data
}
export const PENANDA = (projectId: string) => `[GoStruc:${projectId}]`
