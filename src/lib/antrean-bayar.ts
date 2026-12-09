import type { SupabaseClient } from '@supabase/supabase-js'
import { bolehUangKeluar } from '@/lib/kesiapan'
import { penahanTermin, spkBolehDibayar, urutkanTermin } from '@/lib/tahap-spk'

export type ItemBayar = {
  id: string
  jenis: 'po' | 'termin'
  judul: string
  sub: string
  proyek: string
  projectId: string
  amount: number
  kunci: string | null
  rekening: string | null
  telepon: string | null
  bonus?: boolean
  /** untuk PO: dikelompokkan per supplier saat bayar */
  supplier?: string
  status: string
}

/**
 * Satu antrean pembayaran (material PO + upah termin) dengan alasan kunci yang SAMA
 * dengan penjaga server — dipakai halaman Pembayaran desktop & layar Keuangan di HP.
 */
export async function muatAntreanBayar(supabase: SupabaseClient) {
  const [{ data: pos }, { data: spks }] = await Promise.all([
    supabase
      .from('purchase_orders')
      .select('id, po_number, supplier_name, supplier_id, total_amount, invoice_amount, invoice_number, status, project_id, po_date')
      .in('status', ['ordered', 'invoiced'])
      .order('po_date', { ascending: true }),
    supabase
      .from('manpower_spk')
      .select('id, spk_number, worker_name, worker_phone, status, project_id, labour_id')
      .in('status', ['final', 'agreed', 'in_progress', 'done']),
  ])
  const spkList = spks ?? []
  const { data: termins } = spkList.length
    ? await supabase
        .from('labour_termins')
        .select('id, spk_id, description, amount, status, sort, created_at, is_bonus, is_retensi, worker_name')
        .in('spk_id', spkList.map((s) => s.id))
    : { data: [] as never[] }

  const projectIds = [...new Set([...(pos ?? []).map((p) => p.project_id), ...spkList.map((s) => s.project_id)])]
  const { data: projects } = projectIds.length
    ? await supabase.from('projects').select('id, name, status').in('id', projectIds)
    : { data: [] as { id: string; name: string; status: string }[] }
  const proyek = new Map((projects ?? []).map((p) => [p.id, p]))

  const labourIds = [...new Set(spkList.map((s) => s.labour_id).filter(Boolean))] as string[]
  const { data: labours } = labourIds.length
    ? await supabase.from('labours').select('id, phone, bank_info').in('id', labourIds)
    : { data: [] as { id: string; phone: string | null; bank_info: string | null }[] }
  const lab = new Map((labours ?? []).map((l) => [l.id, l]))

  const supplierIds = [...new Set((pos ?? []).map((p) => p.supplier_id).filter(Boolean))] as string[]
  const { data: sups } = supplierIds.length
    ? await supabase.from('suppliers').select('id, phone, bank_name, account_number, account_name').in('id', supplierIds)
    : { data: [] as { id: string; phone: string | null; bank_name: string | null; account_number: string | null; account_name: string | null }[] }
  const sup = new Map((sups ?? []).map((s) => [s.id, s]))

  const item: ItemBayar[] = []

  for (const p of pos ?? []) {
    const pr = proyek.get(p.project_id)
    const kunci = !pr || !bolehUangKeluar(pr.status) ? 'Proyek belum produksi' : p.status !== 'invoiced' ? 'Menunggu invoice supplier' : null
    item.push({
      id: p.id,
      jenis: 'po',
      judul: p.supplier_name ?? 'Tanpa supplier',
      sub: `${p.po_number}${p.invoice_number ? ` · inv. ${p.invoice_number}` : ''}`,
      proyek: pr?.name ?? '-',
      projectId: p.project_id,
      amount: Number(p.invoice_amount ?? p.total_amount),
      kunci,
      rekening: (() => {
        const s = p.supplier_id ? sup.get(p.supplier_id) : undefined
        return s?.account_number ? `${s.bank_name ?? ''} ${s.account_number} a.n. ${s.account_name ?? ''}`.trim() : null
      })(),
      telepon: p.supplier_id ? (sup.get(p.supplier_id)?.phone ?? null) : null,
      supplier: p.supplier_name ?? 'Tanpa supplier',
      status: p.status,
    })
  }

  for (const s of spkList) {
    const pr = proyek.get(s.project_id)
    const milik = (termins ?? []).filter((t) => t.spk_id === s.id)
    for (const t of urutkanTermin(milik.filter((x) => x.status === 'pending'))) {
      let kunci: string | null = null
      if (!spkBolehDibayar(s.status)) kunci = 'SPK belum disepakati'
      else if (!pr || !bolehUangKeluar(pr.status)) kunci = 'Proyek belum produksi'
      else {
        const pen = penahanTermin(milik, t.id)
        if (pen) kunci = `Menunggu "${pen.description ?? 'termin sebelumnya'}" lunas`
      }
      const l = s.labour_id ? lab.get(s.labour_id) : undefined
      item.push({
        id: t.id,
        jenis: 'termin',
        judul: s.worker_name ?? t.worker_name ?? '-',
        sub: `${s.spk_number} · ${t.description ?? 'Termin'}`,
        proyek: pr?.name ?? '-',
        projectId: s.project_id,
        amount: Number(t.amount),
        kunci,
        rekening: l?.bank_info ?? null,
        telepon: l?.phone ?? s.worker_phone ?? null,
        bonus: t.is_bonus,
        status: t.status,
      })
    }
  }

  const siap = item.filter((i) => !i.kunci)
  return {
    item,
    ringkas: {
      siap: siap.reduce((a, i) => a + i.amount, 0),
      siapN: siap.length,
      terkunci: item.filter((i) => i.kunci).reduce((a, i) => a + i.amount, 0),
      terkunciN: item.filter((i) => i.kunci).length,
    },
  }
}
