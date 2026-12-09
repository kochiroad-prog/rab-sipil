'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { notifyWa, rp } from '@/lib/wa-notify'
import { periksaUangKeluar } from '@/lib/eksekusi-data'
import { penahanTermin, spkBolehDibayar } from '@/lib/tahap-spk'

export async function payTermin(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  if (!id) return

  const proofUrl = String(formData.get('proof_url') ?? '').trim() || null
  const note = String(formData.get('note') ?? '').trim() || null

  // ---- Gerbang uang keluar (diperiksa di server, bukan hanya tombolnya) ----
  const { data: t0 } = await supabase.from('labour_termins').select('id, spk_id, project_id, status').eq('id', id).maybeSingle()
  if (!t0) throw new Error('Termin tidak ditemukan.')
  if (t0.status === 'paid') return
  if (!t0.spk_id) throw new Error('Termin tanpa SPK tidak bisa dibayar.')
  const { data: spk } = await supabase.from('manpower_spk').select('status, project_id').eq('id', t0.spk_id).maybeSingle()
  if (!spk || !spkBolehDibayar(spk.status)) throw new Error('SPK belum disepakati — termin belum boleh dibayar.')
  const gerbang = await periksaUangKeluar(supabase, [spk.project_id])
  if (!gerbang.ok) throw new Error(gerbang.alasan)
  const { data: semua } = await supabase
    .from('labour_termins')
    .select('id, amount, status, sort, created_at, is_bonus, is_retensi, description')
    .eq('spk_id', t0.spk_id)
  const penahan = penahanTermin(semua ?? [], id)
  if (penahan) throw new Error(`Termin dibayar berurutan — "${penahan.description ?? 'termin sebelumnya'}" belum lunas.`)

  const { data: termin } = await supabase
    .from('labour_termins')
    .update({
      status: 'paid',
      paid_at: new Date().toISOString(),
      proof_url: proofUrl,
      note,
    })
    .eq('id', id)
    .eq('status', 'pending')
    .select('worker_name, description, amount')
    .single()

  if (termin) {
    await notifyWa(
      'pembayaran_berhasil',
      `Pembayaran upah berhasil\nPemborong: ${termin.worker_name ?? '-'}\nTermin: ${termin.description ?? '-'}\nJumlah: ${rp(termin.amount)}`
    )
  }

  revalidatePath('/upah-kerja')
  revalidatePath('/purchasing/pembayaran')
  revalidatePath('/keuangan')
}
