'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { KATEGORI_TUKANG, LEVEL_TUKANG, teksRekening } from '@/lib/tenaga-kerja'

type Hasil = { ok: true; id?: string } | { ok: false; error: string }

const teks = (f: FormData, k: string, max = 500) => {
  const v = String(f.get(k) ?? '').trim()
  return v ? v.slice(0, max) : null
}
const angka = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? '').trim()
  if (!v) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const skor = (f: FormData, k: string) => {
  const n = angka(f, k)
  return n === null || n === 0 ? null : Math.min(5, Math.max(1, Math.round(n * 2) / 2))
}

function segarkan() {
  revalidatePath('/labours')
  revalidatePath('/upah-kerja')
}

export async function simpanTenagaKerja(formData: FormData): Promise<Hasil> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir, silakan login ulang' }

  const name = teks(formData, 'name', 120)
  if (!name) return { ok: false, error: 'Nama wajib diisi' }
  const kategori = String(formData.get('kategori') ?? 'lainnya')
  if (!(kategori in KATEGORI_TUKANG)) return { ok: false, error: 'Kategori tidak dikenal' }
  const level = String(formData.get('level') ?? 'regular')
  if (!(level in LEVEL_TUKANG)) return { ok: false, error: 'Level tidak dikenal' }

  const nomor = teks(formData, 'account_number', 40)?.replace(/[^\d-]/g, '') || null
  const bank = teks(formData, 'bank_name', 80)
  const pemilik = teks(formData, 'account_name', 120)
  // Rekening setengah terisi tidak bisa dicek sebelum transfer.
  if (nomor && (!bank || !pemilik)) return { ok: false, error: 'Nomor rekening diisi — bank dan nama pemilik rekening wajib ikut diisi.' }

  const isi = {
    name,
    kategori,
    level,
    spesialisasi: formData.getAll('spesialisasi').map(String).filter(Boolean).slice(0, 20),
    daily_rate: Math.max(0, angka(formData, 'daily_rate') ?? 0),
    hourly_rate: angka(formData, 'hourly_rate'),
    borongan_multiplier: Math.min(3, Math.max(0.5, angka(formData, 'borongan_multiplier') ?? 1)),
    phone: teks(formData, 'phone', 30),
    address: teks(formData, 'address'),
    bank_name: bank,
    account_number: nomor,
    account_name: pemilik,
    // bank_info tetap diisi: SPK, antrean bayar & pesan WA membacanya sebagai satu kalimat.
    bank_info: teksRekening({ bank_name: bank, account_number: nomor, account_name: pemilik }) ?? teks(formData, 'bank_info_lama'),
    quality_score: skor(formData, 'quality_score'),
    speed_score: skor(formData, 'speed_score'),
    notes: teks(formData, 'notes', 1000),
    photo_url: teks(formData, 'photo_url', 1000),
    ktp_url: teks(formData, 'ktp_url', 1000),
    updated_at: new Date().toISOString(),
  }

  const id = String(formData.get('id') ?? '')
  if (id) {
    const { data, error } = await supabase.from('labours').update(isi).eq('id', id).select('id')
    if (error) return { ok: false, error: error.message }
    // RLS menolak tanpa galat (nol baris) — jangan laporkan berhasil.
    if (!data?.length) return { ok: false, error: 'Data ini bukan milik akun Anda, jadi tidak bisa disunting.' }
    segarkan()
    return { ok: true, id }
  }
  const { data, error } = await supabase.from('labours').insert({ ...isi, owner_id: user.id }).select('id').single()
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true, id: data.id }
}

/** Status kerja tidak pernah otomatis, dan alasannya wajib — termasuk saat mencabut. */
export async function ubahStatusKerja(id: string, status: 'aktif' | 'peringatan' | 'blacklist', alasan: string): Promise<Hasil> {
  const supabase = await createClient()
  const a = alasan.trim()
  if (a.length < 5) return { ok: false, error: 'Tulis alasannya (minimal satu kalimat).' }
  const { data, error } = await supabase
    .from('labours')
    .update({ status_kerja: status, status_alasan: a.slice(0, 500), status_pada: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Data ini bukan milik akun Anda.' }
  segarkan()
  return { ok: true }
}

export async function hapusTenagaKerja(id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('labours').delete().eq('id', id).select('id')
  if (error) return { ok: false, error: error.code === '23503' ? 'Masih dipakai di SPK — ubah statusnya saja.' : error.message }
  if (!data?.length) return { ok: false, error: 'Data ini bukan milik akun Anda.' }
  segarkan()
  return { ok: true }
}

// ------------------------------------------------------------------
// Aktivitas kerja (produktivitas)
// ------------------------------------------------------------------

export async function simpanAktivitas(formData: FormData): Promise<Hasil> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir' }
  const isi = {
    kategori_pekerjaan: teks(formData, 'kategori_pekerjaan', 80) ?? '',
    activity_name: teks(formData, 'activity_name', 160) ?? '',
    skill_kategori: String(formData.get('skill_kategori') ?? 'lainnya'),
    unit: teks(formData, 'unit', 30) ?? '',
    productivity_rate: Math.max(0, angka(formData, 'productivity_rate') ?? 0),
    notes: teks(formData, 'notes'),
    updated_at: new Date().toISOString(),
  }
  if (!isi.kategori_pekerjaan || !isi.activity_name || !isi.unit) return { ok: false, error: 'Kategori, aktivitas, dan satuan wajib diisi' }
  if (!(isi.skill_kategori in KATEGORI_TUKANG)) return { ok: false, error: 'Skill tidak dikenal' }

  const id = String(formData.get('id') ?? '')
  if (id) {
    const { data: lama } = await supabase.from('work_activities').select('owner_id').eq('id', id).maybeSingle()
    if (!lama) return { ok: false, error: 'Aktivitas tidak ditemukan' }
    if (lama.owner_id === user.id) {
      const { error } = await supabase.from('work_activities').update(isi).eq('id', id)
      if (error) return { ok: false, error: error.message }
    } else {
      // Bawaan: buat salinan milik Anda yang menggantikannya.
      const { data: ada } = await supabase.from('work_activities').select('id').eq('menggantikan_id', id).eq('owner_id', user.id).maybeSingle()
      const { error } = ada
        ? await supabase.from('work_activities').update(isi).eq('id', ada.id)
        : await supabase.from('work_activities').insert({ ...isi, owner_id: user.id, menggantikan_id: id })
      if (error) return { ok: false, error: error.message }
    }
  } else {
    const { error } = await supabase.from('work_activities').insert({ ...isi, owner_id: user.id })
    if (error) return { ok: false, error: error.message }
  }
  segarkan()
  return { ok: true }
}

export async function hapusAktivitas(id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('work_activities').delete().eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Aktivitas bawaan tidak bisa dihapus — sunting saja untuk menggantinya.' }
  segarkan()
  return { ok: true }
}
