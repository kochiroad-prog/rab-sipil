'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  buatInstance,
  buildWaConfig,
  fetchGroups,
  logoutInstance,
  normalTujuan,
  qrInstance,
  restartInstance,
  sendWaText,
  statusInstance,
  type StatusInstance,
  type WaGroup,
} from '@/lib/wa'
import { WA_EVENTS } from '@/lib/wa-notify'

type Hasil<T = object> = ({ ok: true } & T) | { ok: false; error: string }

async function konteks() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Sesi berakhir, silakan masuk lagi.')
  const { data: settings } = await supabase.from('wa_settings').select('*').eq('owner_id', user.id).maybeSingle()
  const cfg = buildWaConfig({
    apiUrl: settings?.api_url,
    apiKey: settings?.api_key,
    instance: settings?.instance,
    version: (settings?.api_version as 'auto' | 'v1' | 'v2') ?? 'auto',
  })
  return { supabase, user, settings, cfg }
}

const segarkan = () => revalidatePath('/settings/whatsapp')

export async function simpanKoneksi(f: { api_url: string; api_key: string; instance: string; api_version: string; enabled: boolean; target_number?: string }): Promise<Hasil> {
  const { supabase, user } = await konteks()
  const instance = f.instance.trim()
  if (instance && !/^[A-Za-z0-9_-]{2,40}$/.test(instance)) return { ok: false, error: 'Nama instance hanya huruf, angka, - dan _ (2–40 karakter).' }
  const { error } = await supabase.from('wa_settings').upsert(
    {
      owner_id: user.id,
      api_url: f.api_url.trim() || null,
      api_key: f.api_key.trim() || null,
      instance: instance || null,
      api_version: ['auto', 'v1', 'v2'].includes(f.api_version) ? f.api_version : 'auto',
      enabled: !!f.enabled,
      target_number: f.target_number?.trim() || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'owner_id' },
  )
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

export async function cekStatus(): Promise<Hasil<{ status: StatusInstance }>> {
  const { cfg } = await konteks()
  if (!cfg) return { ok: false, error: 'Isi URL server, API key, dan nama instance dulu.' }
  return { ok: true, status: await statusInstance(cfg) }
}

export async function buatInstanceBaru(): Promise<Hasil<{ qr: string | null; detail: string }>> {
  const { cfg } = await konteks()
  if (!cfg) return { ok: false, error: 'Isi URL server, API key, dan nama instance dulu.' }
  const r = await buatInstance(cfg)
  if (!r.ok) return { ok: false, error: r.detail }
  return { ok: true, qr: r.qr ?? null, detail: r.detail }
}

export async function mintaQr(nomor?: string): Promise<Hasil<{ qr: string | null; kode: string | null; detail: string }>> {
  const { cfg } = await konteks()
  if (!cfg) return { ok: false, error: 'Konfigurasi belum lengkap.' }
  const r = await qrInstance(cfg, nomor)
  if (!r.ok) return { ok: false, error: r.detail }
  return { ok: true, qr: r.qr, kode: r.kode, detail: r.detail }
}

export async function aksiInstance(aksi: 'restart' | 'logout'): Promise<Hasil<{ detail: string }>> {
  const { cfg } = await konteks()
  if (!cfg) return { ok: false, error: 'Konfigurasi belum lengkap.' }
  const r = aksi === 'restart' ? await restartInstance(cfg) : await logoutInstance(cfg)
  return r.ok ? { ok: true, detail: r.detail } : { ok: false, error: r.detail }
}

export async function ambilGrup(): Promise<Hasil<{ groups: WaGroup[]; detail: string }>> {
  const { supabase, user, cfg } = await konteks()
  if (!cfg) return { ok: false, error: 'Konfigurasi belum lengkap.' }
  const r = await fetchGroups(cfg)
  if (!r.ok) return { ok: false, error: r.detail }
  await supabase.from('wa_settings').update({ grup_cache: r.groups }).eq('owner_id', user.id)
  segarkan()
  return { ok: true, groups: r.groups, detail: r.detail }
}

export async function simpanEvent(eventKey: string, f: { enabled: boolean; target: string }): Promise<Hasil> {
  if (!WA_EVENTS.some((e) => e.key === eventKey)) return { ok: false, error: 'Event tidak dikenal.' }
  const { supabase, user } = await konteks()
  const target = f.target.trim()
  if (target && !normalTujuan(target)) return { ok: false, error: 'Tujuan tidak valid (pilih grup atau isi nomor).' }
  const { error } = await supabase
    .from('wa_event_settings')
    .upsert({ owner_id: user.id, event_key: eventKey, enabled: !!f.enabled, target_number: target || null }, { onConflict: 'owner_id,event_key' })
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

export async function tesKirim(target: string, label: string): Promise<Hasil<{ detail: string }>> {
  const { supabase, user, cfg } = await konteks()
  if (!cfg) return { ok: false, error: 'Konfigurasi belum lengkap.' }
  const to = normalTujuan(target)
  if (!to) return { ok: false, error: 'Tujuan belum diisi.' }
  const r = await sendWaText(cfg, { to, text: `✅ Tes notifikasi GoStruc\n${label}\n${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB` })
  await supabase.from('wa_logs').insert({ owner_id: user.id, event_key: 'tes', target: to, message: `Tes: ${label}`, status: r.ok ? 'sent' : 'failed', response: r.detail.slice(0, 1000) })
  segarkan()
  if (r.ok) return { ok: true, detail: 'Terkirim.' }
  const petunjuk = to.endsWith('@g.us') ? ' — pastikan nomor instance adalah anggota grup tersebut.' : ''
  return { ok: false, error: r.detail + petunjuk }
}

export async function simpanKontak(f: { id?: string; nama: string; nomor: string; peran?: string }): Promise<Hasil> {
  const { supabase, user } = await konteks()
  if (!f.nama.trim() || !normalTujuan(f.nomor)) return { ok: false, error: 'Nama dan nomor wajib diisi dengan benar.' }
  const row = { owner_id: user.id, nama: f.nama.trim(), nomor: normalTujuan(f.nomor)!, peran: f.peran?.trim() || null }
  const { error } = f.id ? await supabase.from('wa_contacts').update(row).eq('id', f.id) : await supabase.from('wa_contacts').insert(row)
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

export async function hapusKontak(id: string): Promise<Hasil> {
  const { supabase } = await konteks()
  const { error } = await supabase.from('wa_contacts').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

export async function kirimUlangLog(logId: string): Promise<Hasil<{ detail: string }>> {
  const { supabase, user, cfg } = await konteks()
  if (!cfg) return { ok: false, error: 'Konfigurasi belum lengkap.' }
  const { data: log } = await supabase.from('wa_logs').select('target, message, event_key').eq('id', logId).maybeSingle()
  if (!log?.target || !log.message) return { ok: false, error: 'Log tidak ditemukan.' }
  const r = await sendWaText(cfg, { to: log.target, text: log.message })
  await supabase.from('wa_logs').insert({ owner_id: user.id, event_key: log.event_key, target: log.target, message: log.message, status: r.ok ? 'sent' : 'failed', response: `[kirim ulang] ${r.detail}`.slice(0, 1000) })
  segarkan()
  return r.ok ? { ok: true, detail: 'Terkirim ulang.' } : { ok: false, error: r.detail }
}

/** Kirim ulang antrean yang gagal (dipanggil tombol; cron harian juga melakukannya). */
export async function kirimAntrean(): Promise<Hasil<{ terkirim: number; gagal: number }>> {
  const { supabase, user, settings, cfg } = await konteks()
  if (!cfg || !settings?.enabled) return { ok: false, error: 'Notifikasi WA nonaktif atau konfigurasi belum lengkap.' }
  const { data: items } = await supabase
    .from('wa_queue')
    .select('*')
    .eq('owner_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(25)
  let terkirim = 0
  let gagal = 0
  for (const it of items ?? []) {
    const res = await sendWaText(cfg, { to: it.target as string, text: it.text as string })
    if (res.ok) {
      terkirim++
      await supabase.from('wa_queue').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', it.id)
    } else {
      gagal++
      const attempts = (Number(it.attempts) || 0) + 1
      await supabase
        .from('wa_queue')
        .update({
          attempts,
          last_error: res.detail?.slice(0, 500) ?? null,
          next_attempt_at: new Date(Date.now() + Math.min(attempts * 10, 120) * 60000).toISOString(),
          status: attempts >= 12 ? 'dead' : 'pending',
        })
        .eq('id', it.id)
    }
  }
  segarkan()
  return { ok: true, terkirim, gagal }
}
