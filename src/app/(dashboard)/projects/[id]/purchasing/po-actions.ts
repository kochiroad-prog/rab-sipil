'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { periksaUangKeluar } from '@/lib/eksekusi-data'

type ItemPayload = { materialId: string | null; materialName: string; qty: number; unit: string; unitPrice: number }

export async function createPurchaseOrder(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const projectId = String(formData.get('project_id') ?? '')
  let supplierId = String(formData.get('supplier_id') ?? '').trim() || null
  let supplierName = String(formData.get('supplier_name') ?? '').trim() || null
  const retensiPct = Number(formData.get('retensi_pct') ?? 0)
  const itemsRaw = String(formData.get('items_json') ?? '[]')

  if (!projectId) return

  let items: ItemPayload[] = []
  try {
    items = JSON.parse(itemsRaw)
  } catch {
    return
  }
  if (!Array.isArray(items) || items.length === 0) return

  // PO adalah komitmen uang keluar — hanya untuk proyek yang sudah produksi.
  const gerbang = await periksaUangKeluar(supabase, [projectId])
  if (!gerbang.ok) throw new Error(gerbang.alasan)

  // Supplier diketik manual → pakai master yang namanya sama, atau daftarkan
  // ke menu Supplier. Material yang belum punya supplier ikut ditautkan supaya
  // PO berikutnya langsung terkelompok — user tinggal melengkapi kontaknya.
  if (!supplierId && supplierName && supplierName.toLowerCase() !== 'tanpa supplier') {
    const { data: ada } = await supabase.from('suppliers').select('id, name').ilike('name', supplierName).limit(1).maybeSingle()
    if (ada) {
      supplierId = ada.id
      supplierName = ada.name
    } else {
      const { data: baru } = await supabase
        .from('suppliers')
        .insert({ owner_id: user.id, name: supplierName, notes: 'Didaftarkan otomatis dari PO — lengkapi kota, telepon & rekening.' })
        .select('id')
        .single()
      supplierId = baru?.id ?? null
    }
    const idMaterial = items.map((it) => it.materialId).filter((x): x is string => !!x)
    if (supplierId && idMaterial.length) {
      await supabase.from('materials').update({ supplier_id: supplierId }).in('id', idMaterial).is('supplier_id', null)
    }
    revalidatePath('/suppliers')
    revalidatePath('/materials')
  }

  const totalAmount = items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0)

  const { data: po, error } = await supabase
    .from('purchase_orders')
    .insert({
      owner_id: user.id,
      project_id: projectId,
      supplier_id: supplierId,
      supplier_name: supplierName,
      retensi_pct: Number.isFinite(retensiPct) ? retensiPct : 0,
      total_amount: totalAmount,
      status: 'ordered',
    })
    .select('id')
    .single()

  if (error || !po) return

  const rows = items.map((it, idx) => ({
    po_id: po.id,
    material_id: it.materialId,
    material_name: it.materialName,
    qty: it.qty,
    unit: it.unit,
    unit_price: it.unitPrice,
    total: it.qty * it.unitPrice,
    sort: idx,
  }))
  await supabase.from('purchase_order_items').insert(rows)

  revalidatePath(`/projects/${projectId}/purchasing`)
}

export async function cancelPurchaseOrder(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  await supabase.from('purchase_orders').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath(`/projects/${projectId}/purchasing`)
}
