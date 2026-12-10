'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { satuanSetara, TIPE_INFO, type Titik, type TipeUkur } from '@/lib/takeoff-ukur'
import { KOLOM_LEMBAR, tebakLembar } from '@/lib/takeoff-lantai'
import { PRESET_BY_KEY, rekapTakeoff, type MarkPustaka } from '@/lib/takeoff-pustaka'

type Hasil<T = undefined> = ({ ok: true } & (T extends undefined ? object : { data: T })) | { ok: false; error: string }

export type SheetRow = {
  id: string
  name: string
  image_url: string
  width: number
  height: number
  px_per_m: number | null
  sort_order: number
  lantai: number
  peran: 'denah' | 'atap' | 'lain'
  elevasi: number | null
  acuan: { x: number; y: number } | null
}

export type MarkRow = {
  id: string
  sheet_id: string
  tipe: TipeUkur
  label: string
  warna: string
  points: Titik[]
  tinggi: number | null
  tebal: number | null
  pengurang: number
  ahsp_item_id: string | null
  kategori: string | null
  preset: string | null
  params: Record<string, number>
  tautan: Record<string, string>
}

const KOLOM_MARK = 'id, sheet_id, tipe, label, warna, points, tinggi, tebal, pengurang, ahsp_item_id, kategori, preset, params, tautan'

type Klien = Awaited<ReturnType<typeof createClient>>

/**
 * Samakan baris RAB ber-`dari_takeoff` dengan hasil ukur yang ADA SEKARANG:
 * volume diperbarui, dan baris yang ukurannya sudah dihapus (atau tautannya dilepas)
 * ikut dihapus dari RAB. Tidak menambah baris baru — itu tetap lewat "Kirim ke RAB".
 * Dipanggil otomatis tiap ukuran/lembar disimpan atau dihapus.
 */
async function sinkronRabTakeoff(supabase: Klien, projectId: string): Promise<{ diperbarui: number; dihapus: number }> {
  const { data: lama } = await supabase.from('rab_items').select('id, ahsp_item_id, volume, unit').eq('project_id', projectId).eq('dari_takeoff', true)
  if (!lama?.length) return { diperbarui: 0, dihapus: 0 }
  const [{ data: sheets }, { data: marks }] = await Promise.all([
    supabase.from('takeoff_sheets').select('id, px_per_m').eq('project_id', projectId),
    supabase.from('takeoff_marks').select(KOLOM_MARK).eq('project_id', projectId),
  ])
  const skala = new Map((sheets ?? []).map((s) => [s.id, s.px_per_m ? Number(s.px_per_m) : null]))
  const list = (marks ?? []) as unknown as (MarkPustaka & { sheet_id: string })[]
  const rekap = new Map(rekapTakeoff(list, (m) => skala.get(m.sheet_id) ?? null).map((r) => [r.ahsp_item_id, r]))
  let diperbarui = 0
  const hapus: string[] = []
  for (const b of lama) {
    const r = b.ahsp_item_id ? rekap.get(b.ahsp_item_id) : undefined
    if (!r || satuanSetara(b.unit) !== satuanSetara(r.satuanUkur) || r.volume <= 0) {
      hapus.push(b.id)
      continue
    }
    if (Math.abs(Number(b.volume) - r.volume) > 1e-6) {
      const { error } = await supabase
        .from('rab_items')
        .update({ volume: r.volume, notes: `Dari take-off visual: ${r.asal.slice(0, 4).join(', ')} (${r.jumlahMark} ukuran)`, updated_at: new Date().toISOString() })
        .eq('id', b.id)
      if (!error) diperbarui++
    }
  }
  if (hapus.length) await supabase.from('rab_items').delete().in('id', hapus)
  if (diperbarui || hapus.length) {
    revalidatePath(`/projects/${projectId}`, 'layout')
  }
  return { diperbarui, dihapus: hapus.length }
}

export async function tambahLembar(
  projectId: string,
  lembar: { name: string; image_url: string; width: number; height: number }[],
): Promise<Hasil<SheetRow[]>> {
  if (lembar.length === 0) return { ok: false, error: 'Tidak ada gambar.' }
  const supabase = await createClient()
  const { count } = await supabase.from('takeoff_sheets').select('*', { count: 'exact', head: true }).eq('project_id', projectId)
  const { data, error } = await supabase
    .from('takeoff_sheets')
    .insert(
      lembar.map((l, i) => ({
        project_id: projectId,
        name: l.name.slice(0, 120) || `Lembar ${(count ?? 0) + i + 1}`,
        image_url: l.image_url,
        width: Math.round(l.width),
        height: Math.round(l.height),
        sort_order: (count ?? 0) + i,
        ...tebakLembar(l.name),
      })),
    )
    .select(KOLOM_LEMBAR)
  if (error) return { ok: false, error: error.message }
  revalidatePath(`/projects/${projectId}/takeoff`)
  return { ok: true, data: (data ?? []) as SheetRow[] }
}

