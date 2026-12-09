'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

/** Alamat situs untuk tautan di email — dari env, atau dari host permintaan. */
async function asal() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

const ke = (path: string, q: Record<string, string>) => `${path}?${new URLSearchParams(q).toString()}`

function pesanGalat(m: string) {
  const s = m.toLowerCase()
  if (s.includes('invalid login credentials')) return 'Email atau password salah.'
  if (s.includes('email not confirmed')) return 'Email belum diverifikasi. Buka tautan verifikasi di inbox Anda.'
  if (s.includes('already registered') || s.includes('already been registered')) return 'Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa password.'
  if (s.includes('rate limit')) return 'Terlalu banyak permintaan email. Coba lagi beberapa menit lagi.'
  if (s.includes('password should be')) return 'Password minimal 8 karakter.'
  return m
}

export async function login(formData: FormData) {
  const supabase = await createClient()
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    const belum = error.message.toLowerCase().includes('email not confirmed')
    redirect(ke('/login', { error: pesanGalat(error.message), ...(belum ? { email, belum: '1' } : {}) }))
  }
  redirect('/dashboard')
}

export async function register(formData: FormData) {
  const supabase = await createClient()
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const ulang = String(formData.get('password_ulang') ?? '')
  const fullName = String(formData.get('full_name') ?? '').trim()
  if (password.length < 8) redirect(ke('/register', { error: 'Password minimal 8 karakter.' }))
  if (password !== ulang) redirect(ke('/register', { error: 'Ulangi password tidak sama.' }))

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: `${await asal()}/auth/callback?next=/dashboard` },
  })
  if (error) redirect(ke('/register', { error: pesanGalat(error.message) }))
  // Supabase mengembalikan user tanpa identitas bila email sudah terdaftar (tanpa membocorkan galat).
  if (data.user && (data.user.identities ?? []).length === 0) {
    redirect(ke('/register', { error: 'Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa password.' }))
  }
  // Konfirmasi email dimatikan di Supabase → langsung masuk.
  if (data.session) redirect('/dashboard')
  redirect(ke('/cek-email', { email, jenis: 'daftar' }))
}

export async function kirimUlangVerifikasi(formData: FormData) {
  const supabase = await createClient()
  const email = String(formData.get('email') ?? '').trim()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${await asal()}/auth/callback?next=/dashboard` },
  })
  if (error) redirect(ke('/cek-email', { email, jenis: 'daftar', error: pesanGalat(error.message) }))
  redirect(ke('/cek-email', { email, jenis: 'daftar', terkirim: '1' }))
}

export async function lupaPassword(formData: FormData) {
  const supabase = await createClient()
  const email = String(formData.get('email') ?? '').trim()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await asal()}/auth/callback?next=/reset-password`,
  })
  if (error) redirect(ke('/lupa-password', { error: pesanGalat(error.message) }))
  // Jawaban sama untuk email terdaftar maupun tidak — tidak membocorkan siapa yang punya akun.
  redirect(ke('/cek-email', { email, jenis: 'reset' }))
}

export async function gantiPassword(formData: FormData) {
  const supabase = await createClient()
  const password = String(formData.get('password') ?? '')
  const ulang = String(formData.get('password_ulang') ?? '')
  if (password.length < 8) redirect(ke('/reset-password', { error: 'Password minimal 8 karakter.' }))
  if (password !== ulang) redirect(ke('/reset-password', { error: 'Ulangi password tidak sama.' }))
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(ke('/lupa-password', { error: 'Sesi reset sudah habis. Minta tautan baru.' }))
  const { error } = await supabase.auth.updateUser({ password })
  if (error) redirect(ke('/reset-password', { error: pesanGalat(error.message) }))
  redirect(ke('/dashboard', { pesan: 'Password berhasil diganti.' }))
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
