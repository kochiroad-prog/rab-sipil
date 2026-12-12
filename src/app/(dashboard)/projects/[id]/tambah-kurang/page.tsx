import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { muatKontrak, profilPerusahaan } from '@/lib/kontrak-data'
import { kopDari } from '@/lib/kop'
import TambahKurangClient from '@/components/kontrak/TambahKurangClient'

export const metadata = { title: 'Pekerjaan Tambah Kurang' }

export default async function TambahKurangPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const k = await muatKontrak(supabase, id)
  if (!k.project) notFound()
  const { profil, namaUser } = await profilPerusahaan(supabase)

  return (
    <div className="space-y-5">
      <Link href={`/projects/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} /> {k.project.name}
      </Link>
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900">Pekerjaan Tambah Kurang</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Perubahan pekerjaan di lapangan (Contract Change Order). Item yang sudah ada di kontrak memakai harga satuan kontrak;
          pekerjaan baru memakai harga satuan baru yang disepakati. Setelah disetujui pemilik, nilai kontrak akhir otomatis
          dipakai di BAST dan penagihan.
        </p>
      </div>
      <TambahKurangClient
        projectId={id}
        proyek={{ nama: k.project.name, klien: k.project.client_name ?? '', lokasi: k.project.location ?? '' }}
        rekap={k.rekap}
        sumber={k.sumber}
        spkNomor={k.spk?.nomor ?? null}
        baris={k.baris}
        cco={k.cco as never}
        kop={kopDari(profil)}
        namaUser={namaUser}
        penandatangan={{ nama: profil?.penandatangan || profil?.company_name || '', jabatan: profil?.jabatan_penandatangan || '' }}
        pemberi={{ nama: k.spk?.pemberi_nama || k.project.client_name || '', jabatan: k.spk?.pemberi_jabatan || 'Pemilik Pekerjaan' }}
      />
    </div>
  )
}
