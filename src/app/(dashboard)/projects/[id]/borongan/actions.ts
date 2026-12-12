'use server'

import { revalidatePath } from 'next/cache'
import { pastikanMaterial } from '@/lib/daftar-material'
import { createClient } from '@/lib/supabase/server'
import { biayaMaterialPerSatuan, cekBaris, labelZona, presetUntuk, urutKodeZona } from '@/lib/borongan'

type Hasil<T = undefined> = { ok: true; data?: T; pesan?: string } | { ok: false; error: string }

const segar = (projectId: string) => {
  revalidatePath(`/projects/${projectId}/borongan`)
  revalidatePath(`/projects/${projectId}`)
}

async function konteks() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

async function sheetMilik(supabase: Awaited<ReturnType<typeof createClient>>, sheetId: string) {
  const { data } = await supabase.from('borongan_sheets').select('*').eq('id', sheetId).maybeSingle()
  return data
}

// ---------------- Lembar ----------------
export async function buatLembar(projectId: string): Promise<Hasil<{ id: string }>> {
  const { supabase, user } = await konteks()
  if (!user) return { ok: false, error: 'Sesi habis, silakan masuk lagi.' }
  const { data, error } = await supabase.from('borongan_sheets').insert({ project_id: projectId }).select('id').single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal membuat lembar' }
  segar(projectId)
  return { ok: true, data: { id: data.id } }
}

