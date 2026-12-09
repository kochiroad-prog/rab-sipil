import { createClient } from '@/lib/supabase/server'
import WhatsappClient from '@/components/whatsapp/WhatsappClient'

export const metadata = { title: 'WhatsApp' }

export default async function WhatsappSettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const uid = user?.id ?? ''

  const [{ data: settings }, { data: events }, { data: logs }, { count: antrean }, { data: kontak }] = await Promise.all([
    supabase.from('wa_settings').select('*').eq('owner_id', uid).maybeSingle(),
    supabase.from('wa_event_settings').select('event_key, enabled, target_number').eq('owner_id', uid),
    supabase.from('wa_logs').select('id, event_key, target, message, status, response, created_at').eq('owner_id', uid).order('created_at', { ascending: false }).limit(40),
    supabase.from('wa_queue').select('*', { count: 'exact', head: true }).eq('owner_id', uid).eq('status', 'pending'),
    supabase.from('wa_contacts').select('id, nama, nomor, peran').eq('owner_id', uid).order('nama'),
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-medium tracking-tight text-slate-900">WhatsApp</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Sambungkan nomor WhatsApp lewat Evolution API langsung dari sini — buat instance, scan QR, pilih grup tujuan,
          lalu atur notifikasi per kejadian. Gunakan instance yang berbeda dari Rabtor.
        </p>
      </div>
      <WhatsappClient
        settings={{
          api_url: settings?.api_url ?? '',
          api_key: settings?.api_key ?? '',
          instance: settings?.instance ?? '',
          api_version: settings?.api_version ?? 'auto',
          enabled: !!settings?.enabled,
          target_number: settings?.target_number ?? '',
          grup: ((settings?.grup_cache as { id: string; subject: string }[] | null) ?? []),
        }}
        events={(events ?? []).map((e) => ({ key: e.event_key, enabled: e.enabled, target: e.target_number ?? '' }))}
        logs={logs ?? []}
        antrean={antrean ?? 0}
        kontak={kontak ?? []}
      />
    </div>
  )
}
