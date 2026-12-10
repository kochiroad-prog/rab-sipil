'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { KATEGORI_EXTRA, VARIABEL_RISIKO, type KategoriExtra } from '@/lib/mesin-harga'

type Hasil = { ok: true } | { ok: false, error: string }

const persen = (v: unknown, min = 0, max = 500) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100))
}

function segarkan(projectId: string) {
  revalidatePath(`/projects/${projectId}/harga`)
  revalidatePath(`/projects/${projectId}`)
  revalidatePath(`/projects/${projectId}/quotation`, 'layout')
}

const KOLOM_PENGATURAN = [
  'markup_material',
  'markup_upah',
  'markup_alat',
  'markup_lainnya',
  'fee_material_klien_pct',
  'overhead_kantor_pct',
  'contingency_pct',
  'margin_floor_pct',
  'target_margin_pct',
] as const

export async function simpanPengaturanHarga(projectId: string, nilai: Record<string, unknown>): Promise<Hasil> {
  const supabase = await createClient()
  const update: Record<string, number> = {}
  for (const k of KOLOM_PENGATURAN) {
    if (!(k in nilai)) continue
    const max = k === 'margin_floor_pct' || k === 'target_margin_pct' ? 95 : 500
    const v = persen(nilai[k], 0, max)
    if (v === null) return { ok: false, error: `Nilai ${k} tidak valid` }
    update[k] = v
  }
  const floor = update.margin_floor_pct
  const target = update.target_margin_pct
  if (floor !== undefined && target !== undefined && target < floor) {
    return { ok: false, error: 'Target margin tidak boleh di bawah batas bawah margin.' }
  }
  const { error } = await supabase.from('projects').update(update).eq('id', projectId)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}

export async function simpanRisiko(
  projectId: string,
  skor: Record<string, number>,
  saran?: { target_margin_pct: number; contingency_pct: number },
): Promise<Hasil> {
  const supabase = await createClient()
  const bersih: Record<string, number> = {}
  for (const v of VARIABEL_RISIKO) {
    const s = Number(skor[v.key])
    if (s === 1 || s === 2 || s === 3) bersih[v.key] = s
  }
  const update: Record<string, unknown> = { risiko: bersih }
  if (saran) {
    update.target_margin_pct = persen(saran.target_margin_pct, 0, 95)
    update.contingency_pct = persen(saran.contingency_pct, 0, 100)
  }
  const { error } = await supabase.from('projects').update(update).eq('id', projectId)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}

export async function setMaterialKlien(projectId: string, ids: string[], nilai: boolean): Promise<Hasil> {
  if (ids.length === 0) return { ok: true }
  const supabase = await createClient()
  const { error } = await supabase
    .from('rab_items')
    .update({ material_klien: nilai })
    .eq('project_id', projectId)
    .in('id', ids)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}

export type ExtraForm = {
  id?: string
  kategori: KategoriExtra
  name: string
  qty: number
  unit: string
  unit_cost: number
  markup_pct: number
  notes?: string | null
  equipment_id?: string | null
}

export async function simpanExtra(projectId: string, f: ExtraForm): Promise<Hasil> {
  if (!(f.kategori in KATEGORI_EXTRA)) return { ok: false, error: 'Kategori tidak dikenal' }
  const name = f.name?.trim()
  if (!name) return { ok: false, error: 'Nama biaya wajib diisi' }
  const qty = Number(f.qty)
  const unit_cost = Number(f.unit_cost)
  const markup_pct = persen(f.markup_pct)
  if (!(qty > 0)) return { ok: false, error: 'Jumlah harus lebih dari 0' }
  if (!(unit_cost >= 0)) return { ok: false, error: 'Biaya satuan tidak valid' }
  if (markup_pct === null) return { ok: false, error: 'Markup tidak valid' }

  const supabase = await createClient()
  const row = {
    project_id: projectId,
    kategori: f.kategori,
    name,
    qty,
    unit: f.unit?.trim() || 'ls',
    unit_cost,
    markup_pct,
    notes: f.notes?.trim() || null,
    equipment_id: f.kategori === 'sewa_alat' ? (f.equipment_id ?? null) : null,
    updated_at: new Date().toISOString(),
  }
  const { error } = f.id
    ? await supabase.from('project_cost_extras').update(row).eq('id', f.id).eq('project_id', projectId)
    : await supabase.from('project_cost_extras').insert(row)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}

