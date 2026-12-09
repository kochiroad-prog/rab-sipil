import type { SupabaseClient } from '@supabase/supabase-js'
import type { Project, ProjectCostExtra, RabItem } from '@/types/database'
import { fetchAllRows } from '@/lib/supabase-paginate'
import {
  rincianDariAhsp,
  type BarisRabInput,
  type ExtraInput,
  type PengaturanHarga,
} from '@/lib/mesin-harga'

/** Ambil pengaturan harga dari baris proyek. */
export function pengaturanDariProyek(p: Project): PengaturanHarga {
  return {
    markup_material: Number(p.markup_material),
    markup_upah: Number(p.markup_upah),
    markup_alat: Number(p.markup_alat),
    markup_lainnya: Number(p.markup_lainnya),
    fee_material_klien_pct: Number(p.fee_material_klien_pct),
    overhead_kantor_pct: Number(p.overhead_kantor_pct),
    contingency_pct: Number(p.contingency_pct),
    margin_floor_pct: Number(p.margin_floor_pct),
    target_margin_pct: Number(p.target_margin_pct),
    ppn_percent: Number(p.ppn_percent),
  }
}

type KomponenRow = { ahsp_item_id: string; component_type: string; coefficient: number; unit_price: number }

/**
 * Satu pintu memuat semua bahan mesin harga untuk sebuah proyek.
 * Dipakai halaman Harga & Margin DAN surat penawaran — supaya angka
 * yang dilihat estimator sama persis dengan yang dikirim ke klien.
 */
export async function muatDataHarga(supabase: SupabaseClient, projectId: string) {
  const { data: project } = await supabase.from('projects').select('*').eq('id', projectId).single<Project>()
  if (!project) return null

  const rab = await fetchAllRows<RabItem>((from, to) =>
    supabase
      .from('rab_items')
      .select('*')
      .eq('project_id', projectId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .range(from, to)
      .returns<RabItem[]>(),
  )

  const { data: extrasRaw } = await supabase
    .from('project_cost_extras')
    .select('*')
    .eq('project_id', projectId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
    .returns<ProjectCostExtra[]>()

  const ahspIds = [...new Set(rab.map((r) => r.ahsp_item_id).filter((x): x is string => !!x))]
  const hargaAhsp = new Map<string, number>()
  const komponen = new Map<string, KomponenRow[]>()

  for (let i = 0; i < ahspIds.length; i += 150) {
    const potong = ahspIds.slice(i, i + 150)
    const { data: items } = await supabase.from('ahsp_items').select('id, unit_price').in('id', potong)
    for (const it of items ?? []) hargaAhsp.set(it.id, Number(it.unit_price))
    const rows = await fetchAllRows<KomponenRow>((from, to) =>
      supabase
        .from('ahsp_components')
        .select('ahsp_item_id, component_type, coefficient, unit_price')
        .in('ahsp_item_id', potong)
        .range(from, to)
        .returns<KomponenRow[]>(),
    )
    for (const k of rows) {
      if (!komponen.has(k.ahsp_item_id)) komponen.set(k.ahsp_item_id, [])
      komponen.get(k.ahsp_item_id)!.push(k)
    }
  }

  const baris: BarisRabInput[] = rab.map((r) => ({
    id: r.id,
    section: r.section,
    name: r.name,
    unit: r.unit,
    volume: Number(r.volume),
    unit_price: Number(r.unit_price),
    material_klien: !!r.material_klien,
    rincian: r.ahsp_item_id
      ? rincianDariAhsp(Number(r.unit_price), hargaAhsp.get(r.ahsp_item_id) ?? 0, komponen.get(r.ahsp_item_id) ?? [])
      : null,
  }))

  const extras: ExtraInput[] = (extrasRaw ?? []).map((e) => ({
    id: e.id,
    kategori: e.kategori,
    name: e.name,
    qty: Number(e.qty),
    unit: e.unit,
    unit_cost: Number(e.unit_cost),
    markup_pct: Number(e.markup_pct),
  }))

  return { project, set: pengaturanDariProyek(project), baris, extras, extrasRaw: extrasRaw ?? [] }
}
