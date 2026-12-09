import { NextResponse, type NextRequest } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

/** Tautan email berformat token_hash (template email Supabase yang disarankan untuk SSR). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const token_hash = url.searchParams.get('token_hash')
  const type = url.searchParams.get('type') as EmailOtpType | null
  const tujuan = type === 'recovery' ? '/reset-password' : (url.searchParams.get('next') ?? '/dashboard')
  if (token_hash && type) {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({ type, token_hash })
    if (!error) {
      const pesan = type === 'signup' || type === 'email' ? '?verifikasi=ok' : ''
      return NextResponse.redirect(new URL(tujuan.startsWith('/') ? tujuan + pesan : '/dashboard', url.origin))
    }
  }
  return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent('Tautan verifikasi tidak valid atau sudah kedaluwarsa.')}`, url.origin))
}
