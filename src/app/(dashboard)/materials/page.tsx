import AlurMenu from '@/components/proyek/AlurMenu'
import { createClient } from '@/lib/supabase/server'
import type { Material, Supplier } from '@/types/database'
import MaterialsBrowser from '@/components/MaterialsBrowser'
import { fetchAllRows } from '@/lib/supabase-paginate'

export const metadata = { title: 'Database Material' }

export default async function MaterialsPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const { category, q } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const materials = await fetchAllRows<Material>((from, to) =>
    supabase.from('materials_v').select('*').order('name').range(from, to).returns<Material[]>(),
  )
  const { data: suppliers } = await supabase.from('suppliers').select('*').order('name').returns<Supplier[]>()

  // Berapa supplier pembanding per material (untuk lencana "3 toko")
  const { data: tag } = await supabase.from('material_suppliers').select('material_id, harga')
  const pembanding: Record<string, { n: number; termurah: number | null }> = {}
  for (const t of tag ?? []) {
    const p = (pembanding[t.material_id] ??= { n: 0, termurah: null })
    p.n++
    if (t.harga !== null && (p.termurah === null || Number(t.harga) < p.termurah)) p.termurah = Number(t.harga)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Database Material</h1>
        <AlurMenu langkah={[{ t: 'Material & harga', ini: true }, { t: 'Komposisi AHSP', href: '/ahsp' }, { t: 'RAB proyek', href: '/projects' }, { t: 'Harga & Margin' }, { t: 'Belanja / PO', href: '/purchasing' }]} />
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Katalog bahan konstruksi untuk AHSP, take-off, dan Purchasing. Semua material bisa disunting — material bawaan
          disimpan sebagai <b>penyesuaian milik Anda</b> (data bawaan tetap utuh dan bisa dikembalikan kapan saja).
        </p>
      </div>

      <MaterialsBrowser
        materials={materials}
        suppliers={suppliers ?? []}
        pembanding={pembanding}
        userId={user?.id}
        kategoriAwal={category ?? ''}
        cariAwal={q ?? ''}
      />
    </div>
  )
}