export async function ubahLembar(
  projectId: string,
  sheetId: string,
  f: {
    name?: string
    px_per_m?: number | null
    kalibrasi?: unknown
    lantai?: number
    peran?: 'denah' | 'atap' | 'lain'
    elevasi?: number | null
    acuan?: { x: number; y: number } | null
  },
): Promise<Hasil> {
  const supabase = await createClient()
  const upd: Record<string, unknown> = {}
  if (f.name !== undefined) upd.name = f.name.trim().slice(0, 120) || 'Lembar'
  if (f.lantai !== undefined) {
    if (!Number.isInteger(f.lantai) || f.lantai < -3 || f.lantai > 60) return { ok: false, error: 'Nomor lantai tidak valid.' }
    upd.lantai = f.lantai
  }
  if (f.peran !== undefined) {
    if (!['denah', 'atap', 'lain'].includes(f.peran)) return { ok: false, error: 'Jenis lembar tidak valid.' }
    upd.peran = f.peran
  }
  if (f.elevasi !== undefined) {
    if (f.elevasi !== null && !Number.isFinite(f.elevasi)) return { ok: false, error: 'Elevasi tidak valid.' }
    upd.elevasi = f.elevasi
  }
  if (f.acuan !== undefined) {
    if (f.acuan && !(Number.isFinite(f.acuan.x) && Number.isFinite(f.acuan.y))) return { ok: false, error: 'Titik acuan tidak valid.' }
    upd.acuan = f.acuan ? { x: Math.round(f.acuan.x * 10) / 10, y: Math.round(f.acuan.y * 10) / 10 } : null
  }
  if (f.px_per_m !== undefined) {
    if (f.px_per_m !== null && !(f.px_per_m > 0)) return { ok: false, error: 'Skala tidak valid.' }
    upd.px_per_m = f.px_per_m
    upd.kalibrasi = f.kalibrasi ?? null
  }
  const { error } = await supabase.from('takeoff_sheets').update(upd).eq('id', sheetId).eq('project_id', projectId)
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function hapusLembar(projectId: string, sheetId: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('takeoff_sheets').delete().eq('id', sheetId).eq('project_id', projectId)
  if (error) return { ok: false, error: error.message }
  await sinkronRabTakeoff(supabase, projectId)
  revalidatePath(`/projects/${projectId}/takeoff`)
  return { ok: true }
}

export async function simpanMark(
  projectId: string,
  m: Omit<MarkRow, 'id' | 'kategori' | 'preset' | 'params' | 'tautan'> & Partial<Pick<MarkRow, 'kategori' | 'preset' | 'params' | 'tautan'>> & { id?: string },
  /** Urungkan hapus: sisipkan lagi dengan id yang SAMA supaya riwayat undo/redo tetap menunjuk baris yang benar. */
  sisip = false,
): Promise<Hasil<MarkRow>> {
  const info = TIPE_INFO[m.tipe]
  if (!info) return { ok: false, error: 'Tipe ukur tidak dikenal.' }
  const pts = (m.points ?? []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }))
  if (pts.length < info.minTitik) return { ok: false, error: `${info.label} butuh minimal ${info.minTitik} titik.` }
  const row: Record<string, unknown> = {
    sheet_id: m.sheet_id,
    project_id: projectId,
    tipe: m.tipe,
    label: (m.label ?? '').slice(0, 120),
    warna: /^#[0-9a-f]{6}$/i.test(m.warna) ? m.warna : info.warna,
    points: pts,
    tinggi: m.tinggi != null && Number(m.tinggi) > 0 ? Number(m.tinggi) : null,
    tebal: m.tebal != null && Number(m.tebal) > 0 ? Number(m.tebal) : null,
    pengurang: Math.max(0, Number(m.pengurang) || 0),
    ahsp_item_id: m.ahsp_item_id || null,
    kategori: m.preset && PRESET_BY_KEY.has(m.preset) ? PRESET_BY_KEY.get(m.preset)!.kategori : (m.kategori ?? null),
    preset: m.preset && PRESET_BY_KEY.has(m.preset) ? m.preset : null,
    params: Object.fromEntries(Object.entries(m.params ?? {}).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)])),
    tautan: Object.fromEntries(Object.entries(m.tautan ?? {}).filter(([, v]) => typeof v === 'string' && v.length > 0)),
    updated_at: new Date().toISOString(),
  }
  const supabase = await createClient()
  const q =
    m.id && !sisip
      ? supabase.from('takeoff_marks').update(row).eq('id', m.id).eq('project_id', projectId)
      : supabase.from('takeoff_marks').insert(m.id && sisip ? { ...row, id: m.id } : row)
  const { data, error } = await q.select(KOLOM_MARK).single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Gagal menyimpan ukuran' }
  after(() => sinkronRabTakeoff(supabase, projectId))
  return { ok: true, data: data as MarkRow }
}

