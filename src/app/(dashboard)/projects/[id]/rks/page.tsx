import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { profilPerusahaan } from '@/lib/kontrak-data'
import { kopDari } from '@/lib/kop'
import RksClient from '@/components/kontrak/RksClient'

export const metadata = { title: 'RKS — Rencana Kerja & Syarat' }

export default async function RksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: project } = await supabase.from('projects').select('id, name, client_name, location').eq('id', id).maybeSingle()
  if (!project) notFound()
  const [{ data: rks }, { data: pasal }, { data: log }, { profil, namaUser }] = await Promise.all([
    supabase.from('project_rks').select('*').eq('project_id', id).maybeSingle(),
    supabase.from('project_rks_pasal').select('*').eq('project_id', id).order('urut'),
    supabase.from('project_rks_log').select('*').eq('project_id', id).order('created_at', { ascending: false }).limit(200),
    profilPerusahaan(supabase),
  ])

  return (
    <div className="space-y-5">
      <Link href={`/projects/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} /> {project.name}
      </Link>
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900">RKS — Rencana Kerja &amp; Syarat-syarat</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Dokumen aturan main pelaksanaan: ketentuan umum, syarat administrasi, spesifikasi teknis tiap pekerjaan, dan standar mutu bahan.
          Menjadi pegangan bersama gambar kerja (DED) supaya hasil sesuai standar — bukan sekadar hitungan rupiah. Setiap perubahan tercatat,
          dan perubahan setelah disetujui membuka versi baru yang perlu disetujui ulang.
        </p>
      </div>
      <RksClient
        projectId={id}
        proyek={{ nama: project.name, klien: project.client_name ?? '', lokasi: project.location ?? '' }}
        rks={rks ?? null}
        pasal={(pasal ?? []) as never}
        log={(log ?? []) as never}
        kop={kopDari(profil)}
        namaUser={namaUser}
      />
    </div>
  )
}
