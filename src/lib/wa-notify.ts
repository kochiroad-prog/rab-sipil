import { createClient } from '@/lib/supabase/server'
import { buildWaConfig, normalTujuan, sendWaMedia, sendWaText } from './wa'

export { WA_EVENTS, type WaEvent } from './wa-notify-events'

export type NotifyResult = { sent: boolean; reason: string }

type Lampiran = { base64: string; fileName: string; mimetype?: string }

/**
 * Kirim notifikasi WA untuk sebuah event (teks, opsional lampiran PDF).
 * Aman dipanggil dari server action — tidak pernah melempar dan tidak menggagalkan transaksi utama.
 * Gagal kirim → masuk antrean kirim-ulang.
 */
export async function notifyWa(eventKey: string, message: string, lampiran?: Lampiran): Promise<NotifyResult> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { sent: false, reason: 'Tidak ada sesi user.' }

    const { data: settings } = await supabase.from('wa_settings').select('*').eq('owner_id', user.id).maybeSingle()
    if (!settings?.enabled) return { sent: false, reason: 'Notifikasi WA masih nonaktif.' }

    const { data: ev } = await supabase
      .from('wa_event_settings')
      .select('*')
      .eq('owner_id', user.id)
      .eq('event_key', eventKey)
      .maybeSingle()
    if (ev && ev.enabled === false) return { sent: false, reason: 'Event ini dimatikan.' }

    const target = normalTujuan(ev?.target_number || settings.target_number || '')
    if (!target) return { sent: false, reason: 'Tujuan (grup/nomor) belum diatur.' }

    const cfg = buildWaConfig({
      apiUrl: settings.api_url,
      apiKey: settings.api_key,
      instance: settings.instance,
      version: settings.api_version as 'auto' | 'v1' | 'v2',
    })
    if (!cfg) return { sent: false, reason: 'Konfigurasi API belum lengkap.' }

    const res = lampiran
      ? await sendWaMedia(cfg, { to: target, media: lampiran.base64, fileName: lampiran.fileName, caption: message, mimetype: lampiran.mimetype })
      : await sendWaText(cfg, { to: target, text: message })

    await supabase.from('wa_logs').insert({
      owner_id: user.id,
      event_key: eventKey,
      target,
      message: lampiran ? `${message}\n[lampiran: ${lampiran.fileName}]` : message,
      status: res.ok ? 'sent' : 'failed',
      response: res.detail?.slice(0, 1000) ?? null,
    })

    if (!res.ok) {
      // Lampiran tidak diantrekan (ukurannya besar); teksnya tetap dikirim ulang.
      await supabase.from('wa_queue').insert({
        owner_id: user.id,
        event_key: eventKey,
        target,
        text: lampiran ? `${message}\n(Lampiran ${lampiran.fileName} gagal terkirim — unduh dari aplikasi)` : message,
        status: 'pending',
        attempts: 0,
        last_error: res.detail?.slice(0, 500) ?? null,
      })
      return { sent: false, reason: (res.detail || 'gagal kirim') + ' — masuk antrean kirim-ulang' }
    }
    return { sent: true, reason: 'Terkirim' }
  } catch (e) {
    return { sent: false, reason: e instanceof Error ? e.message : 'error tak terduga' }
  }
}

export function rp(n: number | null | undefined): string {
  return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID')
}
