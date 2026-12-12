'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'
import { skorNama, type HasilSurvei } from '@/lib/survei-toko'

type Hasil<T = undefined> = { ok: true; data?: T; pesan?: string } | { ok: false; error: string }
type Sb = Awaited<ReturnType<typeof createClient>>
export type KandidatMaterial = { id: string; name: string; unit: string; price: number; skor: number }

const segarkan = () => {
  revalidatePath('/suppliers')
  revalidatePath('/materials')
}

async function semuaMaterial(supabase: Sb) {
  type M = { id: string; name: string; unit: string; price: number; aliases: string[] | null; disembunyikan: boolean | null }
  return fetchAllRows<M>((from, to) => supabase.from('materials_v').select('id, name, unit, price, aliases, disembunyikan').range(from, to).returns<M[]>())
}

/** Cocokkan nama material hasil baca foto ke database Material (3 kandidat teratas per nama). */
export async function cocokkanMaterial(nama: string[]): Promise<KandidatMaterial[][]> {
  const supabase = await createClient()
  const mats = (await semuaMaterial(supabase)).filter((m) => !m.disembunyikan)
  return nama.map((n) =>
    mats
      .map((m) => ({ id: m.id, name: m.name, unit: m.unit, price: Number(m.price), skor: Math.max(skorNama(n, m.name), ...(m.aliases ?? []).map((a) => skorNama(n, a) - 0.02)) }))
      .filter((m) => m.skor >= 0.34)
      .sort((a, b) => b.skor - a.skor)
      .slice(0, 3),
  )
}

export async function cariMaterialSurvei(q: string): Promise<KandidatMaterial[]> {
  const supabase = await createClient()
  const t = q.trim()
  if (t.length < 2) return []
  const { data } = await supabase.from('materials_v').select('id, name, unit, price').ilike('name', `%${t.replace(/[%,]/g, '')}%`).or('disembunyikan.is.null,disembunyikan.eq.false').limit(15)
  return (data ?? []).map((m) => ({ id: m.id, name: m.name, unit: m.unit, price: Number(m.price), skor: 0 }))
}

/** Supplier yang mungkin sama (nama mirip atau nomor WA sama) — supaya survei ulang tidak membuat duplikat. */
export async function cariSupplierSerupa(nama: string, phone: string | null): Promise<{ id: string; name: string; city: string | null; phone: string | null }[]> {
  const supabase = await createClient()
  const { data } = await supabase.from('suppliers').select('id, name, city, phone')
  const hp = (phone ?? '').replace(/\D/g, '').replace(/^62/, '0')
  return (data ?? [])
    .filter((s) => (hp.length > 6 && (s.phone ?? '').replace(/\D/g, '').replace(/^62/, '0') === hp) || skorNama(nama, s.name) >= 0.6)
    .slice(0, 5)
}

async function catatHarga(supabase: Sb, materialId: string, lama: number | null, baru: number, sumber: string, supplierId: string | null) {
  await supabase.from('material_price_history').insert({ material_id: materialId, harga_lama: lama, harga_baru: baru, sumber, supplier_id: supplierId })
}

/** Ubah harga utama material lewat jalur yang benar (milik sendiri vs bawaan → material_overrides). */
async function setHargaUtama(supabase: Sb, userId: string, materialId: string, harga: number, supplierId: string | null, sumber: string) {
  const { data: lama } = await supabase.from('materials_v').select('owner_id, price').eq('id', materialId).maybeSingle()
  if (!lama) return
  const isi: Record<string, unknown> = { price: harga, ...(supplierId ? { supplier_id: supplierId } : {}) }
  if (lama.owner_id === userId) await supabase.from('materials').update({ ...isi, updated_at: new Date().toISOString() }).eq('id', materialId)
  else await supabase.from('material_overrides').upsert({ ...isi, owner_id: userId, material_id: materialId, updated_at: new Date().toISOString() }, { onConflict: 'owner_id,material_id' })
  if (Number(lama.price) !== harga) await catatHarga(supabase, materialId, Number(lama.price), harga, sumber, supplierId)
}

export type ItemSimpanSurvei = { material_id: string; harga: number; merk: string | null; satuan_jual: string | null; keterangan: string | null; jadikan_utama: boolean }

