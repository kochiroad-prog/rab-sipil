'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { nomorDokumen } from '@/lib/kontrak'
import { PENANDA, ambilSpkOmni, daftarSpkOmni, kirimSpkOmni, type SpkOmni } from '@/lib/omnisales'

type Hasil<T = undefined> = { ok: true; data?: T; pesan?: string } | { ok: false; error: string }
const segar = (p: string) => {
  for (const s of ['spk', 'tambah-kurang', 'bast', '']) revalidatePath(`/projects/${p}${s ? '/' + s : ''}`)
}
const pesanGalat = (e: unknown) => (e instanceof Error ? e.message : 'Gagal')

export type ItemSpk = { deskripsi: string; qty: number; satuan: string; harga_satuan: number; subtotal: number }
export type TerminSpk = { label: string; persen: number; syarat: string }
export type IsiSpk = {
  nomor: string
  tanggal: string
  pemberi_nama: string | null
  pemberi_jabatan: string | null
  pemberi_alamat: string | null
  pemberi_kontak: string | null
  penerima_nama: string | null
  penerima_jabatan: string | null
  nilai: number
  termasuk_ppn: boolean
  mulai: string | null
  selesai: string | null
  masa_pemeliharaan_hari: number
  retensi_pct: number
  termin: TerminSpk[]
  items: ItemSpk[]
  klausul: string | null
  catatan: string | null
  status: 'draft' | 'aktif' | 'selesai' | 'batal'
}

export async function buatSpk(projectId: string, isi: Partial<IsiSpk>): Promise<Hasil<{ id: string }>> {
  const supabase = await createClient()
  const { count } = await supabase.from('project_spk_kontrak').select('id', { count: 'exact', head: true }).eq('project_id', projectId)
  const { data, error } = await supabase
    .from('project_spk_kontrak')
    .insert({ project_id: projectId, nomor: isi.nomor || nomorDokumen('SPK', (count ?? 0) + 1), ...isi })
    .select('id')
    .single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
  segar(projectId)
  return { ok: true, data: { id: data.id } }
}

