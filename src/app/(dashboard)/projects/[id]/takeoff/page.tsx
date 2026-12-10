import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'
import type { AhspOption } from '@/components/AhspCombobox'
import TakeoffClient from '@/components/takeoff/TakeoffClient'
import type { MarkRow, SheetRow } from './actions'
import { KOLOM_LEMBAR } from '@/lib/takeoff-lantai'

export const metadata = { title: 'Take-off Visual' }

export default async function TakeoffPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: project } = await supabase.from('projects').select('id, name').eq('id', id).maybeSingle()
  if (!project) notFound()

  const [{ data: sheets }, { data: marks }] = await Promise.all([
    supabase.from('takeoff_sheets').select(KOLOM_LEMBAR).eq('project_id', id).order('sort_order'),
    supabase
      .from('takeoff_marks')
      .select('id, sheet_id, tipe, label, warna, points, tinggi, tebal, pengurang, ahsp_item_id, kategori, preset, params, tautan')
      .eq('project_id', id)
      .order('created_at'),
  ])

  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data: profil } = await supabase.from('company_profile').select('company_name, address, phone, email').eq('owner_id', user?.id ?? '').maybeSingle()
  const perusahaan = { nama: profil?.company_name || 'GoStruc', alamat: profil?.address, telepon: profil?.phone, email: profil?.email }

  type AhspRaw = { id: string; code: string | null; name: string; unit: string; unit_price: number; tkdn_percent: number; ahsp_categories: { name: string } | null }
  const ahspRaw = await fetchAllRows<AhspRaw>((from, to) =>
    supabase
      .from('ahsp_items')
      .select('id, code, name, unit, unit_price, tkdn_percent, ahsp_categories(name)')
      .order('name')
      .range(from, to)
      .returns<AhspRaw[]>(),
  )
  // AHSP [Borongan] hanya dari lembar borongan proyek ini (bukan proyek lain), urut Zona A, B, C …
  const { data: lembarB } = await supabase.from('borongan_sheets').select('id').eq('project_id', id)
  const { data: itemB } = lembarB?.length
    ? await supabase.from('borongan_items').select('ahsp_item_id').in('sheet_id', lembarB.map((l) => l.id)).not('ahsp_item_id', 'is', null)
    : { data: [] as { ahsp_item_id: string | null }[] }
  const boronganIni = new Set((itemB ?? []).map((i) => i.ahsp_item_id))
  const urutBorongan = (a: AhspRaw, b: AhspRaw) => {
    const ka = /^BRG-/.test(a.code ?? '') ? a.code! : null
    const kb = /^BRG-/.test(b.code ?? '') ? b.code! : null
    if (ka && kb) {
      const [, za, na] = ka.split('-')
      const [, zb, nb] = kb.split('-')
      return za.length - zb.length || za.localeCompare(zb) || Number(na) - Number(nb)
    }
    return a.name.localeCompare(b.name, 'id')
  }
  const ahspItems: AhspOption[] = ahspRaw
    .filter((a) => !/^BRG-/.test(a.code ?? '') || boronganIni.has(a.id))
    .sort(urutBorongan)
    .map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    unit: a.unit,
    unit_price: a.unit_price,
    tkdn_percent: a.tkdn_percent,
    category_name: a.ahsp_categories?.name ?? null,
  }))

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/projects/${id}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft size={15} /> {project.name}
        </Link>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-slate-900">Take-off Visual</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Ukur langsung di atas denah — dinding, lantai, plat, panjang, dan jumlah — lihat hasilnya sebagai 3D di samping,
          lalu kirim volumenya ke RAB. Tidak perlu lagi menghitung manual satu per satu dari gambar.
        </p>
      </div>
      <TakeoffClient
        projectId={id}
        sheetsAwal={(sheets ?? []) as SheetRow[]}
        marksAwal={(marks ?? []) as MarkRow[]}
        ahspItems={ahspItems}
        proyek={project.name}
        perusahaan={perusahaan}
      />
    </div>
  )
}
