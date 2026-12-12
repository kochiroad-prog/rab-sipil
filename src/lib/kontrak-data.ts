/**
 * Data kontrak proyek dari database (server). Nilai kontrak awal diambil berurutan:
 * SPK kontrak aktif → penawaran terakhir (diterima diutamakan) → harga jual RAB.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { muatDataHarga } from '@/lib/mesin-harga-data'
import { hitungHarga } from '@/lib/mesin-harga'
import { rekapKontrak, type Cco } from '@/lib/kontrak'

export type BarisKontrak = { ref: string; section: string; name: string; unit: string; volume: number; harga_satuan: number }

export async function muatKontrak(supabase: SupabaseClient, projectId: string) {
  const data = await muatDataHarga(supabase, projectId)
  const { data: spkList } = await supabase.from('project_spk_kontrak').select('*').eq('project_id', projectId).neq('status', 'batal').order('created_at', { ascending: false })
  const spk = (spkList ?? [])[0] ?? null
  const { data: qs } = await supabase.from('quotations').select('id, quote_number, status, discount_percent, created_at').eq('project_id', projectId).order('created_at', { ascending: false })
  const q = (qs ?? []).find((x) => x.status === 'accepted') ?? (qs ?? [])[0] ?? null
  const diskonPct = Number(q?.discount_percent) || 0

  let baris: BarisKontrak[] = []
  let nilaiPenawaran = 0
  let ppnPct = 0
  if (data) {
    const h = hitungHarga(data.baris, data.extras, data.set, { diskon_pct: diskonPct })
    const faktor = 1 - diskonPct / 100
    baris = h.baris.map((b) => ({ ref: b.ref, section: b.section, name: b.name, unit: b.unit, volume: b.volume, harga_satuan: Math.round(b.harga_satuan * faktor) }))
    nilaiPenawaran = h.harga_setelah_diskon
    ppnPct = Number(data.set.ppn_percent) || 0
  }

  const nilaiAwal = spk && Number(spk.nilai) > 0 ? Number(spk.nilai) : nilaiPenawaran
  const sumber: 'spk' | 'penawaran' | 'rab' = spk && Number(spk.nilai) > 0 ? 'spk' : q ? 'penawaran' : 'rab'

  const { data: ccoRaw } = await supabase.from('project_cco').select('*, project_cco_items(*)').eq('project_id', projectId).order('created_at', { ascending: true })
  const cco = (ccoRaw ?? []).map((c) => ({
    ...c,
    items: ((c.project_cco_items ?? []) as Record<string, unknown>[])
      .sort((a, b) => Number(a.sort) - Number(b.sort))
      .map((i) => ({ ...i, volume: Number(i.volume), harga_satuan: Number(i.harga_satuan) })),
  })) as unknown as (Cco & Record<string, unknown>)[]
  const rekap = rekapKontrak(nilaiAwal, cco)

  return { project: data?.project ?? null, spk, penawaran: q, diskonPct, ppnPct, baris, nilaiPenawaran, nilaiAwal, sumber, cco, rekap }
}

export async function profilPerusahaan(supabase: SupabaseClient) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data } = await supabase.from('company_profile').select('*').eq('owner_id', user?.id ?? '').maybeSingle()
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>
  return { user, profil: data, namaUser: String(data?.penandatangan || meta.full_name || meta.name || user?.email || '') }
}
