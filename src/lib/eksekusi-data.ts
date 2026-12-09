import type { SupabaseClient } from '@supabase/supabase-js'
import { muatDataHarga } from '@/lib/mesin-harga-data'
import { hitungHarga, KELOMPOK_LABEL, type HasilHarga, type KelompokRingkas } from '@/lib/mesin-harga'
import { bacaPilar, bolehUangKeluar, pilarBelum, type BarisKontrol } from '@/lib/kesiapan'

/** Semua fakta pilar kesiapan produksi untuk satu proyek (satu pintu: halaman & server action). */
export async function muatKesiapan(supabase: SupabaseClient, projectId: string) {
  const data = await muatDataHarga(supabase, projectId)
  if (!data) return null
  const harga = hitungHarga(data.baris, data.extras, data.set)

  const [{ count: diterima }, { data: spk }, { data: incomes }] = await Promise.all([
    supabase.from('quotations').select('*', { count: 'exact', head: true }).eq('project_id', projectId).eq('status', 'diterima'),
    supabase.from('manpower_spk').select('status').eq('project_id', projectId),
    supabase.from('project_incomes').select('amount').eq('project_id', projectId),
  ])

  const totalUangMasuk = (incomes ?? []).reduce((a, r) => a + Number(r.amount), 0)
  const pilar = bacaPilar(
    {
      jumlahBarisRab: data.baris.filter((b) => b.volume > 0).length,
      hargaJual: harga.harga_jual,
      marginPct: harga.margin_pct,
      marginFloorPct: data.set.margin_floor_pct,
      penawaranDiterima: diterima ?? 0,
      spk: spk ?? [],
      totalUangMasuk,
    },
    projectId,
  )
  return { data, harga, pilar, totalUangMasuk }
}

/**
 * Penjaga SEMUA jalur uang keluar (bayar termin, buat PO, bayar PO).
 * Pesan menyebut pilar mana yang belum — bukan cuma "belum produksi".
 */
export async function periksaUangKeluar(supabase: SupabaseClient, projectIds: string[]) {
  const ids = [...new Set(projectIds.filter(Boolean))]
  if (ids.length === 0) return { ok: false as const, alasan: 'Proyek tidak dikenal.' }
  const { data: projects } = await supabase.from('projects').select('id, name, status').in('id', ids)
  for (const id of ids) {
    const p = projects?.find((x) => x.id === id)
    if (!p) return { ok: false as const, alasan: 'Proyek tidak ditemukan.' }
    if (!bolehUangKeluar(p.status)) {
      const k = await muatKesiapan(supabase, id)
      const belum = k ? pilarBelum(k.pilar).map((x) => x.label) : []
      return {
        ok: false as const,
        alasan:
          `Proyek "${p.name}" belum masuk produksi — uang belum boleh keluar.` +
          (belum.length ? ` Pilar yang belum: ${belum.join(', ')}.` : ' Semua pilar sudah terpenuhi; tekan "Mulai Produksi" di halaman Produksi.'),
      }
    }
  }
  return { ok: true as const }
}

/** Anggaran (HPP mesin harga) vs komitmen vs realisasi per komponen. */
export async function muatKontrolBiaya(supabase: SupabaseClient, projectId: string, harga: HasilHarga) {
  const [{ data: pos }, { data: spks }, { data: termins }, { data: incomes }] = await Promise.all([
    supabase.from('purchase_orders').select('total_amount, invoice_amount, status').eq('project_id', projectId),
    supabase.from('manpower_spk').select('id, grand_total, status').eq('project_id', projectId),
    supabase.from('labour_termins').select('amount, status, is_bonus').eq('project_id', projectId),
    supabase.from('project_incomes').select('amount').eq('project_id', projectId),
  ])

  const poAktif = (pos ?? []).filter((p) => p.status !== 'cancelled')
  const nilaiPo = (p: { total_amount: number; invoice_amount: number | null }) => Number(p.invoice_amount ?? p.total_amount)
  const komitMaterial = poAktif.reduce((a, p) => a + nilaiPo(p), 0)
  const realMaterial = poAktif.filter((p) => p.status === 'paid').reduce((a, p) => a + nilaiPo(p), 0)

  const spkTerikat = (spks ?? []).filter((s) => s.status !== 'draft' && s.status !== 'cancelled')
  const komitUpah = spkTerikat.reduce((a, s) => a + Number(s.grand_total), 0)
  const realUpah = (termins ?? []).filter((t) => t.status === 'paid').reduce((a, t) => a + Number(t.amount), 0)

  const per = harga.per_kelompok
  const baris: BarisKontrol[] = (Object.keys(per) as KelompokRingkas[])
    .filter((k) => k !== 'lainnya' || per.lainnya.hpp > 0)
    .map((k) => ({
      key: k,
      label: KELOMPOK_LABEL[k],
      anggaran: per[k].hpp,
      komitmen: k === 'material' ? komitMaterial : k === 'upah' ? komitUpah : null,
      realisasi: k === 'material' ? realMaterial : k === 'upah' ? realUpah : null,
    }))

  const uangMasuk = (incomes ?? []).reduce((a, r) => a + Number(r.amount), 0)
  const uangKeluar = realMaterial + realUpah
  return { baris, uangMasuk, uangKeluar, kas: uangMasuk - uangKeluar }
}
