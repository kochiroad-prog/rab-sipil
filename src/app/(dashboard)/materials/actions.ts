'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

type Hasil = { ok: true; id?: string; catatan?: string } | { ok: false; error: string }

function numOrNull(formData: FormData, key: string) {
  const v = formData.get(key)
  if (v === null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const teks = (f: FormData, k: string, max = 500) => {
  const v = String(f.get(k) ?? '').trim()
  return v ? v.slice(0, max) : null
}

function segarkan() {
  revalidatePath('/materials')
  revalidatePath('/suppliers')
}

/** Semua field yang boleh diisi dari form material — satu daftar untuk insert, update, dan penyesuaian. */
function fieldDariForm(f: FormData) {
  const aliasesRaw = String(f.get('aliases') ?? '').trim()
  const kategori = teks(f, 'category_baru', 60)?.toLowerCase().replace(/\s+/g, '_') ?? teks(f, 'category', 60) ?? 'lainnya'
  return {
    category: kategori,
    kind: teks(f, 'kind', 20) ?? 'bulk',
    code: teks(f, 'code', 40),
    name: teks(f, 'name', 200) ?? '',
    unit: teks(f, 'unit', 30) ?? '',
    price: Math.max(0, Number(f.get('price') ?? 0) || 0),
    waste_pct: Math.max(0, Number(f.get('waste_pct') ?? 0) || 0),
    tkdn_percent: Math.min(100, Math.max(0, Number(f.get('tkdn_percent') ?? 0) || 0)),
    length_mm: numOrNull(f, 'length_mm'),
    sheet_width_mm: numOrNull(f, 'sheet_width_mm'),
    sheet_height_mm: numOrNull(f, 'sheet_height_mm'),
    thickness_mm: numOrNull(f, 'thickness_mm'),
    coverage_per_unit: numOrNull(f, 'coverage_per_unit'),
    minimum_stock: Math.max(0, Number(f.get('minimum_stock') ?? 0) || 0),
    aliases: aliasesRaw ? aliasesRaw.split(',').map((s) => s.trim()).filter(Boolean) : null,
    brand: teks(f, 'brand', 120),
    specification: teks(f, 'specification'),
    supplier_id: teks(f, 'supplier_id', 40),
    image_url: teks(f, 'image_url', 1000),
    purchase_url: teks(f, 'purchase_url', 1000),
  }
}

/**
 * Simpan material. Tiga jalur:
 * - baru → baris materials milik user
 * - milik user → update baris itu
 * - material bawaan (owner_id null) → TIDAK disentuh; perubahan disimpan di material_overrides
 *   milik user. Bawaan dipakai bersama semua akun, jadi menyuntingnya langsung akan
 *   mengubah harga orang lain — dan RLS memang menolaknya tanpa galat (nol baris).
 */
export async function simpanMaterial(formData: FormData): Promise<Hasil> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir, silakan login ulang' }

  const isi = fieldDariForm(formData)
  if (!isi.name) return { ok: false, error: 'Nama material wajib diisi' }
  if (!isi.unit) return { ok: false, error: 'Satuan wajib diisi' }
  const diameter = numOrNull(formData, 'diameter_mm')
  const konsumsi = numOrNull(formData, 'consumption_per_m2')
  const id = String(formData.get('id') ?? '')

  if (!id) {
    const { data, error } = await supabase
      .from('materials')
      .insert({ ...isi, diameter_mm: diameter, consumption_per_m2: konsumsi, owner_id: user.id })
      .select('id')
      .single()
    if (error) return { ok: false, error: error.message }
    await catatHarga(supabase, data.id, null, isi.price, 'material baru')
    segarkan()
    return { ok: true, id: data.id }
  }

  const { data: lama } = await supabase.from('materials_v').select('owner_id, price').eq('id', id).maybeSingle()
  if (!lama) return { ok: false, error: 'Material tidak ditemukan' }
  const hargaLama = Number(lama.price)

  if (lama.owner_id === user.id) {
    const { error } = await supabase
      .from('materials')
      .update({ ...isi, diameter_mm: diameter, consumption_per_m2: konsumsi, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) return { ok: false, error: error.message }
  } else {
    const { error } = await supabase
      .from('material_overrides')
      .upsert({ ...isi, owner_id: user.id, material_id: id, updated_at: new Date().toISOString() }, { onConflict: 'owner_id,material_id' })
    if (error) return { ok: false, error: error.message }
  }
  if (Math.abs(hargaLama - isi.price) > 0.001) await catatHarga(supabase, id, hargaLama, isi.price, 'edit material')
  segarkan()
  return { ok: true, id, catatan: lama.owner_id === user.id ? undefined : 'Disimpan sebagai penyesuaian Anda atas material bawaan.' }
}

async function catatHarga(
  supabase: Awaited<ReturnType<typeof createClient>>,
  materialId: string,
  lama: number | null,
  baru: number,
  sumber: string,
  supplierId: string | null = null,
) {
  await supabase.from('material_price_history').insert({ material_id: materialId, harga_lama: lama, harga_baru: baru, sumber, supplier_id: supplierId })
}

/** Ubah harga saja (klik di tabel). Lewat jalur yang sama dengan simpanMaterial. */
export async function ubahHargaMaterial(id: string, price: number): Promise<Hasil> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir' }
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: 'Harga tidak valid' }
  const { data: lama } = await supabase.from('materials_v').select('owner_id, price').eq('id', id).maybeSingle()
  if (!lama) return { ok: false, error: 'Material tidak ditemukan' }
  if (lama.owner_id === user.id) {
    const { error } = await supabase.from('materials').update({ price, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) return { ok: false, error: error.message }
  } else {
    const { error } = await supabase
      .from('material_overrides')
      .upsert({ owner_id: user.id, material_id: id, price, updated_at: new Date().toISOString() }, { onConflict: 'owner_id,material_id' })
    if (error) return { ok: false, error: error.message }
  }
  await catatHarga(supabase, id, Number(lama.price), price, 'edit harga')
  segarkan()
  return { ok: true }
}

/** Material milik sendiri dihapus; material bawaan hanya disembunyikan dari daftar Anda. */
export async function hapusMaterial(id: string): Promise<Hasil> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir' }
  const { data: m } = await supabase.from('materials').select('owner_id').eq('id', id).maybeSingle()
  if (!m) return { ok: false, error: 'Material tidak ditemukan' }
  if (m.owner_id === user.id) {
    const { error } = await supabase.from('materials').delete().eq('id', id)
    if (error)
      return {
        ok: false,
        error: error.code === '23503' ? 'Material ini masih dipakai (AHSP/gudang/PO). Sembunyikan saja, jangan dihapus.' : error.message,
      }
  } else {
    const { error } = await supabase
      .from('material_overrides')
      .upsert({ owner_id: user.id, material_id: id, disembunyikan: true, updated_at: new Date().toISOString() }, { onConflict: 'owner_id,material_id' })
    if (error) return { ok: false, error: error.message }
  }
  segarkan()
  return { ok: true }
}

