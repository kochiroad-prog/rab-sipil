import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { rekapTakeoff, type MarkPustaka } from '@/lib/takeoff-pustaka'
import BoronganClient, { type DataBorongan } from '@/components/borongan/BoronganClient'

export const metadata = { title: 'Borongan Tukang' }

export default async function BoronganPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: project } = await supabase.from('projects').select('id, name, client_name, status').eq('id', id).maybeSingle()
  if (!project) notFound()

  const { data: sheets } = await supabase.from('borongan_sheets').select('*').eq('project_id', id).order('created_at', { ascending: false })
  const sheet = sheets?.[0] ?? null

  let data: DataBorongan | null = null
  if (sheet) {
    const [{ data: zona }, { data: items }] = await Promise.all([
      supabase.from('borongan_zona').select('*').eq('sheet_id', sheet.id).order('sort').order('kode'),
      supabase.from('borongan_items').select('*').eq('sheet_id', sheet.id).order('sort'),
    ])
    const ids = (items ?? []).map((i) => i.id)
    const { data: mats } = ids.length ? await supabase.from('borongan_materials').select('*').in('item_id', ids).order('sort') : { data: [] }

    // Verifikasi volume dari take-off (denah arsitek): ukuran yang ditautkan ke AHSP borongan.
    const [{ data: tsheets }, { data: marks }] = await Promise.all([
      supabase.from('takeoff_sheets').select('id, px_per_m').eq('project_id', id),
      supabase.from('takeoff_marks').select('id, sheet_id, tipe, label, points, tinggi, tebal, pengurang, ahsp_item_id, kategori, preset, params, tautan').eq('project_id', id),
    ])
    const skala = new Map((tsheets ?? []).map((s) => [s.id, s.px_per_m ? Number(s.px_per_m) : null]))
    const rekap = rekapTakeoff((marks ?? []) as unknown as (MarkPustaka & { sheet_id: string })[], (m) => skala.get(m.sheet_id) ?? null)
    const volumeUkur: Record<string, number> = {}
    for (const r of rekap) volumeUkur[r.ahsp_item_id] = r.volume

    let spk: { id: string; status: string; grand_total: number; spk_number: string | null } | null = null
    if (sheet.spk_id) {
      const { data: s } = await supabase.from('manpower_spk').select('id, status, grand_total, spk_number').eq('id', sheet.spk_id).maybeSingle()
      spk = s ? { ...s, grand_total: Number(s.grand_total) } : null
    }

    data = {
      sheet: { ...sheet, total_tulisan: sheet.total_tulisan == null ? null : Number(sheet.total_tulisan) },
      zona: (zona ?? []).map((z) => ({ ...z, total_tulisan: z.total_tulisan == null ? null : Number(z.total_tulisan) })),
      items: (items ?? []).map((i) => ({
        ...i,
        volume: Number(i.volume),
        harga_upah: i.harga_upah == null ? null : Number(i.harga_upah),
        total_tulisan: i.total_tulisan == null ? null : Number(i.total_tulisan),
      })),
      materials: (mats ?? []).map((m) => ({ ...m, koef: Number(m.koef), harga: Number(m.harga) })),
      volumeUkur,
      adaDenah: (tsheets ?? []).length > 0,
      spk,
    }
  }

  const { data: labours } = await supabase.from('labours').select('id, name').order('name')

  return (
    <div className="space-y-5">
      <Link href={`/projects/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} /> {project.name}
      </Link>
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900">Borongan Tukang</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Tukang menghitung upah borongan per item, estimator memeriksa hitungannya dan menambahkan material, lalu
          diterbitkan ke RAB. Begitu denah dari arsitek diunggah ke Take-off, volume tukang bisa diverifikasi di sini.
        </p>
      </div>
      <BoronganClient projectId={id} data={data} labours={labours ?? []} />
    </div>
  )
}
