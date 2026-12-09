import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

/**
 * Tujuan balik dari Supabase Auth: login Google, tautan verifikasi email,
 * dan tautan lupa password (alur PKCE — membawa `code`).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const code = url.searchParams.get('code')
  const next = url.searchParams.get('next') ?? '/dashboard'
  const aman = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'
  const galatDari = url.searchParams.get('error_description')

  if (galatDari) return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(galatDari)}`, url.origin))
  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(aman, url.origin))
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent('Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru.')}`, url.origin))
  }
  return NextResponse.redirect(new URL('/login', url.origin))
}
