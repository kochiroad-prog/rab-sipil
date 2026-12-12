'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { CHECKLIST_BAST, hitungBast, nomorDokumen, type BastRingkas } from '@/lib/kontrak'
import { muatKontrak } from '@/lib/kontrak-data'

type Hasil<T = undefined> = { ok: true; data?: T; pesan?: string } | { ok: false; error: string }
const segar = (p: string) => {
  revalidatePath(`/projects/${p}/bast`)
  revalidatePath(`/projects/${p}`)
}

async function sebelumnya(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string) {
  const { data } = await supabase.from('project_bast').select('id, jenis, status, progres_pct, nilai_tagihan, retensi_nominal, tanggal').eq('project_id', projectId)
  return (data ?? []).map((b) => ({ ...b, progres_pct: Number(b.progres_pct), nilai_tagihan: Number(b.nilai_tagihan), retensi_nominal: Number(b.retensi_nominal) })) as BastRingkas[]
}

export async function buatBast(projectId: string, jenis: 'tahap' | 'pho' | 'fho', progresPct: number): Promise<Hasil<{ id: string }>> {
  const supabase = await createClient()
  const k = await muatKontrak(supabase, projectId)
  const lalu = await sebelumnya(supabase, projectId)
  const sah = lalu.filter((b) => b.status !== 'batal')
  if (jenis === 'fho' && !sah.some((b) => b.jenis === 'pho')) return { ok: false, error: 'FHO hanya bisa dibuat setelah ada BAST PHO (serah terima pertama).' }
  if (jenis !== 'fho' && sah.some((b) => b.jenis === 'pho')) return { ok: false, error: 'Sudah ada PHO — pekerjaan sudah diserahkan 100%. Lanjutkan dengan FHO setelah masa pemeliharaan.' }
  const progresLalu = Math.max(0, ...sah.filter((b) => b.jenis !== 'fho').map((b) => b.progres_pct))
  if (jenis === 'tahap' && progresPct <= progresLalu) return { ok: false, error: `Progres harus lebih dari BAST sebelumnya (${progresLalu}%).` }
  const retensiPct = k.spk ? Number(k.spk.retensi_pct) : 5
  const h = hitungBast({ jenis, progresPct, nilaiKontrak: k.rekap.akhir, retensiPct, sebelumnya: lalu })
  const kode = jenis === 'tahap' ? 'BAST' : jenis === 'pho' ? 'BAST-PHO' : 'BAST-FHO'
  const { profil } = await (await import('@/lib/kontrak-data')).profilPerusahaan(supabase)
  const { data, error } = await supabase
    .from('project_bast')
    .insert({
      project_id: projectId,
      jenis,
      nomor: nomorDokumen(kode, lalu.length + 1),
      progres_pct: h.progres,
      nilai_kontrak: k.rekap.akhir,
      nilai_diserahkan: h.diserahkan,
      nilai_tagihan: h.tagihan,
      retensi_pct: jenis === 'fho' ? 0 : retensiPct,
      retensi_nominal: h.retensi,
      masa_pemeliharaan_hari: jenis === 'pho' ? (k.spk?.masa_pemeliharaan_hari ?? 90) : null,
      pihak_pertama: k.spk?.pemberi_nama || k.project?.client_name || null,
      jabatan_pertama: k.spk?.pemberi_jabatan || 'Pemilik Pekerjaan',
      pihak_kedua: k.spk?.penerima_nama || profil?.penandatangan || null,
      jabatan_kedua: k.spk?.penerima_jabatan || profil?.jabatan_penandatangan || null,
      checklist: CHECKLIST_BAST[jenis].map((t) => ({ t, ok: false })),
    })
    .select('id')
    .single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
  segar(projectId)
  return { ok: true, data: { id: data.id } }
}

export async function simpanBast(
  projectId: string,
  id: string,
  f: { nomor: string; tanggal: string; progres_pct: number; pihak_pertama: string | null; jabatan_pertama: string | null; pihak_kedua: string | null; jabatan_kedua: string | null; checklist: { t: string; ok: boolean }[]; catatan: string | null; masa_pemeliharaan_hari: number | null; foto_urls: string[] },
): Promise<Hasil> {
  const supabase = await createClient()
  const { data: b } = await supabase.from('project_bast').select('*').eq('id', id).maybeSingle()
  if (!b) return { ok: false, error: 'Tidak ditemukan' }
  if (b.status === 'ditandatangani') return { ok: false, error: 'BAST sudah ditandatangani — batalkan tanda tangan dulu untuk mengubah.' }
  const k = await muatKontrak(supabase, projectId)
  const lalu = await sebelumnya(supabase, projectId)
  const h = hitungBast({ jenis: b.jenis, progresPct: f.progres_pct, nilaiKontrak: k.rekap.akhir, retensiPct: Number(b.retensi_pct), sebelumnya: lalu, abaikanId: id })
  const { error } = await supabase
    .from('project_bast')
    .update({ ...f, progres_pct: h.progres, nilai_kontrak: k.rekap.akhir, nilai_diserahkan: h.diserahkan, nilai_tagihan: h.tagihan, retensi_nominal: h.retensi, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

export async function statusBast(projectId: string, id: string, status: 'draft' | 'ditandatangani' | 'batal'): Promise<Hasil> {
  const supabase = await createClient()
  if (status === 'ditandatangani') {
    const { data: b } = await supabase.from('project_bast').select('checklist, jenis').eq('id', id).maybeSingle()
    const belum = ((b?.checklist ?? []) as { t: string; ok: boolean }[]).filter((c) => !c.ok)
    if (belum.length) return { ok: false, error: `Masih ada ${belum.length} butir pemeriksaan belum dicentang: ${belum.map((x) => x.t).join('; ')}` }
  }
  const { error } = await supabase
    .from('project_bast')
    .update({ status, ditandatangani_at: status === 'ditandatangani' ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) return { ok: false, error: error.message }
  if (status === 'ditandatangani') {
    const { data: b } = await supabase.from('project_bast').select('jenis').eq('id', id).maybeSingle()
    if (b?.jenis === 'fho') await supabase.from('projects').update({ status: 'done' }).eq('id', projectId)
  }
  segar(projectId)
  return { ok: true }
}

export async function hapusBast(projectId: string, id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { data: b } = await supabase.from('project_bast').select('status').eq('id', id).maybeSingle()
  if (b?.status === 'ditandatangani') return { ok: false, error: 'BAST yang sudah ditandatangani tidak bisa dihapus — batalkan dulu.' }
  const { error } = await supabase.from('project_bast').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}
