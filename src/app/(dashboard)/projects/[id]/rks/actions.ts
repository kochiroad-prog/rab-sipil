'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { templatRks, type BabRks, type PasalRks } from '@/lib/rks-dokumen'

type Hasil<T = undefined> = { ok: true; data?: T; pesan?: string } | { ok: false; error: string }
type Sb = Awaited<ReturnType<typeof createClient>>
const segar = (p: string) => {
  revalidatePath(`/projects/${p}/rks`)
  revalidatePath(`/projects/${p}`)
}

async function siapa(supabase: Sb) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>
  return String(meta.full_name || meta.name || user?.email || 'pengguna')
}

async function kepala(supabase: Sb, projectId: string) {
  const { data } = await supabase.from('project_rks').select('*').eq('project_id', projectId).maybeSingle()
  if (data) return data
  const { data: baru } = await supabase.from('project_rks').insert({ project_id: projectId }).select('*').single()
  return baru!
}

/** Setiap perubahan isi: catat log; bila RKS sudah disetujui, kembali ke draf (perlu disetujui ulang). */
async function catat(supabase: Sb, projectId: string, l: { pasal_id?: string | null; aksi: string; judul?: string | null; isi_lama?: string | null; isi_baru?: string | null; alasan?: string | null }) {
  const k = await kepala(supabase, projectId)
  const oleh = await siapa(supabase)
  await supabase.from('project_rks_log').insert({ project_id: projectId, versi: k.versi, oleh, ...l })
  if (k.status !== 'draft' && !['setujui', 'ajukan'].includes(l.aksi)) {
    await supabase.from('project_rks').update({ status: 'draft', updated_at: new Date().toISOString() }).eq('project_id', projectId)
    await supabase.from('project_rks_log').insert({ project_id: projectId, versi: k.versi, oleh, aksi: 'buka', judul: `RKS v${k.versi} dibuka kembali karena ada perubahan — perlu disetujui ulang` })
  } else {
    await supabase.from('project_rks').update({ updated_at: new Date().toISOString() }).eq('project_id', projectId)
  }
}

export async function terapkanPasal(projectId: string, pasal: PasalRks[], mode: 'tambah' | 'ganti', sumber: string, bab?: BabRks | null): Promise<Hasil> {
  const supabase = await createClient()
  const bersih = pasal.filter((p) => p.judul?.trim() && ['umum', 'administrasi', 'teknis', 'bahan'].includes(p.bab))
  if (!bersih.length) return { ok: false, error: 'Tidak ada pasal untuk dimasukkan' }
  if (mode === 'ganti') {
    let q = supabase.from('project_rks_pasal').delete().eq('project_id', projectId)
    if (bab) q = q.eq('bab', bab)
    await q
  }
  const { data: ada } = await supabase.from('project_rks_pasal').select('bab, urut').eq('project_id', projectId)
  const maks: Record<string, number> = {}
  for (const a of ada ?? []) maks[a.bab] = Math.max(maks[a.bab] ?? 0, a.urut)
  const oleh = await siapa(supabase)
  const baris = bersih.map((p) => ({ project_id: projectId, bab: p.bab, judul: p.judul.trim(), isi: (p.isi ?? '').trim(), urut: (maks[p.bab] = (maks[p.bab] ?? 0) + 1), diubah_oleh: oleh }))
  const { error } = await supabase.from('project_rks_pasal').insert(baris)
  if (error) return { ok: false, error: error.message }
  await catat(supabase, projectId, { aksi: mode === 'ganti' ? 'susun_ulang' : 'tambah', judul: `${baris.length} pasal ${mode === 'ganti' ? 'disusun ulang' : 'ditambahkan'}${bab ? ` (bab ${bab})` : ''} — ${sumber}` })
  segar(projectId)
  return { ok: true, pesan: `${baris.length} pasal dimasukkan.` }
}

export async function isiTemplat(projectId: string): Promise<Hasil> {
  const supabase = await createClient()
  const { data: p } = await supabase.from('projects').select('name, location, client_name').eq('id', projectId).maybeSingle()
  const { data: rab } = await supabase.from('rab_items').select('section').eq('project_id', projectId)
  const bagian = [...new Set((rab ?? []).map((r) => r.section?.trim()).filter(Boolean) as string[])]
  return terapkanPasal(projectId, templatRks({ nama: p?.name ?? 'Proyek', lokasi: p?.location ?? '', klien: p?.client_name ?? '', bagian }), 'ganti', 'templat standar GoStruc')
}

