'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { notifyWa, rp } from '@/lib/wa-notify'
import {
  SKEMA_PERAN,
  bolehUbahNilai,
  hitungBonus,
  nilaiTetap,
  polaTermin,
  spkBolehDibayar,
  syaratNilaiFinal,
  type PeranSpk,
} from '@/lib/tahap-spk'

type Hasil = { ok: true; info?: string } | { ok: false; error: string }

function segarkan(projectId: string, spkId: string) {
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
  revalidatePath(`/projects/${projectId}/manpower/spk`)
  revalidatePath(`/projects/${projectId}/produksi`)
  revalidatePath('/upah-kerja')
}

async function ambil(spkId: string) {
  const supabase = await createClient()
  const { data: spk } = await supabase
    .from('manpower_spk')
    .select('id, project_id, status, grand_total, porsi_tetap_pct, peran, worker_name, worker_phone, spk_number')
    .eq('id', spkId)
    .maybeSingle()
  return { supabase, spk }
}

export async function aturPeran(spkId: string, peran: PeranSpk, porsiTetap: number): Promise<Hasil> {
  const { supabase, spk } = await ambil(spkId)
  if (!spk) return { ok: false, error: 'SPK tidak ditemukan.' }
  if (!bolehUbahNilai(spk.status)) return { ok: false, error: 'Peran & porsi hanya bisa diubah selagi SPK draft.' }
  if (!(peran in SKEMA_PERAN)) return { ok: false, error: 'Peran tidak dikenal.' }
  const porsi = Math.round(Number(porsiTetap) * 100) / 100
  if (!(porsi >= 50 && porsi <= 100)) return { ok: false, error: 'Porsi upah tetap harus 50–100%.' }
  const { error } = await supabase.from('manpower_spk').update({ peran, porsi_tetap_pct: porsi }).eq('id', spkId)
  if (error) return { ok: false, error: error.message }
  segarkan(spk.project_id, spkId)
  return { ok: true }
}

/** Ganti termin biasa (yang belum dibayar) dengan pola persen atas UPAH TETAP. */
export async function buatTerminOtomatis(spkId: string, pola: number[]): Promise<Hasil> {
  const { supabase, spk } = await ambil(spkId)
  if (!spk) return { ok: false, error: 'SPK tidak ditemukan.' }
  if (!bolehUbahNilai(spk.status)) return { ok: false, error: 'Termin hanya bisa disusun selagi SPK draft.' }
  const bersih = pola.map(Number).filter((p) => p > 0)
  if (bersih.length === 0) return { ok: false, error: 'Pola termin kosong.' }
  const tetap = nilaiTetap(spk.grand_total, spk.porsi_tetap_pct)
  if (!(tetap > 0)) return { ok: false, error: 'Nilai SPK masih Rp 0 — isi rincian pekerjaan dulu.' }
  const { count: lunas } = await supabase.from('labour_termins').select('*', { count: 'exact', head: true }).eq('spk_id', spkId).eq('status', 'paid')
  if ((lunas ?? 0) > 0) return { ok: false, error: 'Sudah ada termin yang dibayar — susun termin manual.' }
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir.' }

  await supabase.from('labour_termins').delete().eq('spk_id', spkId).eq('is_bonus', false).eq('status', 'pending')
  const nilai = polaTermin(tetap, bersih)
  const { error } = await supabase.from('labour_termins').insert(
    nilai.map((amount, i) => ({
      owner_id: user.id,
      spk_id: spkId,
      project_id: spk.project_id,
      worker_name: spk.worker_name,
      description: i === nilai.length - 1 && nilai.length > 1 ? `Termin ${i + 1} (pelunasan upah tetap)` : `Termin ${i + 1}`,
      amount,
      sort: i,
    })),
  )
  if (error) return { ok: false, error: error.message }
  segarkan(spk.project_id, spkId)
  return { ok: true }
}

