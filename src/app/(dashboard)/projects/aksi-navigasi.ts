'use server'

import { createClient } from '@/lib/supabase/server'

export type ProyekNav = { id: string; name: string; status: string; client_name: string | null }

/** Daftar ringkas untuk pemilih proyek di sidebar (dimuat saat pemilih dibuka). */
export async function daftarProyekNav(): Promise<ProyekNav[]> {
  const supabase = await createClient()
  const { data } = await supabase.from('projects').select('id, name, status, client_name, updated_at').order('updated_at', { ascending: false }).limit(200)
  return (data ?? []).map((p) => ({ id: p.id, name: p.name, status: p.status, client_name: p.client_name }))
}
