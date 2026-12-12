import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ambilJson, tanyaClaude, type PesanAi } from '@/lib/ai-claude'
import { normalisasiHasilFoto, type HasilFotoBorongan } from '@/lib/borongan-foto'

export const maxDuration = 300

const PROMPT = `Anda asisten estimator kontraktor di Indonesia. Anda menerima FOTO KERTAS HITUNGAN BORONGAN yang ditulis tangan oleh tukang/mandor.
Tugas: SALIN isi kertas menjadi data terstruktur, setepat mungkin. Jangan mengarang item yang tidak tertulis.

Aturan membaca:
- Kertas biasanya dibagi per ZONA/ruang/lantai (mis. "A. Teras", "Lt 2", "Kamar mandi", "Dapur"). Setiap zona punya daftar pekerjaan.
  Bila tidak ada pembagian zona, pakai satu zona kode "A" nama "Umum".
- Setiap baris pekerjaan: uraian, volume, satuan (m2, m1/m', m3, titik, unit, bh, ls, set, kg), harga upah per satuan, dan jumlah yang ditulis tukang.
  Tulisan "16,17 m2 x 85.000 = 1.374.450" berarti volume 16.17, satuan m2, harga_upah 85000, total_tulisan 1374450.
- Angka Indonesia: titik = ribuan, koma = desimal. Kembalikan angka murni (number), tanpa titik ribuan.
- Bila harga ditulis "rb"/"k" artinya ribu (85rb = 85000). "jt" = juta.
- Baris yang DICORET di kertas: tetap salin dengan "dicoret": true.
- Bila hanya ada borongan (ls) tanpa volume, volume = 1, satuan "ls", harga_upah = jumlahnya.
- Subtotal per zona yang tertulis → "total_tulisan" zona. Total keseluruhan → "total_tulisan" di akar.
- Bagian yang tidak terbaca: isi seadanya dan tulis keterangannya di "catatan" baris (mis. "angka buram, cek kertas").
- Jangan menghitung ulang/membetulkan angka tukang. Salin apa adanya — aplikasi yang memeriksa selisih.

Balas HANYA JSON valid, tanpa penjelasan:
{
 "worker_name": string|null,
 "tanggal": "YYYY-MM-DD"|null,
 "total_tulisan": number|null,
 "catatan": string,
 "zona": [
   {"kode": string, "nama": string|null, "lantai": string|null, "total_tulisan": number|null,
    "items": [{"uraian": string, "volume": number, "satuan": string, "harga_upah": number|null, "total_tulisan": number|null, "dicoret": boolean, "catatan": string|null}]}
 ]
}`

async function keDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return url
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Foto tidak bisa dibuka (${r.status})`)
  const tipe = r.headers.get('content-type') || 'image/jpeg'
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.byteLength > 4.5 * 1024 * 1024) throw new Error('Foto terlalu besar (>4,5 MB). Unggah ulang — foto baru otomatis diperkecil.')
  return `data:${tipe};base64,${buf.toString('base64')}`
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sesi habis, silakan masuk lagi.' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as { urls?: string[]; petunjuk?: string }
  const urls = (body.urls ?? []).filter((u) => typeof u === 'string' && u).slice(0, 8)
  if (!urls.length) return NextResponse.json({ error: 'Pilih minimal satu foto kertas.' }, { status: 400 })

  try {
    const gambar = await Promise.all(urls.map(keDataUrl))
    const messages: PesanAi[] = [
      { role: 'system', content: PROMPT },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text:
              `Ini ${gambar.length} foto kertas borongan (urut halaman). Salin semuanya ke JSON.` +
              (body.petunjuk?.trim() ? `\nPetunjuk dari estimator: ${body.petunjuk.trim()}` : ''),
          },
          ...gambar.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
        ],
      },
    ]
    const { teks, model } = await tanyaClaude(messages, { maxTokens: 12000 })
    const hasil = normalisasiHasilFoto(ambilJson<HasilFotoBorongan>(teks))
    if (!hasil.zona.length) return NextResponse.json({ error: 'AI tidak menemukan baris pekerjaan di foto. Pastikan foto tegak, terang, dan seluruh kertas terlihat.' }, { status: 422 })
    return NextResponse.json({ hasil, model })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Gagal membaca foto' }, { status: 500 })
  }
}