export async function tandaiNilaiFinal(spkId: string): Promise<Hasil> {
  const { supabase, spk } = await ambil(spkId)
  if (!spk) return { ok: false, error: 'SPK tidak ditemukan.' }
  if (spk.status !== 'draft') return { ok: false, error: 'Hanya SPK draft yang bisa dikunci jadi Nilai Final.' }
  const [{ count: jumlahItem }, { data: termins }] = await Promise.all([
    supabase.from('manpower_spk_items').select('*', { count: 'exact', head: true }).eq('spk_id', spkId),
    supabase.from('labour_termins').select('id, amount, status, sort, created_at, is_bonus, is_retensi').eq('spk_id', spkId),
  ])
  const kurang = syaratNilaiFinal({
    grand_total: Number(spk.grand_total),
    porsi_tetap_pct: Number(spk.porsi_tetap_pct),
    worker_name: spk.worker_name,
    worker_phone: spk.worker_phone,
    jumlahItem: jumlahItem ?? 0,
    termins: (termins ?? []).map((t) => ({ ...t, amount: Number(t.amount) })),
  })
  if (kurang.length) return { ok: false, error: kurang.join(' · ') }
  const { error } = await supabase
    .from('manpower_spk')
    .update({ status: 'final', final_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', spkId)
    .eq('status', 'draft')
  if (error) return { ok: false, error: error.message }
  segarkan(spk.project_id, spkId)
  return { ok: true }
}

/** Kembali ke draft menghapus tanda tangan — persetujuan atas nilai lama tidak ikut ke nilai baru. */
export async function kembalikanKeDraft(spkId: string, alasan: string): Promise<Hasil> {
  const { supabase, spk } = await ambil(spkId)
  if (!spk) return { ok: false, error: 'SPK tidak ditemukan.' }
  if (!['final', 'agreed'].includes(spk.status)) return { ok: false, error: 'Hanya SPK final/disepakati yang bisa dikembalikan.' }
  if (!alasan?.trim()) return { ok: false, error: 'Tulis alasan mengembalikan ke draft.' }
  const { count: lunas } = await supabase.from('labour_termins').select('*', { count: 'exact', head: true }).eq('spk_id', spkId).eq('status', 'paid')
  if ((lunas ?? 0) > 0) return { ok: false, error: 'Sudah ada termin yang dibayar — nilai SPK tidak bisa dibuka lagi.' }
  const { error } = await supabase
    .from('manpower_spk')
    .update({
      status: 'draft',
      final_at: null,
      approvals: {},
      note: `[Dikembalikan ke draft ${new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' })}: ${alasan.trim()}]`,
      updated_at: new Date().toISOString(),
    })
    .eq('id', spkId)
  if (error) return { ok: false, error: error.message }
  segarkan(spk.project_id, spkId)
  return { ok: true }
}

// ------------------------------------------------------------------ bonus

export async function simpanPenilaianBonus(
  spkId: string,
  nilai: Record<string, { persen: number; catatan?: string }>,
): Promise<Hasil> {
  const { supabase, spk } = await ambil(spkId)
  if (!spk) return { ok: false, error: 'SPK tidak ditemukan.' }
  if (!spkBolehDibayar(spk.status)) return { ok: false, error: 'Bonus baru bisa dinilai setelah SPK disepakati.' }
  const skema = SKEMA_PERAN[spk.peran as PeranSpk] ?? SKEMA_PERAN.tukang
  const kunci = new Set(skema.kriteria.map((k) => k.key))
  const rows = Object.entries(nilai)
    .filter(([k, v]) => kunci.has(k) && Number.isFinite(Number(v.persen)))
    .map(([k, v]) => ({
      spk_id: spkId,
      kriteria: k,
      persen_tercapai: Math.min(100, Math.max(0, Math.round(Number(v.persen) * 100) / 100)),
      catatan: v.catatan?.trim() || null,
      dinilai_at: new Date().toISOString(),
    }))
  if (rows.length === 0) return { ok: false, error: 'Tidak ada nilai yang diisi.' }
  const { count: bonusLunas } = await supabase
    .from('labour_termins')
    .select('*', { count: 'exact', head: true })
    .eq('spk_id', spkId)
    .eq('is_bonus', true)
    .eq('status', 'paid')
  if ((bonusLunas ?? 0) > 0) return { ok: false, error: 'Bonus sudah dibayar — penilaian terkunci.' }
  const { error } = await supabase.from('spk_bonus_penilaian').upsert(rows, { onConflict: 'spk_id,kriteria' })
  if (error) return { ok: false, error: error.message }
  segarkan(spk.project_id, spkId)
  return { ok: true }
}

/** Jadikan bonus yang tercapai sebagai SATU termin bonus (dibayar paling akhir, lewat menu Upah Kerja). */
export async function cairkanBonus(spkId: string): Promise<Hasil> {
  const { supabase, spk } = await ambil(spkId)
  if (!spk) return { ok: false, error: 'SPK tidak ditemukan.' }
  if (!spkBolehDibayar(spk.status)) return { ok: false, error: 'SPK belum disepakati.' }
  const { data: pen } = await supabase.from('spk_bonus_penilaian').select('kriteria, persen_tercapai').eq('spk_id', spkId)
  const peta = Object.fromEntries((pen ?? []).map((p) => [p.kriteria, Number(p.persen_tercapai)]))
  const b = hitungBonus(Number(spk.grand_total), Number(spk.porsi_tetap_pct), spk.peran as PeranSpk, peta)
  if (!b.lengkap) return { ok: false, error: 'Semua kriteria bonus harus dinilai dulu.' }

  const { data: ada } = await supabase.from('labour_termins').select('id, status').eq('spk_id', spkId).eq('is_bonus', true).maybeSingle()
  if (ada?.status === 'paid') return { ok: false, error: 'Bonus sudah dibayar.' }

  if (b.dicapai <= 0) {
    if (ada) await supabase.from('labour_termins').delete().eq('id', ada.id)
    segarkan(spk.project_id, spkId)
    return { ok: true, info: `Tidak ada bonus yang tercapai. ${rp(b.hangus)} kembali menjadi margin proyek.` }
  }
  const deskripsi = `Bonus kinerja (${SKEMA_PERAN[spk.peran as PeranSpk]?.rumus ?? ''}) — ${Math.round((b.dicapai / Math.max(1, b.pool)) * 100)}% tercapai`
  if (ada) {
    const { error } = await supabase.from('labour_termins').update({ amount: b.dicapai, description: deskripsi }).eq('id', ada.id)
    if (error) return { ok: false, error: error.message }
  } else {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'Sesi berakhir.' }
    const { error } = await supabase.from('labour_termins').insert({
      owner_id: user.id,
      spk_id: spkId,
      project_id: spk.project_id,
      worker_name: spk.worker_name,
      description: deskripsi,
      amount: b.dicapai,
      is_bonus: true,
      sort: 999,
    })
    if (error) return { ok: false, error: error.message }
  }
  await notifyWa(
    'bonus_siap',
    `Bonus kinerja siap dibayar\nSPK: ${spk.spk_number}\nPenerima: ${spk.worker_name ?? '-'}\nBonus: ${rp(b.dicapai)} dari ${rp(b.pool)}\nKembali ke margin: ${rp(b.hangus)}`,
  )
  segarkan(spk.project_id, spkId)
  return { ok: true, info: `Termin bonus ${rp(b.dicapai)} dibuat. ${rp(b.hangus)} kembali menjadi margin proyek.` }
}

/**
 * Ambil item pekerjaan SPK dari RAB: qty = volume RAB, harga = komponen UPAH di HPP
 * (dari rincian AHSP). Dengan begitu nilai SPK langsung bisa dibandingkan dengan anggaran upah.
 */
export async function ambilItemDariRab(spkId: string, rabIds: string[], skalaPct = 100): Promise<Hasil> {
  const { supabase, spk } = await ambil(spkId)
  if (!spk) return { ok: false, error: 'SPK tidak ditemukan.' }
  if (!bolehUbahNilai(spk.status)) return { ok: false, error: 'Item hanya bisa ditambah selagi SPK draft.' }
  if (rabIds.length === 0) return { ok: false, error: 'Pilih minimal satu pekerjaan.' }
  const skala = Math.min(200, Math.max(10, Number(skalaPct) || 100)) / 100
  const { muatDataHarga } = await import('@/lib/mesin-harga-data')
  const data = await muatDataHarga(supabase, spk.project_id)
  if (!data) return { ok: false, error: 'Data proyek tidak ditemukan.' }
  const dipilih = data.baris.filter((b) => rabIds.includes(b.id) && (b.rincian?.upah ?? 0) > 0)
  if (dipilih.length === 0) return { ok: false, error: 'Pekerjaan terpilih tidak punya komponen upah di AHSP.' }
  const { count } = await supabase.from('manpower_spk_items').select('*', { count: 'exact', head: true }).eq('spk_id', spkId)
  const rows = dipilih.map((b, i) => {
    const price = Math.round(b.rincian!.upah * skala)
    return {
      spk_id: spkId,
      description: b.name,
      qty: b.volume,
      unit: b.unit,
      price,
      total: Math.round(price * b.volume),
      sort: (count ?? 0) + i,
    }
  })
  const { error } = await supabase.from('manpower_spk_items').insert(rows)
  if (error) return { ok: false, error: error.message }
  const { data: items } = await supabase.from('manpower_spk_items').select('total').eq('spk_id', spkId)
  const grand = (items ?? []).reduce((a, it) => a + Number(it.total || 0), 0)
  await supabase.from('manpower_spk').update({ grand_total: grand, updated_at: new Date().toISOString() }).eq('id', spkId)
  segarkan(spk.project_id, spkId)
  return { ok: true, info: `${rows.length} pekerjaan ditambahkan dari RAB.` }
}
