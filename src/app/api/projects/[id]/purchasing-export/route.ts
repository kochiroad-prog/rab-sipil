import { terapkanSpekKeBelanja } from '@/lib/rincian-material'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildPurchasingWorkbook } from '@/lib/export-purchasing'
import { aggregateMaterials } from '@/lib/takeoff-sipil'
import type { Project, RabItem, AhspComponent, Material } from '@/types/database'
import { fetchAllRows } from '@/lib/supabase-paginate'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: project } = await supabase.from('projects').select('*').eq('id', id).single<Project>()
  if (!project) return NextResponse.json({ error: 'Proyek tidak ditemukan' }, { status: 404 })

  const { data: rabItems } = await supabase
    .from('rab_items')
    .select('*')
    .eq('project_id', id)
    .returns<RabItem[]>()

  const ahspItemIds = Array.from(
    new Set((rabItems ?? []).map((it) => it.ahsp_item_id).filter((v): v is string => !!v))
  )

  let componentsByAhspItem = new Map<string, AhspComponent[]>()
  if (ahspItemIds.length > 0) {
    const { data: components } = await supabase
      .from('ahsp_components')
      .select('*')
      .in('ahsp_item_id', ahspItemIds)
      .eq('component_type', 'material')
      .returns<AhspComponent[]>()

    componentsByAhspItem = new Map()
    for (const c of components ?? []) {
      const arr = componentsByAhspItem.get(c.ahsp_item_id) ?? []
      arr.push(c)
      componentsByAhspItem.set(c.ahsp_item_id, arr)
    }
  }

  const materials = await fetchAllRows<Material>((from, to) =>
    supabase.from('materials_v').select('*').range(from, to).returns<Material[]>(),
  )

  const { data: spekRaw } = await supabase
    .from('project_material_specs')
    .select('kunci, harga, merk, spesifikasi, material_id, supplier_id, catatan, koreksi_qty')
    .eq('project_id', id)
  const spek = (spekRaw ?? []).map((s) => ({ ...s, harga: s.harga === null ? null : Number(s.harga), koreksi_qty: Number(s.koreksi_qty) || 0 }))
  const koreksi = new Map(spek.filter((s) => s.koreksi_qty).map((s) => [s.kunci, s.koreksi_qty]))
  const rows = terapkanSpekKeBelanja(
    aggregateMaterials((rabItems ?? []).filter((r) => !r.material_klien && !r.material_pemborong), componentsByAhspItem, materials, koreksi),
    spek,
  )

  const wb = buildPurchasingWorkbook(project, rows)
  const buffer = await wb.xlsx.writeBuffer()
  const filename = `Purchasing_${project.name.replace(/[^a-zA-Z0-9]+/g, '_')}.xlsx`

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
