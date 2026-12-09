'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { SpkApproverRole } from '@/types/database'
import { notifyWa, rp } from '@/lib/wa-notify'
import { bolehUbahNilai } from '@/lib/tahap-spk'

type Klien = Awaited<ReturnType<typeof createClient>>

/** Penjaga server: nilai SPK hanya boleh berubah selagi draft (dulu hanya tombolnya yang disembunyikan). */
async function tolakBilaBukanDraft(supabase: Klien, spkId: string) {
  const { data } = await supabase.from('manpower_spk').select('status').eq('id', spkId).maybeSingle()
  if (!data) throw new Error('SPK tidak ditemukan.')
  if (!bolehUbahNilai(data.status)) {
    throw new Error('SPK sudah Nilai Final / disepakati — nilainya beku. Kembalikan ke draft dulu untuk mengubah.')
  }
}

const DEFAULT_CLAUSES: { title: string; body: string }[] = [
  {
    title: 'Retensi / Jaminan Pemeliharaan',
    body: 'Sebesar 5% dari nilai borongan ditahan sebagai jaminan pemeliharaan, dibayarkan setelah masa pemeliharaan 90 hari kalender selesai dan tidak ada cacat pekerjaan.',
  },
  {
    title: 'Denda Keterlambatan',
    body: 'Keterlambatan penyelesaian pekerjaan dari jadwal yang disepakati dikenakan denda 1‰ (satu permil) per hari dari nilai borongan, maksimal 5% dari nilai borongan.',
  },
  {
    title: 'K3 & Keselamatan Kerja',
    body: 'Pemborong wajib menyediakan alat pelindung diri (APD) bagi seluruh pekerjanya dan mematuhi prosedur keselamatan kerja di lokasi proyek. Kecelakaan kerja akibat kelalaian menjadi tanggung jawab pemborong.',
  },
  {
    title: 'Ketentuan Material',
    body: 'Material kerja disediakan oleh pemberi kerja kecuali disebutkan lain dalam rincian pekerjaan. Nilai borongan pada dokumen ini adalah upah jasa kerja.',
  },
  {
    title: 'Serah Terima Pekerjaan',
    body: 'Pekerjaan dinyatakan selesai setelah pemeriksaan bersama oleh kedua pihak dan Berita Acara Serah Terima ditandatangani.',
  },
]

function strOrNull(formData: FormData, key: string) {
  const v = String(formData.get(key) ?? '').trim()
  return v || null
}

export async function createSpk(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const projectId = String(formData.get('project_id') ?? '')
  if (!projectId) return

  // ---- Integrasi master Tenaga Kerja: pilih yang ada, atau daftarkan yang baru ----
  const peran = (['mandor', 'tukang', 'kenek'] as const).find((p) => p === formData.get('peran')) ?? 'tukang'
  const porsi = { mandor: 70, tukang: 80, kenek: 90 }[peran]
  let labourId = strOrNull(formData, 'labour_id')
  const workerName = strOrNull(formData, 'worker_name')
  const workerPhone = strOrNull(formData, 'worker_phone')
  if (labourId) {
    const { data: lab } = await supabase.from('labours').select('id, phone, owner_id, status_kerja, status_alasan, name').eq('id', labourId).maybeSingle()
    // Blacklist dijaga di server, bukan cuma disembunyikan dari pilihan.
    if (lab?.status_kerja === 'blacklist') throw new Error(`${lab.name} berstatus blacklist: ${lab.status_alasan ?? ''}`)
    if (!lab) labourId = null
    // HP yang baru dilengkapi di SPK ikut tersimpan ke master (hanya bila masih kosong & milik sendiri)
    else if (!lab.phone && workerPhone && lab.owner_id === user.id) await supabase.from('labours').update({ phone: workerPhone }).eq('id', lab.id)
  }
  if (!labourId && workerName) {
    const { data: baru } = await supabase
      .from('labours')
      .insert({
        owner_id: user.id,
        name: workerName,
        phone: workerPhone,
        kategori: peran === 'mandor' ? 'mandor' : peran === 'kenek' ? 'helper' : 'lainnya',
        daily_rate: 0,
        notes: 'Didaftarkan otomatis dari SPK — lengkapi kategori, upah harian & rekening.',
      })
      .select('id')
      .single()
    labourId = baru?.id ?? null
  }

  const { data: spk, error } = await supabase
    .from('manpower_spk')
    .insert({
      owner_id: user.id,
      project_id: projectId,
      labour_id: labourId,
      peran,
      porsi_tetap_pct: porsi,
      manpower_plan_id: strOrNull(formData, 'manpower_plan_id'),
      client_name: strOrNull(formData, 'client_name'),
      worker_name: workerName,
      worker_phone: workerPhone,
      spk_date: strOrNull(formData, 'spk_date') ?? new Date().toISOString().slice(0, 10),
      start_date: strOrNull(formData, 'start_date'),
      end_date: strOrNull(formData, 'end_date'),
      sanksi_text: strOrNull(formData, 'sanksi_text'),
    })
    .select('id')
    .single()

  if (error || !spk) return

  await supabase.from('manpower_spk_clauses').insert(
    DEFAULT_CLAUSES.map((c, idx) => ({ spk_id: spk.id, title: c.title, body: c.body, sort: idx }))
  )

  revalidatePath(`/projects/${projectId}/manpower/spk`)
  redirect(`/projects/${projectId}/manpower/spk/${spk.id}`)
}

