'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

type Hasil = { ok: true; id?: string } | { ok: false; error: string }

const t = (f: FormData, k: string, max = 500) => {
  const v = String(f.get(k) ?? '').trim()
  return v ? v.slice(0, max) : null
}

function isiDariForm(f: FormData) {
  const category = t(f, 'category') === 'operasional' ? 'operasional' : 'material'
  const ch = t(f, 'channel')
  const channel = ch === 'online' || ch === 'offline' ? ch : null
  const nomor = t(f, 'account_number', 40)
  const bank = t(f, 'bank_name', 80)
  const pemilik = t(f, 'account_name', 120)
  return {
    data: {
      name: t(f, 'name', 160) ?? '',
      category,
      channel,
      supplier_type: t(f, 'supplier_type', 80),
      city: t(f, 'city', 80),
      phone: t(f, 'phone', 40),
      email: t(f, 'email', 120),
      address: t(f, 'address'),
      maps_link: t(f, 'maps_link'),
      store_link: t(f, 'store_link'),
      bank_name: bank,
      account_name: pemilik,
      account_number: nomor ? nomor.replace(/[^\d-]/g, '') : null,
      notes: t(f, 'notes', 1000),
    },
    // Rekening setengah terisi lebih berbahaya daripada kosong: transfer ke nomor tanpa nama pemilik tidak bisa dicek.
    error: nomor && (!bank || !pemilik) ? 'Nomor rekening diisi — bank dan nama pemilik rekening wajib ikut diisi.' : null,
  }
}

function segarkan() {
  revalidatePath('/suppliers')
  revalidatePath('/materials')
}

export async function simpanSupplier(formData: FormData): Promise<Hasil> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesi berakhir, silakan login ulang' }
  const { data, error } = isiDariForm(formData)
  if (!data.name) return { ok: false, error: 'Nama supplier wajib diisi' }
  if (error) return { ok: false, error }
  const id = String(formData.get('id') ?? '')
  if (id) {
    const { error: e } = await supabase.from('suppliers').update({ ...data, updated_at: new Date().toISOString() }).eq('id', id)
    if (e) return { ok: false, error: e.message }
    segarkan()
    return { ok: true, id }
  }
  const { data: baru, error: e } = await supabase.from('suppliers').insert({ ...data, owner_id: user.id }).select('id').single()
  if (e) return { ok: false, error: e.message }
  segarkan()
  return { ok: true, id: baru.id }
}

export async function hapusSupplier(id: string): Promise<Hasil> {
  const supabase = await createClient()
  const { error } = await supabase.from('suppliers').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  segarkan()
  return { ok: true }
}