/** Banyak ukuran sekaligus (salin dari lantai lain). */
export async function simpanBanyakMark(projectId: string, rows: Parameters<typeof simpanMark>[1][]): Promise<Hasil<MarkRow[]>> {
  const out: MarkRow[] = []
  for (const r of rows.slice(0, 500)) {
    const h = await simpanMark(projectId, r)
    if (!h.ok) return { ok: false, error: h.error }
    out.push(h.data)
  }
  return { ok: true, data: out }
}

export async function hapusMark(projectId: string, id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('takeoff_marks').delete().eq('id', id).eq('project_id', projectId)
  if (error) return { ok: false, error: error.message }
  await sinkronRabTakeoff(supabase, projectId)
  return { ok: true }
}

/**
 * Kirim hasil ukur ke RAB: satu baris per item AHSP. Dikirim ulang = DIPERBARUI
 * (baris ber-`dari_takeoff`), bukan digandakan. Baris RAB lain tidak disentuh.
 */
export async function kirimKeRab(projectId: string): Promise<Hasil<{ baru: number; diperbarui: number; dilewati: string[] }>> {
  const supabase = await createClient()
  // Baris yang ukurannya sudah tidak ada dibuang dulu dari RAB.
  await sinkronRabTakeoff(supabase, projectId)
  const [{ data: sheets }, { data: marks }] = await Promise.all([
    supabase.from('takeoff_sheets').select('id, px_per_m').eq('project_id', projectId),
    supabase.from('takeoff_marks').select(KOLOM_MARK).eq('project_id', projectId),
  ])
  const skala = new Map((sheets ?? []).map((s) => [s.id, s.px_per_m ? Number(s.px_per_m) : null]))
  const list = (marks ?? []) as unknown as (MarkPustaka & { sheet_id: string })[]
  const rekap = rekapTakeoff(list, (m) => skala.get(m.sheet_id) ?? null)
  if (rekap.length === 0) return { ok: false, error: 'Belum ada ukuran yang ditautkan ke item AHSP.' }

  const { data: ahsp } = await supabase
    .from('ahsp_items')
    .select('id, name, unit, unit_price, tkdn_percent, ahsp_categories(name)')
    .in('id', rekap.map((r) => r.ahsp_item_id))
  const { data: lama } = await supabase.from('rab_items').select('id, ahsp_item_id').eq('project_id', projectId).eq('dari_takeoff', true)
  const { count } = await supabase.from('rab_items').select('*', { count: 'exact', head: true }).eq('project_id', projectId)

  let baru = 0
  let diperbarui = 0
  const dilewati: string[] = []
  let urut = count ?? 0
  for (const r of rekap) {
    const a = (ahsp ?? []).find((x) => x.id === r.ahsp_item_id) as
      | { id: string; name: string; unit: string; unit_price: number; tkdn_percent: number; ahsp_categories: { name: string } | null }
      | undefined
    if (!a) continue
    if (satuanSetara(a.unit) !== satuanSetara(r.satuanUkur)) {
      dilewati.push(`${a.name}: satuan AHSP "${a.unit}" ≠ hasil ukur "${r.satuanUkur}"`)
      continue
    }
    const ada = (lama ?? []).find((x) => x.ahsp_item_id === a.id)
    if (ada) {
      const { error } = await supabase.from('rab_items').update({ volume: r.volume, updated_at: new Date().toISOString() }).eq('id', ada.id)
      if (!error) diperbarui++
    } else {
      const { error } = await supabase.from('rab_items').insert({
        project_id: projectId,
        ahsp_item_id: a.id,
        section: a.ahsp_categories?.name ?? 'Take-off',
        name: a.name,
        unit: a.unit,
        volume: r.volume,
        unit_price: a.unit_price,
        tkdn_percent: a.tkdn_percent ?? 0,
        sort_order: urut++,
        notes: `Dari take-off visual: ${r.asal.slice(0, 4).join(', ')} (${r.jumlahMark} ukuran)`,
        dari_takeoff: true,
      })
      if (!error) baru++
    }
  }
  revalidatePath(`/projects/${projectId}`)
  revalidatePath(`/projects/${projectId}/harga`)
  return { ok: true, data: { baru, diperbarui, dilewati } }
}
