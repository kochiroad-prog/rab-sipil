'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

const KOLOM = [
  'company_name',
  'address',
  'phone',
  'email',
  'logo_url',
  'website',
  'npwp',
  'kota',
  'penandatangan',
  'jabatan_penandatangan',
  'bank_nama',
  'bank_rekening',
  'bank_atas_nama',
  'catatan_kaki',
] as const

export async function updateCompanyProfile(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Belum masuk' }

  const isi: Record<string, string | null> = {}
  for (const k of KOLOM) isi[k] = String(formData.get(k) ?? '').trim() || null
  const { error } = await supabase.from('company_profile').upsert({ owner_id: user.id, ...isi, updated_at: new Date().toISOString() })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/settings/company')
  revalidatePath('/projects', 'layout')
  return { ok: true }
}
