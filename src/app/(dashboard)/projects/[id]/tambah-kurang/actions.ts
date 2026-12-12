'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { nomorDokumen } from '@/lib/kontrak'

type Hasil<T = undefined> = { ok: true; data?: T; pesan?: string } | { ok: false; error: string }
const segar = (p: string) => {
  revalidatePath(`/projects/${p}/tambah-kurang`)
  revalidatePath(`/projects/${p}/bast`)
  revalidatePath(`/projects/${p}`)
}

async function ccoBolehUbah(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data } = await supabase.from('project_cco').select('id, status, project_id').eq('id', id).maybeSingle()
  return data
}

export async function buatCco(projectId: string): Promise<Hasil<{ id: string }>> {
  const supabase = await createClient()
  const { count } = await supabase.from('project_cco').select('id', { count: 'exact', head: true }).eq('project_id', projectId)
  const { data, error } = await supabase
    .from('project_cco')
    .insert({ project_id: projectId, nomor: nomorDokumen('CCO', (count ?? 0) + 1), judul: `Pekerjaan tambah kurang ${(count ?? 0) + 1}` })
    .select('id')
    .single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
  segar(projectId)
  return { ok: true, data: { id: data.id } }
}

export async function simpanCco(
  projectId: string,
  id: string,
  f: { judul: string; nomor: string; tanggal: string; kategori: string; alasan: string | null; diminta_oleh: string | null; dampak_hari: number; foto_urls?: string[] },
): Promise<Hasil> {
  const supabase = await createClient()
  const c = await ccoBolehUbah(supabase, id)
  if (!c) return { ok: false, error: 'Tidak ditemukan' }
  if (c.status === 'disetujui') return { ok: false, error: 'CCO sudah disetujui — batalkan persetujuan dulu untuk mengubah.' }
  const { error } = await supabase.from('project_cco').update({ ...f, updated_at: new Date().toISOString() }).eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

export async function simpanItemCco(
  projectId: string,
  it: { id?: string; cco_id: string; jenis: 'tambah' | 'kurang'; rab_item_id: string | null; uraian: string; satuan: string; volume: number; harga_satuan: number; sumber_harga: 'kontrak' | 'baru'; catatan: string | null },
): Promise<Hasil> {
  const supabase = await createClient()
  const c = await ccoBolehUbah(supabase, it.cco_id)
  if (!c) return { ok: false, error: 'CCO tidak ditemukan' }
  if (c.status === 'disetujui') return { ok: false, error: 'CCO sudah disetujui — tidak bisa diubah.' }
  if (!it.uraian.trim()) return { ok: false, error: 'Uraian wajib diisi' }
  if (!(it.volume > 0)) return { ok: false, error: 'Volume harus lebih dari 0' }
  let rab: string | null = null
  if (it.rab_item_id && /^[0-9a-f-]{36}$/.test(it.rab_item_id)) {
    const { data: ada } = await supabase.from('rab_items').select('id').eq('id', it.rab_item_id).maybeSingle()
    rab = ada?.id ?? null
  }
  const baris = { ...it, rab_item_id: rab }
  let error
  if (it.id) ({ error } = await supabase.from('project_cco_items').update(baris).eq('id', it.id))
  else {
    const { count } = await supabase.from('project_cco_items').select('id', { count: 'exact', head: true }).eq('cco_id', it.cco_id)
    ;({ error } = await supabase.from('project_cco_items').insert({ ...baris, sort: (count ?? 0) + 1 }))
  }
  if (error) return { ok: false, error: error.message }
  await supabase.from('project_cco').update({ updated_at: new Date().toISOString() }).eq('id', it.cco_id)
  segar(projectId)
  return { ok: true }
}

export async function hapusItemCco(projectId: string, id: string, ccoId: string): Promise<Hasil> {
  const supabase = await createClient()
  const c = await ccoBolehUbah(supabase, ccoId)
  if (c?.status === 'disetujui') return { ok: false, error: 'CCO sudah disetujui' }
  const { error } = await supabase.from('project_cco_items').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

export async function ubahStatusCco(
  projectId: string,
  id: string,
  status: 'draft' | 'diajukan' | 'disetujui' | 'ditolak',
  oleh: string,
  catatan: string | null,
): Promise<Hasil> {
  const supabase = await createClient()
  const c = await ccoBolehUbah(supabase, id)
  if (!c) return { ok: false, error: 'Tidak ditemukan' }
  if (status === 'diajukan') {
    const { count } = await supabase.from('project_cco_items').select('id', { count: 'exact', head: true }).eq('cco_id', id)
    if (!count) return { ok: false, error: 'Tambahkan minimal satu item pekerjaan tambah/kurang sebelum diajukan.' }
  }
  if ((status === 'disetujui' || status === 'ditolak') && !oleh.trim()) return { ok: false, error: 'Tulis nama yang menyetujui/menolak.' }
  const putus = status === 'disetujui' || status === 'ditolak'
  const { error } = await supabase
    .from('project_cco')
    .update({
      status,
      diputus_oleh: putus ? oleh.trim() : null,
      diputus_at: putus ? new Date().toISOString() : null,
      catatan_putusan: putus ? catatan : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
  if (error) return { ok: false, error: error.message }
  await supabase.from('project_harga_log').insert({
    project_id: projectId,
    oleh: oleh || null,
    jenis: 'cco',
    uraian: `Tambah kurang ${status === 'diajukan' ? 'diajukan' : status === 'disetujui' ? 'DISETUJUI' : status === 'ditolak' ? 'ditolak' : 'dikembalikan ke draf'}`,
    alasan: catatan,
  })
  segar(projectId)
  return { ok: true }
}

export async function hapusCco(projectId: string, id: string): Promise<Hasil> {
  const supabase = await createClient()
  const c = await ccoBolehUbah(supabase, id)
  if (c?.status === 'disetujui') return { ok: false, error: 'CCO yang sudah disetujui tidak bisa dihapus — kembalikan ke draf dulu.' }
  const { error } = await supabase.from('project_cco').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}
