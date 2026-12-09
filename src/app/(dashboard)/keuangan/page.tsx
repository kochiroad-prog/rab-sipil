import { createClient } from '@/lib/supabase/server'
import { muatAntreanBayar } from '@/lib/antrean-bayar'
import KeuanganHp from '@/components/keuangan/KeuanganHp'

export const metadata = { title: 'Keuangan' }

export default async function KeuanganPage() {
  const supabase = await createClient()
  const [antrean, { data: projects }, { data: riwayatTermin }, { data: riwayatPo }] = await Promise.all([
    muatAntreanBayar(supabase),
    supabase.from('projects').select('id, name, status').in('status', ['draft', 'active']).order('created_at', { ascending: false }),
    supabase.from('labour_termins').select('id, worker_name, description, amount, paid_at, proof_url').eq('status', 'paid').order('paid_at', { ascending: false }).limit(15),
    supabase.from('purchase_payments').select('id, supplier_name, total_amount, paid_at, proof_url').order('paid_at', { ascending: false }).limit(15),
  ])
  const riwayat = [
    ...(riwayatTermin ?? []).map((t) => ({ id: t.id, judul: t.worker_name ?? '-', sub: t.description ?? 'Termin', amount: Number(t.amount), at: t.paid_at as string, bukti: t.proof_url, jenis: 'Upah' })),
    ...(riwayatPo ?? []).map((p) => ({ id: p.id, judul: p.supplier_name ?? '-', sub: 'Pembayaran PO', amount: Number(p.total_amount), at: p.paid_at as string, bukti: p.proof_url, jenis: 'Material' })),
  ]
    .filter((r) => r.at)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 20)

  return <KeuanganHp item={antrean.item} ringkas={antrean.ringkas} projects={projects ?? []} riwayat={riwayat} />
}