export async function simpanPasal(projectId: string, f: { id?: string; bab: BabRks; judul: string; isi: string; alasan?: string | null }): Promise<Hasil> {
  const supabase = await createClient()
  if (!f.judul.trim()) return { ok: false, error: 'Judul pasal wajib diisi' }
  const oleh = await siapa(supabase)
  if (f.id) {
    const { data: lama } = await supabase.from('project_rks_pasal').select('*').eq('id', f.id).maybeSingle()
    if (!lama) return { ok: false, error: 'Pasal tidak ditemukan' }
    if (lama.isi === f.isi && lama.judul === f.judul && lama.bab === f.bab) return { ok: true }
    const { error } = await supabase.from('project_rks_pasal').update({ bab: f.bab, judul: f.judul.trim(), isi: f.isi, diubah_oleh: oleh, updated_at: new Date().toISOString() }).eq('id', f.id)
    if (error) return { ok: false, error: error.message }
    await catat(supabase, projectId, { pasal_id: f.id, aksi: 'ubah', judul: f.judul, isi_lama: `${lama.judul}\n${lama.isi}`, isi_baru: `${f.judul}\n${f.isi}`, alasan: f.alasan ?? null })
  } else {
    const { data: ada } = await supabase.from('project_rks_pasal').select('urut').eq('project_id', projectId).eq('bab', f.bab).order('urut', { ascending: false }).limit(1)
    const { data, error } = await supabase.from('project_rks_pasal').insert({ project_id: projectId, bab: f.bab, judul: f.judul.trim(), isi: f.isi, urut: (ada?.[0]?.urut ?? 0) + 1, diubah_oleh: oleh }).select('id').single()
    if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
    await catat(supabase, projectId, { pasal_id: data.id, aksi: 'tambah', judul: f.judul, isi_baru: f.isi, alasan: f.alasan ?? null })
  }
  segar(projectId)
  return { ok: true }
}

export async function hapusPasal(projectId: string, id: string, alasan: string | null): Promise<Hasil> {
  const supabase = await createClient()
  const { data: lama } = await supabase.from('project_rks_pasal').select('*').eq('id', id).maybeSingle()
  if (!lama) return { ok: false, error: 'Tidak ditemukan' }
  const { error } = await supabase.from('project_rks_pasal').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  await catat(supabase, projectId, { pasal_id: id, aksi: 'hapus', judul: lama.judul, isi_lama: lama.isi, alasan })
  segar(projectId)
  return { ok: true }
}

export async function geserPasal(projectId: string, id: string, arah: -1 | 1): Promise<Hasil> {
  const supabase = await createClient()
  const { data: p } = await supabase.from('project_rks_pasal').select('id, bab, urut').eq('id', id).maybeSingle()
  if (!p) return { ok: false, error: 'Tidak ditemukan' }
  const { data: semua } = await supabase.from('project_rks_pasal').select('id, urut').eq('project_id', projectId).eq('bab', p.bab).order('urut')
  const arr = semua ?? []
  const i = arr.findIndex((x) => x.id === id)
  const j = i + arah
  if (j < 0 || j >= arr.length) return { ok: true }
  ;[arr[i], arr[j]] = [arr[j], arr[i]]
  for (let k = 0; k < arr.length; k++) await supabase.from('project_rks_pasal').update({ urut: k + 1 }).eq('id', arr[k].id)
  segar(projectId)
  return { ok: true }
}

export async function statusRksDok(projectId: string, aksi: 'ajukan' | 'setujui' | 'tolak', nama: string, catatan: string | null): Promise<Hasil> {
  const supabase = await createClient()
  const k = await kepala(supabase, projectId)
  const { count } = await supabase.from('project_rks_pasal').select('id', { count: 'exact', head: true }).eq('project_id', projectId)
  if (!count) return { ok: false, error: 'RKS masih kosong.' }
  if (aksi === 'setujui' && !nama.trim()) return { ok: false, error: 'Tulis nama yang menyetujui.' }
  const patch =
    aksi === 'ajukan'
      ? { status: 'diajukan' }
      : aksi === 'setujui'
        ? { status: 'disetujui', versi: k.versi + 1, disetujui_oleh: nama.trim(), disetujui_at: new Date().toISOString(), catatan }
        : { status: 'draft', catatan }
  const { error } = await supabase.from('project_rks').update({ ...patch, updated_at: new Date().toISOString() }).eq('project_id', projectId)
  if (error) return { ok: false, error: error.message }
  await supabase.from('project_rks_log').insert({
    project_id: projectId,
    versi: aksi === 'setujui' ? k.versi + 1 : k.versi,
    aksi: aksi === 'tolak' ? 'tolak' : aksi,
    judul: aksi === 'ajukan' ? 'RKS diajukan untuk persetujuan' : aksi === 'setujui' ? `RKS versi ${k.versi + 1} DISETUJUI oleh ${nama.trim()}` : `Pengajuan RKS dikembalikan oleh ${nama || 'pemeriksa'}`,
    alasan: catatan,
    oleh: await siapa(supabase),
  })
  segar(projectId)
  return { ok: true }
}

export async function simpanJudulRks(projectId: string, judul: string): Promise<Hasil> {
  const supabase = await createClient()
  await kepala(supabase, projectId)
  const { error } = await supabase.from('project_rks').update({ judul }).eq('project_id', projectId)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}
