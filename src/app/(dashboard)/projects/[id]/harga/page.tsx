import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { muatDataHarga } from '@/lib/mesin-harga-data'
import type { NegotiationNote } from '@/types/database'
import MesinHargaClient from '@/components/harga/MesinHargaClient'
import RincianMaterialPanel from '@/components/harga/RincianMaterialPanel'
import PanelRks, { type LogHarga } from '@/components/harga/PanelRks'
import { hitungHarga } from '@/lib/mesin-harga'
import { kopDari } from '@/lib/kop'
import { potretRks, statusRks } from '@/lib/rks'

export const metadata = { title: 'Harga & Margin' }

export default async function HargaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const data = await muatDataHarga(supabase, id)
  if (!data) notFound()

  const { data: peralatan } = await supabase.from('equipment').select('id, name, tarif_sewa_harian, condition').order('name')

  const { data: suppliers } = await supabase.from('suppliers').select('id, name').order('name')

  const hpp = hitungHarga(data.baris, data.extras, data.set).hpp_langsung
  const rks = statusRks(data.project, potretRks(hpp, data.baris.length, data.rincianMaterial))
  const { data: log } = await supabase
    .from('project_harga_log')
    .select('id, dibuat_at, oleh, jenis, uraian, alasan')
    .eq('project_id', id)
    .order('dibuat_at', { ascending: false })
    .limit(60)
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data: profil } = await supabase.from('company_profile').select('*').eq('owner_id', user?.id ?? '').maybeSingle()
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>
  const namaAwal = String(profil?.penandatangan || meta.full_name || meta.name || '')

  const { data: notes } = await supabase
    .from('negotiation_notes')
    .select('*')
    .eq('project_id', id)
    .order('created_at', { ascending: false })
    .returns<NegotiationNote[]>()

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/projects/${id}`}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft size={15} /> {data.project.name}
        </Link>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-slate-900">Harga &amp; Margin</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          HPP disusun dari material, upah, sewa alat, manajerial, dan perijinan — masing-masing dengan markup
          sendiri. Angka di sini sama persis dengan yang tercetak di surat penawaran.
        </p>
      </div>

      <PanelRks projectId={id} rks={rks} log={(log ?? []) as LogHarga[]} namaAwal={namaAwal} />

      <MesinHargaClient
        projectId={id}
        baris={data.baris}
        extras={data.extras}
        extrasRaw={data.extrasRaw}
        pengaturan={data.set}
        risiko={data.project.risiko ?? {}}
        notes={notes ?? []}
        rincianMaterial={<RincianMaterialPanel projectId={id} rincian={data.rincianMaterial} suppliers={suppliers ?? []} kop={kopDari(profil)} proyek={{ nama: data.project.name, lokasi: data.project.location }} pemohon={{ nama: namaAwal, kontak: profil?.phone ?? null }} />}
        peralatan={(peralatan ?? []).map((e) => ({ id: e.id, name: e.name, tarif: Number(e.tarif_sewa_harian ?? 0), kondisi: e.condition }))}
      />
    </div>
  )
}
