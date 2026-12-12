import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'
import type { AhspOption } from '@/components/AhspCombobox'
import UkurImpor from '@/components/proyek/UkurImpor'
import VisionEstimator from '@/components/VisionEstimator'

export const metadata = { title: 'Ukur volume' }

/** Tab Impor CAD/SKP & Foto AI dari "Ukur volume". Tanpa ?tab → Take-off (alat utama). */
export default async function UkurPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params
  const { tab } = await searchParams
  if (tab !== 'impor' && tab !== 'foto') redirect(`/projects/${id}/takeoff`)
  const supabase = await createClient()
  const { data: project } = await supabase.from('projects').select('id, name').eq('id', id).maybeSingle()
  if (!project) notFound()

  type Raw = { id: string; code: string | null; name: string; unit: string; unit_price: number; tkdn_percent: number; ahsp_categories: { name: string } | null }
  const raw = await fetchAllRows<Raw>((from, to) =>
    supabase.from('ahsp_items').select('id, code, name, unit, unit_price, tkdn_percent, ahsp_categories(name)').order('name').range(from, to).returns<Raw[]>(),
  )
  const ahspItems: AhspOption[] = raw.map((a) => ({ id: a.id, code: a.code, name: a.name, unit: a.unit, unit_price: a.unit_price, tkdn_percent: a.tkdn_percent, category_name: a.ahsp_categories?.name ?? null }))

  return (
    <div className="space-y-4">
      {tab === 'impor' ? (
        <>
          <div>
            <h1 className="font-display text-3xl font-semibold text-slate-900">Impor CAD / SketchUp</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-500">
              Baca garis & layer dari file AutoCAD (DXF) atau model SketchUp, cocokkan ke AHSP, lalu kirim volumenya ke RAB.
              Untuk denah PDF/gambar, pakai tab Take-off denah.
            </p>
          </div>
          <UkurImpor projectId={id} ahspItems={ahspItems} />
        </>
      ) : (
        <>
          <div>
            <h1 className="font-display text-3xl font-semibold text-slate-900">Foto lapangan (AI)</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-500">
              Unggah foto kondisi lapangan atau sketsa, jawab beberapa pertanyaan, dan AI menyusun draf pekerjaan + volume perkiraan.
              Draf selalu diperiksa dulu sebelum masuk RAB.
            </p>
          </div>
          <VisionEstimator projectId={id} ahspItems={ahspItems} />
        </>
      )}
    </div>
  )
}