export async function hapusExtra(projectId: string, id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('project_cost_extras').delete().eq('id', id).eq('project_id', projectId)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}

export async function catatNegosiasi(
  projectId: string,
  f: {
    permintaan_klien: string
    tekanan: 'rendah' | 'sedang' | 'tinggi'
    opsi_ditawarkan?: string
    hasil?: string
    harga_sebelum?: number | null
    harga_sesudah?: number | null
    margin_sesudah_pct?: number | null
  },
): Promise<Hasil> {
  const permintaan = f.permintaan_klien?.trim()
  if (!permintaan) return { ok: false, error: 'Tulis dulu apa yang diminta klien.' }
  const supabase = await createClient()
  const { error } = await supabase.from('negotiation_notes').insert({
    project_id: projectId,
    permintaan_klien: permintaan,
    tekanan: ['rendah', 'sedang', 'tinggi'].includes(f.tekanan) ? f.tekanan : 'sedang',
    opsi_ditawarkan: f.opsi_ditawarkan?.trim() || null,
    hasil: f.hasil?.trim() || null,
    harga_sebelum: f.harga_sebelum ?? null,
    harga_sesudah: f.harga_sesudah ?? null,
    margin_sesudah_pct: f.margin_sesudah_pct ?? null,
  })
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  return { ok: true }
}

// ------------------------------------------------------------------
// Spesifikasi material per proyek (merk, tipe, harga yang dipakai)
// ------------------------------------------------------------------

export type IsiSpekMaterial = {
  kunci: string
  nama_komponen: string
  satuan: string | null
  material_id: string | null
  merk: string | null
  spesifikasi: string | null
  harga: number | null
  supplier_id: string | null
  catatan: string | null
}

const teks = (v: unknown) => {
  const s = String(v ?? '').trim()
  return s ? s.slice(0, 500) : null
}

export async function simpanSpekMaterial(projectId: string, isi: IsiSpekMaterial): Promise<Hasil> {
  const supabase = await createClient()
  if (!isi.kunci || !isi.nama_komponen) return { ok: false, error: 'Material tidak dikenali' }
  let harga: number | null = null
  if (isi.harga !== null && isi.harga !== undefined && String(isi.harga) !== '') {
    const h = Number(isi.harga)
    if (!Number.isFinite(h) || h < 0) return { ok: false, error: 'Harga tidak valid' }
    harga = Math.round(h * 100) / 100
  }
  const { error } = await supabase.from('project_material_specs').upsert(
    {
      project_id: projectId,
      kunci: isi.kunci,
      nama_komponen: isi.nama_komponen,
      satuan: teks(isi.satuan),
      material_id: isi.material_id || null,
      merk: teks(isi.merk),
      spesifikasi: teks(isi.spesifikasi),
      harga,
      supplier_id: isi.supplier_id || null,
      catatan: teks(isi.catatan),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'project_id,kunci' },
  )
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  revalidatePath(`/projects/${projectId}/purchasing`)
  return { ok: true }
}

export async function hapusSpekMaterial(projectId: string, kunci: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('project_material_specs').delete().eq('project_id', projectId).eq('kunci', kunci)
  if (error) return { ok: false, error: error.message }
  segarkan(projectId)
  revalidatePath(`/projects/${projectId}/purchasing`)
  return { ok: true }
}

export type MaterialPilihan = {
  id: string
  name: string
  unit: string
  price: number
  brand: string | null
  specification: string | null
  supplier_id: string | null
  category?: string
}

/** Cari material dari database (bawaan + penyesuaian milik user) untuk dijadikan referensi. */
export async function cariMaterialReferensi(q: string, satuan?: string | null, kategori?: string | null): Promise<MaterialPilihan[]> {
  const supabase = await createClient()
  const kata = q.trim().replace(/[%,()]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4)
  let query = supabase
    .from('materials_v')
    .select('id, name, unit, price, brand, specification, supplier_id, category')
    .eq('disembunyikan', false)
    .limit(40)
  if (kategori) query = query.eq('category', kategori)
  for (const k of kata) query = query.or(`name.ilike.%${k}%,brand.ilike.%${k}%,specification.ilike.%${k}%`)
  const { data } = await query.order('name')
  const rows = (data ?? []).map((m) => ({ ...m, price: Number(m.price) }))
  if (satuan) {
    const s = satuan.toLowerCase().trim()
    rows.sort((a, b) => Number(b.unit.toLowerCase().trim() === s) - Number(a.unit.toLowerCase().trim() === s))
  }
  return rows
}
