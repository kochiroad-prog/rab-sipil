'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { notifyWa } from '@/lib/wa-notify'

type Hasil = { ok: true } | { ok: false; error: string }

export type LaporanForm = {
  tanggal: string
  cuaca: string
  catatan: string
  kendala: string
  foto_urls: string[]
  hadir: { spk_id: string; hadir: boolean }[]
  volumes: { spk_item_id: string; volume: number; lolos_qc: boolean; catatan?: string }[]
}

/** Satu laporan per proyek per tanggal — menyimpan ulang tanggal yang sama memperbarui, bukan menggandakan. */
export async function simpanLaporan(projectId: string, f: LaporanForm): Promise<Hasil> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal)) return { ok: false, error: 'Tanggal tidak valid.' }
  if (f.tanggal > new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)) {
    return { ok: false, error: 'Laporan tidak boleh untuk tanggal yang belum terjadi.' }
  }
  const supabase = await createClient()

  // Pastikan item & SPK benar-benar milik proyek ini (bukan sekadar percaya kiriman browser).
  const { data: spks } = await supabase.from('manpower_spk').select('id').eq('project_id', projectId)
  const spkIds = new Set((spks ?? []).map((s) => s.id))
  const { data: items } = spkIds.size
    ? await supabase.from('manpower_spk_items').select('id, spk_id').in('spk_id', [...spkIds])
    : { data: [] as { id: string; spk_id: string }[] }
  const itemIds = new Set((items ?? []).map((i) => i.id))

  const { data: rep, error } = await supabase
    .from('daily_reports')
    .upsert(
      {
        project_id: projectId,
        tanggal: f.tanggal,
        cuaca: f.cuaca?.trim() || null,
        catatan: f.catatan?.trim() || null,
        kendala: f.kendala?.trim() || null,
        foto_urls: (f.foto_urls ?? []).filter(Boolean).slice(0, 12),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'project_id,tanggal' },
    )
    .select('id')
    .single()
  if (error || !rep) return { ok: false, error: error?.message ?? 'Gagal menyimpan laporan' }

  await supabase.from('daily_report_hadir').delete().eq('report_id', rep.id)
  const hadir = f.hadir.filter((h) => spkIds.has(h.spk_id)).map((h) => ({ report_id: rep.id, spk_id: h.spk_id, hadir: !!h.hadir }))
  if (hadir.length) {
    const { error: e } = await supabase.from('daily_report_hadir').insert(hadir)
    if (e) return { ok: false, error: e.message }
  }

  await supabase.from('daily_report_volumes').delete().eq('report_id', rep.id)
  const vols = f.volumes
    .filter((v) => itemIds.has(v.spk_item_id) && Number(v.volume) > 0)
    .map((v) => ({ report_id: rep.id, spk_item_id: v.spk_item_id, volume: Number(v.volume), lolos_qc: !!v.lolos_qc, catatan: v.catatan?.trim() || null }))
  if (vols.length) {
    const { error: e } = await supabase.from('daily_report_volumes').insert(vols)
    if (e) return { ok: false, error: e.message }
  }

  const { data: p } = await supabase.from('projects').select('name').eq('id', projectId).maybeSingle()
  const gagal = vols.filter((v) => !v.lolos_qc).length
  await notifyWa(
    'laporan_harian',
    `Laporan harian ${f.tanggal}\n${p?.name ?? ''}\nCuaca: ${f.cuaca || '-'} · Hadir: ${hadir.filter((h) => h.hadir).length}/${hadir.length}` +
      `\nVolume tercatat: ${vols.length} item${gagal ? ` · ${gagal} GAGAL QC` : ''}` +
      (f.kendala?.trim() ? `\nKendala: ${f.kendala.trim()}` : ''),
  )

  revalidatePath(`/projects/${projectId}/laporan-harian`)
  revalidatePath(`/projects/${projectId}/manpower/spk`, 'layout')
  return { ok: true }
}
