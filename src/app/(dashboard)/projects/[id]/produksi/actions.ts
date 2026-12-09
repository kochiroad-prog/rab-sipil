'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { muatKesiapan } from '@/lib/eksekusi-data'
import { pilarBelum, siapProduksi } from '@/lib/kesiapan'
import { notifyWa, rp } from '@/lib/wa-notify'

type Hasil = { ok: true } | { ok: false; error: string }

function segarkan(projectId: string) {
  revalidatePath(`/projects/${projectId}/produksi`)
  revalidatePath(`/projects/${projectId}`)
  revalidatePath('/dashboard')
}

export async function tambahUangMasuk(
  projectId: string,
  f: { tanggal: string; jenis: string; amount: number; note?: string; proof_url?: string | null },
): Promise<Hasil> {
  const amount = Number(f.amount)
  if (!(amount > 0)) return { ok: false, error: 'Nominal harus lebih dari 0.' }
  const jenis = ['dp', 'termin', 'pelunasan', 'lainnya'].includes(f.jenis) ? f.jenis : 'lainnya'
  const supabase = await createClient()
  const { error } = await supabase.from('project_incomes').insert({
    project_id: projectId,
    tanggal: f.tanggal || new Date().toISOString().slice(0, 10),
    jenis,
    amount,
    note: f.note?.trim() || null,
    proof_url: f.proof_url || null,
  })
  if (error) return { ok: false, error: error.message }
  const { data: p } = await supabase.from('projects').select('name').eq('id', projectId).maybeSingle()
  await notifyWa('pembayaran_berhasil', `Uang masuk dari klien\nProyek: ${p?.name ?? '-'}\nJenis: ${jenis.toUpperCase()}\nJumlah: ${rp(amount)}`)
  segarkan(projectId)
  return { ok: true }
}

export async function hapusUangMasuk(projectId: string, id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { data: p } = await supabase.from('projects').select('status').eq('id', projectId).maybeSingle()
  const { count } = await supabase.from('project_incomes').select('*', { count: 'exact', head: true }).eq('project_id', projectId)
  // Menghapus satu-satunya uang masuk pada proyek yang sudah produksi akan membuat pilar DP
  // berbohong ke belakang. Koreksi dengan menambah baris, bukan menghapus.
  if (p?.status === 'active' && (count ?? 0) <= 1) {
    return { ok: false, error: 'Proyek sudah produksi — uang masuk terakhir tidak bisa dihapus. Catat koreksi sebagai baris baru.' }
  }
  const { error } = await supabase.from('project_incomes').delete().eq('id', id).eq('project_id', projectId)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}

/** Satu-satunya jalan ke status produksi ('active'). Pilar diperiksa ulang di server. */
export async function mulaiProduksi(projectId: string): Promise<Hasil> {
  const supabase = await createClient()
  const k = await muatKesiapan(supabase, projectId)
  if (!k) return { ok: false, error: 'Proyek tidak ditemukan.' }
  if (k.data.project.status === 'active') return { ok: true }
  if (!siapProduksi(k.pilar)) {
    return { ok: false, error: `Belum bisa mulai produksi. Pilar yang belum: ${pilarBelum(k.pilar).map((p) => p.label).join(', ')}.` }
  }
  const potret = {
    pada: new Date().toISOString(),
    pilar: k.pilar.map((p) => ({ key: p.key, detail: p.detail })),
    harga_jual: k.harga.harga_jual,
    total_biaya: k.harga.total_biaya,
    margin_pct: Math.round(k.harga.margin_pct * 100) / 100,
    per_kelompok: k.harga.per_kelompok,
    uang_masuk: k.totalUangMasuk,
  }
  const { error } = await supabase
    .from('projects')
    .update({ status: 'active', produksi_mulai_at: new Date().toISOString(), produksi_potret: potret })
    .eq('id', projectId)
  if (error) return { ok: false, error: error.message }
  await notifyWa(
    'spk_disetujui',
    `Proyek masuk PRODUKSI\n${k.data.project.name}\nHarga jual: ${rp(k.harga.harga_jual)}\nMargin: ${potret.margin_pct}%`,
  )
  segarkan(projectId)
  return { ok: true }
}

export async function ubahStatusSelesai(projectId: string, status: 'done' | 'archived'): Promise<Hasil> {
  const supabase = await createClient()
  const { data: p } = await supabase.from('projects').select('status').eq('id', projectId).maybeSingle()
  if (status === 'done' && p?.status !== 'active') return { ok: false, error: 'Hanya proyek yang sedang produksi yang bisa ditandai selesai.' }
  const { error } = await supabase.from('projects').update({ status }).eq('id', projectId)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}