export async function simpanSpk(projectId: string, id: string, isi: IsiSpk): Promise<Hasil> {
  const supabase = await createClient()
  const items = isi.items.map((i) => ({ ...i, subtotal: Math.round(Number(i.qty) * Number(i.harga_satuan)) }))
  const totalPersen = isi.termin.reduce((s, t) => s + Number(t.persen), 0)
  if (isi.termin.length && Math.abs(totalPersen - 100) > 0.01) return { ok: false, error: `Jumlah termin ${totalPersen}% — harus 100%.` }
  const { error } = await supabase.from('project_spk_kontrak').update({ ...isi, items, updated_at: new Date().toISOString() }).eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

export async function hapusSpk(projectId: string, id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('project_spk_kontrak').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

// ---------------- OMNISALES ----------------
export async function cariSpkOmnisales(q: string): Promise<Hasil<SpkOmni[]>> {
  try {
    return { ok: true, data: await daftarSpkOmni(q) }
  } catch (e) {
    return { ok: false, error: pesanGalat(e) }
  }
}

function dariOmni(s: SpkOmni): Partial<IsiSpk> {
  return {
    nomor: s.nomor,
    tanggal: s.tanggal || new Date().toISOString().slice(0, 10),
    pemberi_nama: s.pihak_i?.nama || null,
    pemberi_jabatan: s.pihak_i?.jabatan || null,
    pemberi_alamat: s.pihak_i?.alamat || null,
    pemberi_kontak: s.cp_kontak || null,
    penerima_nama: s.pihak_ii?.nama || null,
    penerima_jabatan: s.pihak_ii?.jabatan || null,
    nilai: Number(s.biaya) || 0,
    termin: (s.termin ?? []).map((t) => ({ label: t.label, persen: Number(t.persen), syarat: t.syarat ?? '' })),
    items: (s.items ?? []).map((i) => ({ deskripsi: i.deskripsi, qty: Number(i.qty), satuan: i.satuan, harga_satuan: Number(i.harga_satuan), subtotal: Number(i.subtotal) })),
    catatan: (s.catatan ?? '').split('\n').filter((l) => !/^\[GoStruc:/.test(l.trim())).join('\n') || null,
    klausul: s.masa_pelaksanaan ? `Masa pelaksanaan: ${s.masa_pelaksanaan}` : null,
    status: s.status === 'batal' ? 'batal' : s.status === 'selesai' ? 'selesai' : s.status === 'aktif' ? 'aktif' : 'draft',
  }
}

/** Ambil SPK dari OMNISALES ke proyek ini (buat baru atau timpa SPK lokal yang dipilih). */
export async function tarikDariOmnisales(projectId: string, omniId: string, lokalId?: string | null): Promise<Hasil<{ id: string }>> {
  try {
    const s = await ambilSpkOmni(omniId)
    if (!s) return { ok: false, error: 'SPK tidak ditemukan di OMNISALES' }
    const supabase = await createClient()
    const isi = { ...dariOmni(s), omnisales_spk_id: s.id, omnisales_nomor: s.nomor, sinkron_at: new Date().toISOString() }
    let id = lokalId ?? null
    if (id) {
      const { error } = await supabase.from('project_spk_kontrak').update(isi).eq('id', id)
      if (error) return { ok: false, error: error.message }
    } else {
      const { data, error } = await supabase.from('project_spk_kontrak').insert({ project_id: projectId, ...isi, nomor: isi.nomor ?? s.nomor }).select('id').single()
      if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
      id = data.id
    }
    // tandai SPK di OMNISALES sebagai tertaut proyek ini
    if (!(s.catatan ?? '').includes(PENANDA(projectId))) await kirimSpkOmni({ catatan: [s.catatan, PENANDA(projectId)].filter(Boolean).join('\n') }, s.id)
    segar(projectId)
    return { ok: true, data: { id: id! }, pesan: `SPK ${s.nomor} diambil dari OMNISALES.` }
  } catch (e) {
    return { ok: false, error: pesanGalat(e) }
  }
}

/** Kirim SPK lokal ke OMNISALES (buat baru di sana, atau perbarui yang sudah tertaut). */
export async function kirimKeOmnisales(projectId: string, id: string): Promise<Hasil> {
  try {
    const supabase = await createClient()
    const { data: s } = await supabase.from('project_spk_kontrak').select('*').eq('id', id).maybeSingle()
    if (!s) return { ok: false, error: 'SPK tidak ditemukan' }
    const { data: p } = await supabase.from('projects').select('name, location').eq('id', projectId).maybeSingle()
    const hari = s.mulai && s.selesai ? Math.round((new Date(s.selesai).getTime() - new Date(s.mulai).getTime()) / 86400000) + 1 : null
    const payload: Partial<SpkOmni> = {
      nomor: s.omnisales_nomor || s.nomor,
      tanggal: s.tanggal,
      jenis_pekerjaan: 'Konstruksi',
      nama_proyek: p?.name ?? '',
      pihak_i: { nama: s.pemberi_nama ?? '', jabatan: s.pemberi_jabatan ?? '', alamat: s.pemberi_alamat ?? '', no_ktp: '' },
      pihak_ii: { nama: s.penerima_nama ?? '', jabatan: s.penerima_jabatan ?? '', alamat_kantor: '', no_ktp: '' },
      items: (s.items ?? []) as SpkOmni['items'],
      biaya: Number(s.nilai),
      masa_pelaksanaan: hari ? `${hari} hari kalender (${s.mulai} s/d ${s.selesai})` : '',
      termin: (s.termin ?? []) as SpkOmni['termin'],
      cp_kontak: s.pemberi_kontak ?? '',
      cp_nama: s.pemberi_nama ?? '',
      catatan: [s.catatan, PENANDA(projectId)].filter(Boolean).join('\n'),
      status: s.status,
    }
    const hasil = await kirimSpkOmni(payload, s.omnisales_spk_id)
    await supabase.from('project_spk_kontrak').update({ omnisales_spk_id: hasil.id, omnisales_nomor: hasil.nomor, sinkron_at: new Date().toISOString() }).eq('id', id)
    segar(projectId)
    return { ok: true, pesan: s.omnisales_spk_id ? `SPK di OMNISALES (${hasil.nomor}) diperbarui.` : `SPK dibuat di OMNISALES dengan nomor ${hasil.nomor}.` }
  } catch (e) {
    return { ok: false, error: pesanGalat(e) }
  }
}
