import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ambilJson, tanyaClaude, type PesanAi } from '@/lib/ai-claude'
import { normalisasiSurvei, type HasilSurvei } from '@/lib/survei-toko'

export const maxDuration = 300

const PROMPT = `Anda membaca FOTO formulir "Permohonan Penawaran Harga Material" yang sudah diisi tangan oleh toko bangunan di Indonesia.
Formulir punya 3 bagian: A. Data toko, B. Daftar harga material (tabel), C. Ketentuan harga. Bisa juga berupa nota/daftar harga toko biasa.

Aturan:
- Salin persis yang tertulis. Jangan mengarang. Isian kosong/tidak terbaca = null.
- Pilihan yang dilingkari/dicentang (mis. jenis toko, Offline/Online, Ya/Tidak) → ambil yang dipilih saja.
- Angka harga Indonesia: titik = ribuan. "85rb" = 85000. Kembalikan number tanpa titik.
- Nama material di kolom "Material" adalah tulisan cetak — salin apa adanya (dipakai untuk mencocokkan ke database).
- "Merk tersedia" = tulisan tangan toko; "merk_diminta" = teks cetak kolom "Merk / spesifikasi diminta".
- "Satuan jual / ket." → satuan_jual (mis. "zak", "per dus isi 6") dan keterangan.
- Tanggal → format YYYY-MM-DD (tahun 2 digit = 20xx). PPN Ya → true, Tidak → false.
- No. WhatsApp tulis angka saja seperti tertulis. Link Google Maps salin persis.
- Baris material yang tidak diberi harga tetap disalin dengan harga null.

Balas HANYA JSON:
{"toko":{"name":string,"supplier_type":string|null,"channel":"offline"|"online"|null,"category":"material"|"operasional","kontak_nama":string|null,"phone":string|null,"email":string|null,"address":string|null,"city":string|null,"maps_link":string|null,"store_link":string|null,"bank_name":string|null,"account_name":string|null,"account_number":string|null},
 "ketentuan":{"berlaku_sampai":string|null,"termasuk_ppn":boolean|null,"ongkir":string|null,"minimal_order":string|null,"cara_bayar":string|null,"tanggal_survei":string|null},
 "items":[{"material":string,"merk_diminta":string|null,"merk_tersedia":string|null,"harga":number|null,"satuan_jual":string|null,"keterangan":string|null}],
 "catatan":string}`

async function keDataUrl(url: string) {
  if (url.startsWith('data:')) return url
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Foto tidak bisa dibuka (${r.status})`)
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.byteLength > 4.5 * 1024 * 1024) throw new Error('Foto terlalu besar (>4,5 MB).')
  return `data:${r.headers.get('content-type') || 'image/jpeg'};base64,${buf.toString('base64')}`
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sesi habis' }, { status: 401 })
  const b = (await req.json().catch(() => ({}))) as { urls?: string[] }
  const urls = (b.urls ?? []).filter(Boolean).slice(0, 8)
  if (!urls.length) return NextResponse.json({ error: 'Unggah minimal satu foto.' }, { status: 400 })
  try {
    const gambar = await Promise.all(urls.map(keDataUrl))
    const messages: PesanAi[] = [
      { role: 'system', content: PROMPT },
      { role: 'user', content: [{ type: 'text', text: `Ini ${gambar.length} foto halaman formulir (urut). Salin ke JSON.` }, ...gambar.map((url) => ({ type: 'image_url' as const, image_url: { url } }))] },
    ]
    const { teks, model } = await tanyaClaude(messages, { maxTokens: 10000 })
    const hasil = normalisasiSurvei(ambilJson<HasilSurvei>(teks))
    if (!hasil.toko.name && !hasil.items.length) return NextResponse.json({ error: 'Formulir tidak terbaca. Pastikan foto tegak, terang, dan seluruh halaman terlihat.' }, { status: 422 })
    return NextResponse.json({ hasil, model })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Gagal membaca foto' }, { status: 500 })
  }
}