export async function updateSpkHeader(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const { data: cur } = await supabase.from('manpower_spk').select('status').eq('id', id).maybeSingle()
  const draft = cur ? bolehUbahNilai(cur.status) : false

  await supabase
    .from('manpower_spk')
    .update({
      ...(draft
        ? {
            client_name: strOrNull(formData, 'client_name'),
            worker_name: strOrNull(formData, 'worker_name'),
            worker_phone: strOrNull(formData, 'worker_phone'),
            spk_date: strOrNull(formData, 'spk_date'),
            sanksi_text: strOrNull(formData, 'sanksi_text'),
          }
        : {}),
      start_date: strOrNull(formData, 'start_date'),
      end_date: strOrNull(formData, 'end_date'),
      note: strOrNull(formData, 'note'),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)

  revalidatePath(`/projects/${projectId}/manpower/spk/${id}`)
}

async function recomputeGrandTotal(supabase: Awaited<ReturnType<typeof createClient>>, spkId: string) {
  const { data: items } = await supabase.from('manpower_spk_items').select('total').eq('spk_id', spkId)
  const grandTotal = (items ?? []).reduce((s, it) => s + Number(it.total || 0), 0)
  await supabase.from('manpower_spk').update({ grand_total: grandTotal }).eq('id', spkId)
}

export async function addSpkItem(formData: FormData) {
  const supabase = await createClient()
  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const qty = Number(formData.get('qty') ?? 1)
  const price = Number(formData.get('price') ?? 0)
  await tolakBilaBukanDraft(supabase, spkId)

  await supabase.from('manpower_spk_items').insert({
    spk_id: spkId,
    description: strOrNull(formData, 'description'),
    qty,
    unit: strOrNull(formData, 'unit'),
    price,
    total: qty * price,
  })

  await recomputeGrandTotal(supabase, spkId)
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
}

export async function deleteSpkItem(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')

  await tolakBilaBukanDraft(supabase, spkId)
  await supabase.from('manpower_spk_items').delete().eq('id', id).eq('spk_id', spkId)
  await recomputeGrandTotal(supabase, spkId)
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
}

export async function addClause(formData: FormData) {
  const supabase = await createClient()
  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  await tolakBilaBukanDraft(supabase, spkId)

  const { count } = await supabase
    .from('manpower_spk_clauses')
    .select('*', { count: 'exact', head: true })
    .eq('spk_id', spkId)

  await supabase.from('manpower_spk_clauses').insert({
    spk_id: spkId,
    title: strOrNull(formData, 'title') ?? 'Klausul Baru',
    body: strOrNull(formData, 'body') ?? '',
    sort: count ?? 0,
  })

  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
}

export async function deleteClause(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  await tolakBilaBukanDraft(supabase, spkId)
  await supabase.from('manpower_spk_clauses').delete().eq('id', id).eq('spk_id', spkId)
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
}

export async function saveClauseAsTemplate(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const title = strOrNull(formData, 'title')
  const body = strOrNull(formData, 'body')
  const projectId = String(formData.get('project_id') ?? '')
  const spkId = String(formData.get('spk_id') ?? '')
  if (!title) return

  await supabase.from('spk_clause_templates').insert({ owner_id: user.id, title, body })
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
}

export async function addClauseFromTemplate(formData: FormData) {
  const supabase = await createClient()
  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const templateId = String(formData.get('template_id') ?? '')
  if (!templateId) return
  await tolakBilaBukanDraft(supabase, spkId)

  const { data: tpl } = await supabase.from('spk_clause_templates').select('*').eq('id', templateId).maybeSingle()
  if (!tpl) return

  const { count } = await supabase
    .from('manpower_spk_clauses')
    .select('*', { count: 'exact', head: true })
    .eq('spk_id', spkId)

  await supabase.from('manpower_spk_clauses').insert({ spk_id: spkId, title: tpl.title, body: tpl.body, sort: count ?? 0 })
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
}

export async function saveApproval(formData: FormData) {
  const supabase = await createClient()
  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const role = String(formData.get('role') ?? '') as SpkApproverRole
  const name = strOrNull(formData, 'name')
  const signatureUrl = strOrNull(formData, 'signature_data_url')
  if (!spkId || !role) return

  const { data: spk } = await supabase.from('manpower_spk').select('approvals').eq('id', spkId).maybeSingle()
  const approvals = (spk?.approvals ?? {}) as Record<string, unknown>
  approvals[role] = { name, signature_url: signatureUrl, signed_at: new Date().toISOString() }

  await supabase.from('manpower_spk').update({ approvals, updated_at: new Date().toISOString() }).eq('id', spkId)
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
}

export async function addTermin(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const workerName = strOrNull(formData, 'worker_name')
  const amount = Number(formData.get('amount') ?? 0)
  await tolakBilaBukanDraft(supabase, spkId)
  if (!(amount > 0)) throw new Error('Nominal termin harus lebih dari 0.')

  const { count } = await supabase.from('labour_termins').select('*', { count: 'exact', head: true }).eq('spk_id', spkId)

  await supabase.from('labour_termins').insert({
    owner_id: user.id,
    spk_id: spkId,
    project_id: projectId,
    worker_name: workerName,
    description: strOrNull(formData, 'description'),
    amount,
    is_retensi: formData.get('is_retensi') === 'on',
    sort: count ?? 0,
  })

  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
  revalidatePath('/upah-kerja')
}

export async function deleteTermin(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const spkId = String(formData.get('spk_id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const { data: t } = await supabase.from('labour_termins').select('status, is_bonus').eq('id', id).maybeSingle()
  if (t?.status === 'paid') throw new Error('Termin yang sudah dibayar tidak bisa dihapus.')
  if (!t?.is_bonus) await tolakBilaBukanDraft(supabase, spkId)
  await supabase.from('labour_termins').delete().eq('id', id)
  revalidatePath(`/projects/${projectId}/manpower/spk/${spkId}`)
  revalidatePath('/upah-kerja')
}

export async function agreeSpk(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const { data: cur } = await supabase.from('manpower_spk').select('status, approvals').eq('id', id).maybeSingle()
  if (cur?.status !== 'final') throw new Error('SPK harus berstatus Nilai Final sebelum disepakati.')
  const ttd = (cur.approvals ?? {}) as Record<string, { signed_at?: string } | undefined>
  if (!ttd.pemborong?.signed_at) throw new Error('Pemborong/tukang belum menandatangani SPK.')
  const { data: spk } = await supabase
    .from('manpower_spk')
    .update({ status: 'agreed', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'final')
    .select('spk_number, worker_name, grand_total')
    .single()

  if (spk) {
    await notifyWa(
      'spk_disetujui',
      `SPK disepakati\nNo: ${spk.spk_number}\nPemborong: ${spk.worker_name ?? '-'}\nNilai: ${rp(spk.grand_total)}`
    )
  }

  revalidatePath(`/projects/${projectId}/manpower/spk/${id}`)
  revalidatePath('/upah-kerja')
}

export async function updateSpkStatus(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const status = String(formData.get('status') ?? '')
  const { data: cur } = await supabase.from('manpower_spk').select('status').eq('id', id).maybeSingle()
  // Jalan ke final/agreed hanya lewat tombol tahapnya sendiri (dengan syarat); di sini hanya kelanjutannya.
  const boleh: Record<string, string[]> = {
    draft: ['cancelled'],
    final: ['cancelled'],
    agreed: ['in_progress', 'done', 'cancelled'],
    in_progress: ['done', 'cancelled'],
    done: ['in_progress'],
  }
  if (!cur || !(boleh[cur.status] ?? []).includes(status)) {
    throw new Error(`Status SPK tidak bisa diubah dari "${cur?.status}" ke "${status}" lewat sini.`)
  }
  await supabase.from('manpower_spk').update({ status, updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath(`/projects/${projectId}/manpower/spk/${id}`)
  revalidatePath(`/projects/${projectId}/manpower/spk`)
}

export async function deleteSpk(formData: FormData) {
  const supabase = await createClient()
  const id = String(formData.get('id') ?? '')
  const projectId = String(formData.get('project_id') ?? '')
  const { data: cur } = await supabase.from('manpower_spk').select('status').eq('id', id).maybeSingle()
  const { count: lunas } = await supabase.from('labour_termins').select('*', { count: 'exact', head: true }).eq('spk_id', id).eq('status', 'paid')
  if ((lunas ?? 0) > 0) throw new Error('SPK yang sudah ada pembayarannya tidak bisa dihapus — batalkan saja.')
  if (cur && !['draft', 'cancelled'].includes(cur.status)) throw new Error('Hanya SPK draft atau dibatalkan yang bisa dihapus.')
  await supabase.from('manpower_spk').delete().eq('id', id)
  revalidatePath(`/projects/${projectId}/manpower/spk`)
}
