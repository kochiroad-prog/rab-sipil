import { redirect } from 'next/navigation'

/** Upah Kerja kini menjadi tab di menu Pembayaran (satu antrean material + upah). */
export default function UpahKerjaPage() {
  redirect('/purchasing/pembayaran?tab=upah')
}
