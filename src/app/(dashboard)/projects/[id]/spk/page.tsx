import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { muatKontrak, profilPerusahaan } from '@/lib/kontrak-data'
import { kopDari } from '@/lib/kop'
import { omnisalesSiap } from '@/lib/omnisales'
import SpkKontrakClient from '@/components/kontrak/SpkKontrakClient'

export const metadata = { title: 'SPK Kontrak' }

export default async function SpkKontrakPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const k = await muatKontrak(supabase, id)
  if (!k.project) notFound()
  const { profil } = await profilPerusahaan(supabase)
  const { data: semua } = await supabase.from('project_spk_kontrak').select('*').eq('project_id', id).order('created_at', { ascending: false })

  // BoQ bawaan dari penawaran: satu baris per bagian pekerjaan.
  const perBagian = new Map<string, number>()
  for (const b of k.baris) perBagian.set(b.section, (perBagian.get(b.section) ?? 0) + Math.round(b.volume * b.harga_satuan))
  const boq = [...perBagian.entries()].map(([s, n]) => ({ deskripsi: `Pekerjaan ${s}`, qty: 1, satuan: 'ls', harga_satuan: n, subtotal: n }))

  return (
    <div className="space-y-5">
      <Link href={`/projects/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} /> {k.project.name}
      </Link>
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900">SPK Kontrak</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Surat Perintah Kerja dari pemilik/klien ke GoStruc — dasar nilai kontrak, jadwal, termin pembayaran, retensi, dan masa
          pemeliharaan. Tersambung dengan SPK Gostruc di OMNISALES (ambil dari sana atau kirim ke sana). Berbeda dengan SPK tukang
          (upah) di menu Tenaga Kerja.
        </p>
      </div>
      <SpkKontrakClient
        projectId={id}
        proyek={{ nama: k.project.name, klien: k.project.client_name ?? '', lokasi: k.project.location ?? '' }}
        daftar={(semua ?? []) as never}
        nilaiPenawaran={k.nilaiPenawaran}
        nomorPenawaran={k.penawaran?.quote_number ?? null}
        ppnPct={k.ppnPct}
        boqBawaan={boq}
        omnisalesSiap={omnisalesSiap()}
        kop={kopDari(profil)}
        penerimaBawaan={{ nama: profil?.penandatangan || '', jabatan: profil?.jabatan_penandatangan || 'Direktur' }}
        rekap={k.rekap}
      />
    </div>
  )
}