export async function simpanLembar(
  projectId: string,
  sheetId: string,
  f: { judul?: string; termasuk_material?: boolean; worker_name?: string | null; labour_id?: string | null; tanggal?: string; total_tulisan?: number | null; catatan?: string | null; foto_urls?: string[] },
): Promise<Hasil> {
  const { supabase, user } = await konteks()
  if (!user) return { ok: false, error: 'Sesi habis' }
  // Nama tukang baru → otomatis masuk database Tenaga Kerja
  let labourId = f.labour_id ?? undefined
  if (f.worker_name && !f.labour_id) {
    const { data: ada } = await supabase.from('labours').select('id').ilike('name', f.worker_name.trim()).limit(1).maybeSingle()
    if (ada) labourId = ada.id
    else {
      const { data: baru } = await supabase
        .from('labours')
        .insert({ owner_id: user.id, name: f.worker_name.trim(), kategori: 'lainnya', daily_rate: 0, notes: 'Didaftarkan otomatis dari borongan — lengkapi HP & rekening.' })
        .select('id')
        .single()
      labourId = baru?.id
    }
  }
  const { error } = await supabase
    .from('borongan_sheets')
    .update({ ...f, ...(labourId !== undefined ? { labour_id: labourId } : {}), updated_at: new Date().toISOString() })
    .eq('id', sheetId)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

// ---------------- Zona ----------------
export async function simpanZona(
  projectId: string,
  z: { id?: string; sheet_id: string; kode: string; nama?: string | null; lantai?: string | null; total_tulisan?: number | null; catatan?: string | null; sort?: number },
): Promise<Hasil<{ id: string }>> {
  const { supabase } = await konteks()
  const baris = { ...z, kode: z.kode.trim().toUpperCase() || '?' }
  const q = z.id ? supabase.from('borongan_zona').update(baris).eq('id', z.id) : supabase.from('borongan_zona').insert(baris)
  const { data, error } = await q.select('id').single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
  // Nama/kode zona berubah → nama AHSP [Borongan] & bagian RAB yang sudah terbit ikut berubah,
  // supaya pencarian di Take-off & Purchasing memakai nama yang baru.
  if (z.id) {
    const { data: zn } = await supabase.from('borongan_zona').select('kode, nama, lantai').eq('id', z.id).maybeSingle()
    const { data: its } = await supabase.from('borongan_items').select('id, uraian, ahsp_item_id, rab_item_id').eq('zona_id', z.id)
    const label = labelZona(zn)
    for (const it of its ?? []) {
      if (it.ahsp_item_id) await supabase.from('ahsp_items').update({ name: `[Borongan] ${it.uraian} — ${label}` }).eq('id', it.ahsp_item_id)
      if (it.rab_item_id) await supabase.from('rab_items').update({ section: label }).eq('id', it.rab_item_id)
    }
  }
  segar(projectId)
  return { ok: true, data: { id: data.id } }
}

export async function hapusZona(projectId: string, id: string): Promise<Hasil> {
  const { supabase } = await konteks()
  const { error } = await supabase.from('borongan_zona').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

// ---------------- Item ----------------
export async function simpanItem(
  projectId: string,
  it: {
    id?: string
    sheet_id: string
    zona_id: string
    uraian: string
    satuan: string
    volume: number
    harga_upah: number | null
    total_tulisan: number | null
    catatan?: string | null
    dicoret?: boolean
    sort?: number
  },
): Promise<Hasil<{ id: string }>> {
  const { supabase } = await konteks()
  if (!it.uraian.trim()) return { ok: false, error: 'Uraian wajib diisi' }
  const q = it.id ? supabase.from('borongan_items').update(it).eq('id', it.id) : supabase.from('borongan_items').insert(it)
  const { data, error } = await q.select('id').single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
  segar(projectId)
  return { ok: true, data: { id: data.id } }
}

export async function hapusItem(projectId: string, id: string): Promise<Hasil> {
  const { supabase } = await konteks()
  const { data: it } = await supabase.from('borongan_items').select('rab_item_id').eq('id', id).maybeSingle()
  const { error } = await supabase.from('borongan_items').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  if (it?.rab_item_id) await supabase.from('rab_items').delete().eq('id', it.rab_item_id)
  segar(projectId)
  return { ok: true }
}

// ---------------- Material ----------------
export async function simpanMaterial(
  projectId: string,
  m: { id?: string; item_id: string; material_id: string | null; nama: string; satuan: string; koef: number; harga: number; sumber?: 'manual' | 'saran' | 'database' },
): Promise<Hasil<{ id: string }>> {
  const { supabase, user } = await konteks()
  // Bahan ketikan langsung didaftarkan ke Material supaya tidak ada bahan yang
  // muncul di RAB/Purchasing tanpa ada di menu Material.
  if (!m.material_id && user) {
    const r = await pastikanMaterial(supabase, user.id, { nama: m.nama, satuan: m.satuan, harga: m.harga })
    if (r.id) m = { ...m, material_id: r.id, sumber: m.sumber ?? 'manual' }
    if (r.baru) revalidatePath('/materials')
  }
  const q = m.id ? supabase.from('borongan_materials').update(m).eq('id', m.id) : supabase.from('borongan_materials').insert(m)
  const { data, error } = await q.select('id').single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal' }
  segar(projectId)
  return { ok: true, data: { id: data.id } }
}

export async function hapusMaterial(projectId: string, id: string): Promise<Hasil> {
  const { supabase } = await konteks()
  const { error } = await supabase.from('borongan_materials').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}

export async function cariMaterial(q: string, kategori?: string | null) {
  const { supabase } = await konteks()
  const kata = q.trim()
  if (kata.length < 2 && !kategori) return []
  let query = supabase
    .from('materials_v')
    .select('id, name, unit, price, owner_id, category, brand')
    .eq('disembunyikan', false)
  if (kata.length >= 2) query = query.ilike('name', `%${kata.replace(/[%_]/g, '')}%`)
  if (kategori) query = query.eq('category', kategori)
  const { data } = await query.order('name').limit(40)
  return (data ?? []).map((m) => ({
    id: m.id,
    name: m.name,
    unit: m.unit,
    price: Number(m.price ?? 0),
    milikSendiri: !!m.owner_id,
    category: m.category as string,
    brand: m.brand as string | null,
  }))
}

/** Material ketikan → masuk database Material (milik user), lalu ditautkan. */
export async function daftarkanMaterial(projectId: string, materialRowId: string): Promise<Hasil> {
  const { supabase, user } = await konteks()
  if (!user) return { ok: false, error: 'Sesi habis' }
  const { data: m } = await supabase.from('borongan_materials').select('*').eq('id', materialRowId).maybeSingle()
  if (!m) return { ok: false, error: 'Material tidak ditemukan' }
  if (m.material_id) return { ok: true, pesan: 'Sudah tertaut ke database' }
  const { id } = await pastikanMaterial(supabase, user.id, { nama: m.nama, satuan: m.satuan, harga: Number(m.harga) })
  if (!id) return { ok: false, error: 'Gagal mendaftarkan ke database Material' }
  await supabase.from('borongan_materials').update({ material_id: id, sumber: 'database' }).eq('id', materialRowId)
  segar(projectId)
  revalidatePath('/materials')
  return { ok: true }
}

/**
 * Isi material otomatis dari pustaka saran. Default: hanya baris yang belum
 * punya material (tidak menimpa hasil kerja estimator).
 */
export async function terapkanSaran(
  projectId: string,
  sheetId: string,
  itemIds?: string[],
  timpaSemua = false,
): Promise<Hasil<{ diisi: number; upahSaja: number; tidakDikenal: string[]; dilewati: number }>> {
  const { supabase, user } = await konteks()
  let q = supabase.from('borongan_items').select('id, uraian, satuan').eq('sheet_id', sheetId)
  if (itemIds?.length) q = q.in('id', itemIds)
  const { data: items } = await q
  const { data: sudah } = await supabase.from('borongan_materials').select('item_id').in('item_id', (items ?? []).map((i) => i.id))
  const punya = new Set((sudah ?? []).map((s) => s.item_id))

  const cache = new Map<string, { id: string; unit: string; price: number } | null>()
  const cariDb = async (nama: string, unit: string) => {
    const k = `${nama}|${unit}`
    if (cache.has(k)) return cache.get(k)!
    const { data } = await supabase.from('materials_v').select('id, unit, price').ilike('name', nama).eq('unit', unit).gt('price', 0).limit(1).maybeSingle()
    const v = data ? { id: data.id, unit: data.unit, price: Number(data.price) } : null
    cache.set(k, v)
    return v
  }

  const cacheDaftar = new Map<string, string | null>()
  let adaBaru = false
  const timpa = timpaSemua || !!itemIds?.length
  let diisi = 0
  let dilewati = 0
  let upahSaja = 0
  const tidakDikenal: string[] = []
  const baris: Record<string, unknown>[] = []
  for (const it of items ?? []) {
    if (punya.has(it.id) && !timpa) {
      dilewati += 1
      continue
    }
    const p = presetUntuk(it.uraian, it.satuan)
    if (!p) {
      tidakDikenal.push(it.uraian)
      continue
    }
    if (!p.material.length) {
      upahSaja += 1
      continue
    }
    diisi += 1
    let sort = 0
    for (const s of p.material) {
      const db = s.cari && s.satuanDb ? await cariDb(s.cari, s.satuanDb) : null
      // Bahan resep yang belum ada di Material → didaftarkan sebagai material milik user.
      const daftar = !db && user ? await pastikanMaterial(supabase, user.id, s.cadangan, cacheDaftar) : null
      if (daftar?.baru) adaBaru = true
      baris.push({
        item_id: it.id,
        material_id: db?.id ?? daftar?.id ?? null,
        nama: db ? s.cari : s.cadangan.nama,
        satuan: db?.unit ?? s.cadangan.satuan,
        koef: s.koef,
        harga: db?.price ?? s.cadangan.harga,
        sumber: db ? 'database' : 'saran',
        sort: sort++,
      })
    }
  }
  if (timpa) {
    const target = itemIds?.length ? itemIds : (items ?? []).map((i) => i.id)
    if (target.length) await supabase.from('borongan_materials').delete().in('item_id', target)
  }
  if (baris.length) {
    const { error } = await supabase.from('borongan_materials').insert(baris)
    if (error) return { ok: false, error: error.message }
  }
  segar(projectId)
  if (adaBaru) revalidatePath('/materials')
  return { ok: true, data: { diisi, upahSaja, tidakDikenal, dilewati } }
}

// ---------------- Terbitkan ke RAB ----------------
/**
 * Tiap baris ber-harga → satu AHSP milik user (komponen upah borongan +
 * material) dan satu baris RAB. Diterbitkan ulang = diperbarui, bukan
 * digandakan. Mesin harga, purchasing (kebutuhan material) dan SPK membaca
 * jalur yang sama dengan item AHSP biasa.
 */
export async function terbitkanKeRab(projectId: string, sheetId: string): Promise<Hasil<{ baris: number; dilewati: number }>> {
  const { supabase, user } = await konteks()
  if (!user) return { ok: false, error: 'Sesi habis' }
  const sheet = await sheetMilik(supabase, sheetId)
  if (!sheet) return { ok: false, error: 'Lembar tidak ditemukan' }
  const [{ data: zona }, { data: items }] = await Promise.all([
    supabase.from('borongan_zona').select('*').eq('sheet_id', sheetId),
    supabase.from('borongan_items').select('*').eq('sheet_id', sheetId).order('sort'),
  ])
  // Terbit berurutan Zona A, B, C … lalu urutan baris di dalam zona, supaya bagian RAB urut alfabet.
  const kodeZ = new Map((zona ?? []).map((z) => [z.id, String(z.kode ?? '')]))
  items?.sort((a, b) => urutKodeZona(kodeZ.get(a.zona_id) ?? '', kodeZ.get(b.zona_id) ?? '') || Number(a.sort ?? 0) - Number(b.sort ?? 0))
  const idItem = (items ?? []).map((i) => i.id)
  const { data: mats } = idItem.length ? await supabase.from('borongan_materials').select('*').in('item_id', idItem).order('sort') : { data: [] }
  // Jaring terakhir: bahan yang masih belum tertaut didaftarkan dulu ke Material,
  // supaya komponen AHSP & Purchasing selalu menunjuk material yang nyata.
  const cacheDaftar = new Map<string, string | null>()
  for (const x of mats ?? []) {
    if (x.material_id) continue
    const r = await pastikanMaterial(supabase, user.id, { nama: x.nama, satuan: x.satuan, harga: Number(x.harga) }, cacheDaftar)
    if (r.id) {
      x.material_id = r.id
      await supabase.from('borongan_materials').update({ material_id: r.id, sumber: 'database' }).eq('id', x.id)
    }
  }
  if (cacheDaftar.size) revalidatePath('/materials')
  const zonaById = new Map((zona ?? []).map((z) => [z.id, z]))
  const { data: kat } = await supabase.from('ahsp_categories').select('id').ilike('name', '%borongan%').limit(1).maybeSingle()

  const { data: urutAkhir } = await supabase.from('rab_items').select('sort_order').eq('project_id', projectId).order('sort_order', { ascending: false }).limit(1).maybeSingle()
  // Baris yang sudah pernah terbit menyusun ulang urutannya mulai dari posisinya yang paling awal.
  const rabLama = (items ?? []).map((i) => i.rab_item_id).filter(Boolean) as string[]
  const { data: awal } = rabLama.length
    ? await supabase.from('rab_items').select('sort_order').in('id', rabLama).order('sort_order').limit(1).maybeSingle()
    : { data: null }
  let sort = awal ? Number(awal.sort_order ?? 0) : Number(urutAkhir?.sort_order ?? 0) + 1
  let n = 0
  let dilewati = 0
  for (const it of items ?? []) {
    const c = cekBaris({ ...it, volume: Number(it.volume), harga_upah: it.harga_upah == null ? null : Number(it.harga_upah), total_tulisan: null })
    if (c.hitung == null || it.dicoret) {
      dilewati += 1
      continue
    }
    const z = zonaById.get(it.zona_id)
    const m = (mats ?? []).filter((x) => x.item_id === it.id)
    const upah = Number(it.harga_upah)
    const matSat = biayaMaterialPerSatuan(m.map((x) => ({ koef: Number(x.koef), harga: Number(x.harga) })))
    // Harga tukang sudah termasuk material (bawaan): material TIDAK ditambahkan di atas
    // harga tukang. Breakdown estimator hanya membagi harga itu jadi porsi material &
    // jasa; kalau perkiraan material melebihi harga tukang, porsinya diskalakan turun.
    const allIn = sheet.termasuk_material === true
    const skalaMat = allIn && matSat > upah && matSat > 0 ? upah / matSat : 1
    const jasa = allIn ? Math.max(0, upah - matSat * skalaMat) : upah
    const hargaSatuan = Math.round((allIn ? upah : upah + matSat) * 100) / 100
    const kodeZona = z?.kode ?? '?'
    const ahspBaris = {
      owner_id: user.id,
      category_id: kat?.id ?? null,
      code: `BRG-${kodeZona}-${String(it.sort ?? n + 1).padStart(2, '0')}`,
      name: `[Borongan] ${it.uraian} — ${labelZona(z)}`,
      unit: it.satuan,
      unit_price: hargaSatuan,
      source: 'borongan',
      notes: allIn ? `Harga borongan ${sheet.worker_name ?? 'tukang'} sudah termasuk material; porsi material dari breakdown estimator.` : `Upah dari borongan ${sheet.worker_name ?? 'tukang'}; material dari breakdown estimator.`,
      updated_at: new Date().toISOString(),
    }
    let ahspId = it.ahsp_item_id as string | null
    if (ahspId) {
      const { error } = await supabase.from('ahsp_items').update(ahspBaris).eq('id', ahspId)
      if (error) ahspId = null
    }
    if (!ahspId) {
      const { data: baru, error } = await supabase.from('ahsp_items').insert(ahspBaris).select('id').single()
      if (error || !baru) return { ok: false, error: `AHSP "${it.uraian}": ${error?.message}` }
      ahspId = baru.id
    }
    await supabase.from('ahsp_components').delete().eq('ahsp_item_id', ahspId)
    const komp = [
      { ahsp_item_id: ahspId, component_type: 'labor', name: allIn ? `Jasa borongan ${sheet.worker_name ?? 'tukang'} (harga all-in dikurangi porsi material)` : `Upah borongan ${sheet.worker_name ?? 'tukang'}`, unit: it.satuan, coefficient: 1, unit_price: Math.round(jasa * 100) / 100 },
      ...m.map((x) => ({ ahsp_item_id: ahspId!, component_type: 'material', name: x.nama, unit: x.satuan, coefficient: Number(x.koef), unit_price: Math.round(Number(x.harga) * skalaMat * 100) / 100, material_id: x.material_id })),
    ]
    const { error: ek } = await supabase.from('ahsp_components').insert(komp)
    if (ek) return { ok: false, error: `Komponen "${it.uraian}": ${ek.message}` }

    const rabBaris = {
      project_id: projectId,
      ahsp_item_id: ahspId,
      section: labelZona(z),
      name: it.uraian,
      unit: it.satuan,
      volume: Number(it.volume),
      unit_price: hargaSatuan,
      notes: !m.length ? 'Borongan tukang (upah saja)' : allIn ? 'Borongan tukang (harga sudah termasuk material)' : 'Borongan tukang + material estimator',
      material_pemborong: allIn && m.length > 0,
      updated_at: new Date().toISOString(),
    }
    let rabId = it.rab_item_id as string | null
    if (rabId) {
      const { data: upd } = await supabase.from('rab_items').update({ ...rabBaris, sort_order: sort }).eq('id', rabId).select('id')
      if (upd?.length) sort++
      if (!upd?.length) rabId = null
    }
    if (!rabId) {
      const { data: baru, error } = await supabase.from('rab_items').insert({ ...rabBaris, sort_order: sort++ }).select('id').single()
      if (error || !baru) return { ok: false, error: `RAB "${it.uraian}": ${error?.message}` }
      rabId = baru.id
    }
    await supabase.from('borongan_items').update({ ahsp_item_id: ahspId, rab_item_id: rabId }).eq('id', it.id)
    n += 1
  }
  await supabase.from('borongan_sheets').update({ diterbitkan_at: new Date().toISOString() }).eq('id', sheetId)
  segar(projectId)
  revalidatePath(`/projects/${projectId}/harga`)
  revalidatePath(`/projects/${projectId}/purchasing`)
  return { ok: true, data: { baris: n, dilewati } }
}

// ---------------- SPK dari borongan ----------------
export async function buatSpkDariBorongan(projectId: string, sheetId: string): Promise<Hasil<{ spkId: string }>> {
  const { supabase, user } = await konteks()
  if (!user) return { ok: false, error: 'Sesi habis' }
  const sheet = await sheetMilik(supabase, sheetId)
  if (!sheet) return { ok: false, error: 'Lembar tidak ditemukan' }
  if (!sheet.worker_name) return { ok: false, error: 'Isi dulu nama tukang pemborong di kepala lembar.' }
  const [{ data: zona }, { data: items }, { data: proj }] = await Promise.all([
    supabase.from('borongan_zona').select('id, kode, nama').eq('sheet_id', sheetId),
    supabase.from('borongan_items').select('*').eq('sheet_id', sheetId).order('sort'),
    supabase.from('projects').select('client_name').eq('id', projectId).maybeSingle(),
  ])
  const urutZona = new Map((zona ?? []).map((z) => [z.id, z]))
  const baris = (items ?? [])
    .filter((i) => i.harga_upah != null && !i.dicoret)
    .sort((a, b) => String(urutZona.get(a.zona_id)?.kode).localeCompare(String(urutZona.get(b.zona_id)?.kode)) || a.sort - b.sort)
  if (!baris.length) return { ok: false, error: 'Belum ada baris berharga.' }

  let spkId = sheet.spk_id as string | null
  if (spkId) {
    const { data: cur } = await supabase.from('manpower_spk').select('status').eq('id', spkId).maybeSingle()
    if (!cur) spkId = null
    else if (cur.status !== 'draft') return { ok: false, error: 'SPK borongan sudah dikunci (bukan draft). Kembalikan ke draft dulu bila nilainya berubah.' }
  }
  if (!spkId) {
    const { data: spk, error } = await supabase
      .from('manpower_spk')
      .insert({
        owner_id: user.id,
        project_id: projectId,
        labour_id: sheet.labour_id,
        peran: 'tukang',
        porsi_tetap_pct: 80,
        worker_name: sheet.worker_name,
        client_name: proj?.client_name ?? null,
        spk_date: new Date().toISOString().slice(0, 10),
        note: 'Dibuat dari lembar borongan tukang.',
      })
      .select('id')
      .single()
    if (error || !spk) return { ok: false, error: error?.message ?? 'Gagal membuat SPK' }
    spkId = spk.id
    await supabase.from('manpower_spk_clauses').insert([
      { spk_id: spkId, title: 'Lingkup borongan', body: 'Pekerjaan sesuai daftar borongan per zona yang disepakati; volume diverifikasi dengan denah/ukur lapangan.', sort: 0 },
      { spk_id: spkId, title: 'Material', body: 'Material disediakan kontraktor sesuai breakdown estimator. Pemborong melapor bila kebutuhan material berbeda.', sort: 1 },
      { spk_id: spkId, title: 'Mutu & kebersihan', body: 'Pekerjaan yang tidak lolos QC diperbaiki tanpa biaya tambahan; lokasi dibersihkan setiap akhir hari.', sort: 2 },
    ])
    await supabase.from('borongan_sheets').update({ spk_id: spkId }).eq('id', sheetId)
  }
  await supabase.from('manpower_spk_items').delete().eq('spk_id', spkId)
  const rows = baris.map((i, idx) => {
    const z = urutZona.get(i.zona_id)
    const total = Math.round(Number(i.volume) * Number(i.harga_upah))
    return { spk_id: spkId!, description: `[${z?.kode ?? '?'}${z?.nama ? ` ${z.nama}` : ''}] ${i.uraian}`, qty: Number(i.volume), unit: i.satuan, price: Number(i.harga_upah), total, sort: idx }
  })
  const { error: ei } = await supabase.from('manpower_spk_items').insert(rows)
  if (ei) return { ok: false, error: ei.message }
  const grand = rows.reduce((t, r) => t + r.total, 0)
  await supabase.from('manpower_spk').update({ grand_total: grand, updated_at: new Date().toISOString() }).eq('id', spkId)
  segar(projectId)
  revalidatePath(`/projects/${projectId}/manpower/spk`)
  return { ok: true, data: { spkId: spkId! } }
}

// ---------------- Impor hasil baca foto (AI) ----------------
/**
 * Memasukkan hasil baca foto kertas tukang ke lembar. Mode 'tambah' menambahkan ke zona
 * berkode sama (atau zona baru); 'ganti' menghapus baris yang BELUM terbit ke RAB dulu.
 */
export async function imporHasilFoto(
  projectId: string,
  sheetId: string,
  hasil: import('@/lib/borongan-foto').HasilFotoBorongan,
  mode: 'tambah' | 'ganti',
): Promise<Hasil<{ zona: number; baris: number }>> {
  const { supabase, user } = await konteks()
  if (!user) return { ok: false, error: 'Sesi habis' }
  const sheet = await sheetMilik(supabase, sheetId)
  if (!sheet) return { ok: false, error: 'Lembar tidak ditemukan' }
  const { normalisasiHasilFoto } = await import('@/lib/borongan-foto')
  const h = normalisasiHasilFoto(hasil)
  if (!h.zona.length) return { ok: false, error: 'Tidak ada baris untuk dimasukkan' }

  if (mode === 'ganti') {
    const { data: lama } = await supabase.from('borongan_items').select('id, rab_item_id').eq('sheet_id', sheetId)
    const bebas = (lama ?? []).filter((x) => !x.rab_item_id).map((x) => x.id)
    if (bebas.length) await supabase.from('borongan_items').delete().in('id', bebas)
    const { data: zLama } = await supabase.from('borongan_zona').select('id').eq('sheet_id', sheetId)
    for (const z of zLama ?? []) {
      const { count } = await supabase.from('borongan_items').select('id', { count: 'exact', head: true }).eq('zona_id', z.id)
      if (!count) await supabase.from('borongan_zona').delete().eq('id', z.id)
    }
  }

  const { data: zonaAda } = await supabase.from('borongan_zona').select('id, kode, sort').eq('sheet_id', sheetId)
  const peta = new Map((zonaAda ?? []).map((z) => [z.kode.toUpperCase(), z.id]))
  let sortZ = Math.max(0, ...(zonaAda ?? []).map((z) => z.sort ?? 0))
  const { data: itemAda } = await supabase.from('borongan_items').select('sort').eq('sheet_id', sheetId)
  let sortI = Math.max(0, ...(itemAda ?? []).map((i) => i.sort ?? 0))
  let nBaris = 0

  for (const z of h.zona) {
    let zid = peta.get(z.kode)
    if (!zid) {
      const { data, error } = await supabase
        .from('borongan_zona')
        .insert({ sheet_id: sheetId, kode: z.kode, nama: z.nama, lantai: z.lantai, total_tulisan: z.total_tulisan, sort: ++sortZ })
        .select('id')
        .single()
      if (error || !data) return { ok: false, error: error?.message ?? 'Gagal membuat zona' }
      zid = data.id
      peta.set(z.kode, data.id)
    } else if (z.total_tulisan != null) {
      await supabase.from('borongan_zona').update({ total_tulisan: z.total_tulisan }).eq('id', zid)
    }
    const baris = z.items.map((it) => ({
      sheet_id: sheetId,
      zona_id: zid!,
      uraian: it.uraian,
      satuan: it.satuan,
      volume: it.volume,
      harga_upah: it.harga_upah,
      total_tulisan: it.total_tulisan,
      dicoret: it.dicoret,
      catatan: it.catatan ? `${it.catatan} (dibaca AI)` : 'dibaca AI dari foto',
      sort: ++sortI,
    }))
    const { error } = await supabase.from('borongan_items').insert(baris)
    if (error) return { ok: false, error: error.message }
    nBaris += baris.length
  }

  const kepala: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (h.total_tulisan != null && (mode === 'ganti' || sheet.total_tulisan == null)) kepala.total_tulisan = h.total_tulisan
  if (h.tanggal && mode === 'ganti') kepala.tanggal = h.tanggal
  if (h.worker_name && !sheet.worker_name) kepala.worker_name = h.worker_name
  await supabase.from('borongan_sheets').update(kepala).eq('id', sheetId)

  segar(projectId)
  return { ok: true, data: { zona: h.zona.length, baris: nBaris }, pesan: `${nBaris} baris di ${h.zona.length} zona dimasukkan. Periksa yang bertanda "Hitungan beda", lalu tambahkan material.` }
}

/** Simpan daftar foto saja (dipanggil otomatis tiap selesai unggah / hapus foto). */
export async function simpanFotoLembar(projectId: string, sheetId: string, urls: string[]): Promise<Hasil> {
  const { supabase, user } = await konteks()
  if (!user) return { ok: false, error: 'Sesi habis' }
  const { error } = await supabase.from('borongan_sheets').update({ foto_urls: [...new Set(urls)], updated_at: new Date().toISOString() }).eq('id', sheetId)
  if (error) return { ok: false, error: error.message }
  segar(projectId)
  return { ok: true }
}