export async function tampilkanLagi(id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('material_overrides').update({ disembunyikan: false }).eq('material_id', id)
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

/** Buang semua penyesuaian Anda — kembali ke data bawaan. */
export async function kembalikanKeBawaan(id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('material_overrides').delete().eq('material_id', id)
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

// ------------------------------------------------------------------
// Banyak supplier per material + riwayat harga
// ------------------------------------------------------------------

export type TagSupplier = { id: string; supplier_id: string; harga: number | null; catatan: string | null; diperbarui_at: string }
export type RiwayatHarga = { id: string; harga_lama: number | null; harga_baru: number; sumber: string | null; supplier_id: string | null; dicatat_at: string }

export async function detailMaterial(id: string): Promise<{ tag: TagSupplier[]; riwayat: RiwayatHarga[] }> {
  const supabase = await createClient()
  const [{ data: tag }, { data: riwayat }] = await Promise.all([
    supabase.from('material_suppliers').select('id, supplier_id, harga, catatan, diperbarui_at').eq('material_id', id).order('harga', { ascending: true }),
    supabase
      .from('material_price_history')
      .select('id, harga_lama, harga_baru, sumber, supplier_id, dicatat_at')
      .eq('material_id', id)
      .order('dicatat_at', { ascending: false })
      .limit(20),
  ])
  return {
    tag: (tag ?? []).map((t) => ({ ...t, harga: t.harga === null ? null : Number(t.harga) })),
    riwayat: (riwayat ?? []).map((r) => ({ ...r, harga_lama: r.harga_lama === null ? null : Number(r.harga_lama), harga_baru: Number(r.harga_baru) })),
  }
}

export async function simpanTagSupplier(materialId: string, supplierId: string, harga: number | null, catatan: string | null): Promise<Hasil> {
  const supabase = await createClient()
  if (!supplierId) return { ok: false, error: 'Pilih supplier' }
  if (harga !== null && (!Number.isFinite(harga) || harga < 0)) return { ok: false, error: 'Harga tidak valid' }
  const { data: lama } = await supabase.from('material_suppliers').select('harga').eq('material_id', materialId).eq('supplier_id', supplierId).maybeSingle()
  const { error } = await supabase
    .from('material_suppliers')
    .upsert(
      { material_id: materialId, supplier_id: supplierId, harga, catatan: catatan?.trim() || null, diperbarui_at: new Date().toISOString() },
      { onConflict: 'owner_id,material_id,supplier_id' },
    )
  if (error) return { ok: false, error: error.message }
  if (harga !== null && Number(lama?.harga ?? NaN) !== harga)
    await catatHarga(supabase, materialId, lama?.harga === null || lama?.harga === undefined ? null : Number(lama.harga), harga, 'harga supplier', supplierId)
  segarkan()
  return { ok: true }
}

export async function hapusTagSupplier(id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('material_suppliers').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

/** Jadikan harga & supplier pembanding ini sebagai harga utama material. */
export async function jadikanUtama(materialId: string, supplierId: string, harga: number): Promise<Hasil> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir' }
  const { data: lama } = await supabase.from('materials_v').select('owner_id, price').eq('id', materialId).maybeSingle()
  if (!lama) return { ok: false, error: 'Material tidak ditemukan' }
  const isi = { price: harga, supplier_id: supplierId }
  const { error } =
    lama.owner_id === user.id
      ? await supabase.from('materials').update({ ...isi, updated_at: new Date().toISOString() }).eq('id', materialId)
      : await supabase
          .from('material_overrides')
          .upsert({ ...isi, owner_id: user.id, material_id: materialId, updated_at: new Date().toISOString() }, { onConflict: 'owner_id,material_id' })
  if (error) return { ok: false, error: error.message }
  if (Number(lama.price) !== harga) await catatHarga(supabase, materialId, Number(lama.price), harga, 'dijadikan harga utama', supplierId)
  segarkan()
  return { ok: true }
}

// Kompatibilitas pemanggil lama
export async function addMaterial(formData: FormData) {
  await simpanMaterial(formData)
}
export async function deleteMaterial(formData: FormData) {
  await hapusMaterial(String(formData.get('id') ?? ''))
}
export async function updateMaterialPrice(formData: FormData) {
  await ubahHargaMaterial(String(formData.get('id') ?? ''), Number(formData.get('price') ?? 0))
}