export async function simpanHasilSurvei(p: {
  supplierId: string | null
  toko: HasilSurvei['toko']
  ketentuan: HasilSurvei['ketentuan']
  items: ItemSimpanSurvei[]
  fotoUrls: string[]
  model: string | null
}): Promise<Hasil<{ supplierId: string; jumlah: number }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir' }
  const t = p.toko
  if (!t.name.trim()) return { ok: false, error: 'Nama toko wajib diisi.' }
  if (t.account_number && (!t.bank_name || !t.account_name)) return { ok: false, error: 'Nomor rekening terbaca — lengkapi bank dan nama pemilik rekening, atau kosongkan nomornya.' }

  const k = p.ketentuan
  const catatanKetentuan = [
    k.termasuk_ppn === true ? 'harga termasuk PPN' : k.termasuk_ppn === false ? 'harga belum PPN' : null,
    k.ongkir && `ongkir: ${k.ongkir}`,
    k.minimal_order && `min. order: ${k.minimal_order}`,
    k.cara_bayar && `bayar: ${k.cara_bayar}`,
  ].filter(Boolean).join(' · ')

  const dataToko = {
    name: t.name.trim(),
    supplier_type: t.supplier_type,
    channel: t.channel,
    category: t.category,
    kontak_nama: t.kontak_nama,
    phone: t.phone,
    email: t.email,
    address: t.address,
    city: t.city,
    maps_link: t.maps_link,
    store_link: t.store_link,
    bank_name: t.bank_name,
    account_name: t.account_name,
    account_number: t.account_number,
  }
  let supplierId = p.supplierId
  if (supplierId) {
    // Survei ulang: hanya isi yang kosong di data lama, kecuali nilai baru memang ada (data toko terbaru lebih benar).
    const isi = Object.fromEntries(Object.entries(dataToko).filter(([, v]) => v !== null && v !== ''))
    const { error } = await supabase.from('suppliers').update({ ...isi, updated_at: new Date().toISOString() }).eq('id', supplierId)
    if (error) return { ok: false, error: error.message }
  } else {
    const { data, error } = await supabase.from('suppliers').insert({ ...dataToko, owner_id: user.id, notes: catatanKetentuan || null }).select('id').single()
    if (error || !data) return { ok: false, error: error?.message ?? 'Gagal menyimpan toko' }
    supplierId = data.id
  }

  let n = 0
  for (const it of p.items) {
    if (!it.material_id || !(it.harga > 0)) continue
    const { data: lama } = await supabase.from('material_suppliers').select('harga').eq('material_id', it.material_id).eq('supplier_id', supplierId).maybeSingle()
    const { error } = await supabase.from('material_suppliers').upsert(
      {
        material_id: it.material_id,
        supplier_id: supplierId,
        harga: it.harga,
        merk: it.merk,
        satuan_jual: it.satuan_jual,
        berlaku_sampai: k.berlaku_sampai,
        catatan: [it.keterangan, catatanKetentuan].filter(Boolean).join(' · ') || null,
        diperbarui_at: new Date().toISOString(),
      },
      { onConflict: 'owner_id,material_id,supplier_id' },
    )
    if (error) return { ok: false, error: `${error.message} (material ${it.material_id})` }
    if (Number(lama?.harga ?? NaN) !== it.harga) await catatHarga(supabase, it.material_id, lama?.harga == null ? null : Number(lama.harga), it.harga, 'survei toko', supplierId)
    if (it.jadikan_utama) await setHargaUtama(supabase, user.id, it.material_id, it.harga, supplierId, 'survei toko (harga utama)')
    n++
  }

  await supabase.from('supplier_surveys').insert({ supplier_id: supplierId, tanggal: k.tanggal_survei ?? new Date().toISOString().slice(0, 10), foto_urls: p.fotoUrls, ketentuan: k, jumlah_item: n, model: p.model })
  segarkan()
  return { ok: true, data: { supplierId: supplierId!, jumlah: n }, pesan: `${t.name} tersimpan · ${n} harga material masuk database.` }
}

