import AlurMenu from '@/components/proyek/AlurMenu'
import { createClient } from '@/lib/supabase/server'
import type { Supplier } from '@/types/database'
import SuppliersClient from '@/components/SuppliersClient'

export const metadata = { title: 'Database Supplier' }

export default async function SuppliersPage() {
  const supabase = await createClient()

  const { data: suppliers } = await supabase.from('suppliers').select('*').order('name').returns<Supplier[]>()

  // Berapa material yang ditag ke tiap supplier (supplier utama + daftar pembanding harga).
  const per = new Map<string, Set<string>>()
  const tambah = (sup: string, mat: string) => {
    if (!per.has(sup)) per.set(sup, new Set())
    per.get(sup)!.add(mat)
  }
  const { data: utama } = await supabase.from('materials_v').select('id, supplier_id').not('supplier_id', 'is', null)
  for (const m of utama ?? []) if (m.supplier_id) tambah(m.supplier_id, m.id)
  const { data: tag } = await supabase.from('material_suppliers').select('supplier_id, material_id')
  for (const t of tag ?? []) tambah(t.supplier_id, t.material_id)
  const jumlah = Object.fromEntries([...per].map(([k, v]) => [k, v.size]))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Database Supplier</h1>
        <AlurMenu langkah={[{ t: 'Supplier & rekening', ini: true }, { t: 'Material (supplier utama)', href: '/materials' }, { t: 'PO proyek', href: '/purchasing' }, { t: 'Pembayaran', href: '/purchasing/pembayaran' }]} />
        <p className="mt-1 text-sm text-slate-500">
          Toko, depo, distributor, dan penyedia jasa. Rekening yang dicatat di sini dipakai saat membayar PO.
        </p>
      </div>
      <SuppliersClient suppliers={suppliers ?? []} jumlahMaterial={jumlah} />
    </div>
  )
}
