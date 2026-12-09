'use server'

import { payPurchaseOrders } from './actions'
import { payTermin } from '../upah-kerja/actions'
import { revalidatePath } from 'next/cache'

type Hasil = { ok: true } | { ok: false; error: string }

/** Versi bertipe dari aksi bayar (dipakai layar HP) — penjaganya tetap di aksi aslinya. */
export async function bayarTermin(id: string, proofUrl: string | null, note: string): Promise<Hasil> {
  const fd = new FormData()
  fd.set('id', id)
  if (proofUrl) fd.set('proof_url', proofUrl)
  if (note) fd.set('note', note)
  try {
    await payTermin(fd)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Gagal membayar termin.' }
  }
  revalidatePath('/keuangan')
  revalidatePath('/purchasing/pembayaran')
  return { ok: true }
}

export async function bayarPo(poIds: string[], supplierName: string, total: number, proofUrl: string | null, note: string): Promise<Hasil> {
  const fd = new FormData()
  poIds.forEach((p) => fd.append('po_ids', p))
  fd.set('supplier_name', supplierName)
  fd.set('total_amount', String(total))
  if (proofUrl) fd.set('proof_url', proofUrl)
  if (note) fd.set('note', note)
  try {
    await payPurchaseOrders(fd)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Gagal membayar PO.' }
  }
  revalidatePath('/keuangan')
  return { ok: true }
}
