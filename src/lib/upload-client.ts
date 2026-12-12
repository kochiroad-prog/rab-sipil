'use client'

import { createClient } from '@/lib/supabase/client'

export type UploadBucket =
  | 'project-photos'
  | 'material-images'
  | 'equipment-images'
  | 'labour-photos'
  | 'payment-proofs'
  | 'signatures'
  | 'invoices'

/** Upload 1 file/blob ke Supabase Storage, kembalikan public URL. Dipakai PhotoUploadInput & SignaturePad. */
export async function uploadToBucket(bucket: UploadBucket, file: File | Blob, extHint = 'jpg'): Promise<string> {
  const supabase = createClient()
  const ext = file instanceof File ? file.name.split('.').pop() || extHint : extHint
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { upsert: false, contentType: file.type || undefined })
  if (error) throw new Error(error.message)
  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return data.publicUrl
}

// isImageUrl dipindah ke '@/lib/url-utils' (tanpa 'use client') supaya bisa dipanggil langsung
// dari Server Component (mis. halaman /estimator riwayat) tanpa kena error RSC boundary.

/**
 * Perkecil foto sebelum diunggah (sisi terpanjang ≤ maks px, JPEG). Foto HP 8–12 MB jadi
 * ±0,5–1 MB: unggah cepat di lapangan dan tetap tajam untuk dibaca AI.
 */
export async function kompresGambar(file: File, maks = 2200, kualitas = 0.85): Promise<File | Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  try {
    const bmp = await createImageBitmap(file)
    const skala = Math.min(1, maks / Math.max(bmp.width, bmp.height))
    if (skala === 1 && file.size < 1.5 * 1024 * 1024) return file
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * skala)
    c.height = Math.round(bmp.height * skala)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', kualitas))
    return blob ?? file
  } catch {
    return file
  }
}