// ---------------- Kenaikan harga ----------------
export type ItemHargaSupplier = { material_id: string; name: string; unit: string; harga: number; utama: boolean; harga_utama: number; merk: string | null; berlaku_sampai: string | null }

/** Semua material dari satu supplier: daftar pembanding (material_suppliers) + yang menjadikannya supplier utama. */
export async function daftarHargaSupplier(supplierId: string): Promise<ItemHargaSupplier[]> {
  const supabase = await createClient()
  const [{ data: tag }, { data: utama }] = await Promise.all([
    supabase.from('material_suppliers').select('material_id, harga, merk, berlaku_sampai').eq('supplier_id', supplierId),
    supabase.from('materials_v').select('id, name, unit, price').eq('supplier_id', supplierId),
  ])
  const ids = [...new Set([...(tag ?? []).map((t) => t.material_id), ...(utama ?? []).map((u) => u.id)])]
  const { data: mats } = ids.length ? await supabase.from('materials_v').select('id, name, unit, price, supplier_id').in('id', ids) : { data: [] }
  const peta = new Map((mats ?? []).map((m) => [m.id, m]))
  return ids
    .map((id) => {
      const m = peta.get(id)
      const t = (tag ?? []).find((x) => x.material_id === id)
      const isUtama = m?.supplier_id === supplierId
      return {
        material_id: id,
        name: m?.name ?? '(material tidak ditemukan)',
        unit: m?.unit ?? '',
        harga: t?.harga != null ? Number(t.harga) : Number(m?.price ?? 0),
        utama: isUtama,
        harga_utama: Number(m?.price ?? 0),
        merk: t?.merk ?? null,
        berlaku_sampai: t?.berlaku_sampai ?? null,
      }
    })
    .filter((x) => x.harga > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
}

const bulatkan = (n: number) => (n >= 10000 ? Math.round(n / 100) * 100 : Math.round(n))

/**
 * Naikkan (atau turunkan, persen negatif) harga beberapa / semua material dari satu supplier.
 * Harga supplier selalu ikut; harga utama material ikut bila supplier ini pemasok utamanya dan opsi dicentang.
 */
export async function naikkanHargaSupplier(p: { supplierId: string; persen: number; materialIds: string[]; ikutUtama: boolean; catatan: string | null }): Promise<Hasil<{ jumlah: number }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir' }
  if (!Number.isFinite(p.persen) || p.persen === 0 || p.persen < -90 || p.persen > 300) return { ok: false, error: 'Persen kenaikan tidak valid (antara -90% dan 300%, bukan 0).' }
  if (!p.materialIds.length) return { ok: false, error: 'Pilih minimal satu material.' }
  const daftar = (await daftarHargaSupplier(p.supplierId)).filter((x) => p.materialIds.includes(x.material_id))
  const sumber = `kenaikan ${p.persen > 0 ? '+' : ''}${p.persen}%${p.catatan ? ` — ${p.catatan}` : ''}`
  let n = 0
  for (const it of daftar) {
    const baru = bulatkan(it.harga * (1 + p.persen / 100))
    const { error } = await supabase
      .from('material_suppliers')
      .upsert({ material_id: it.material_id, supplier_id: p.supplierId, harga: baru, merk: it.merk, berlaku_sampai: null, diperbarui_at: new Date().toISOString() }, { onConflict: 'owner_id,material_id,supplier_id' })
    if (error) return { ok: false, error: error.message }
    await catatHarga(supabase, it.material_id, it.harga, baru, sumber, p.supplierId)
    if (p.ikutUtama && it.utama) await setHargaUtama(supabase, user.id, it.material_id, bulatkan(it.harga_utama * (1 + p.persen / 100)), p.supplierId, `${sumber} (harga utama)`)
    n++
  }
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  await supabase.from('supplier_kenaikan_harga').insert({ supplier_id: p.supplierId, persen: p.persen, jumlah_item: n, ikut_harga_utama: p.ikutUtama, catatan: p.catatan, oleh: String(meta.full_name || user.email || '') })
  segarkan()
  return { ok: true, data: { jumlah: n }, pesan: `${n} harga material ${p.persen > 0 ? 'naik' : 'turun'} ${Math.abs(p.persen)}%.` }
}
