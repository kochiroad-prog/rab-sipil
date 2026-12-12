import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { muatKontrak, profilPerusahaan } from '@/lib/kontrak-data'
import { kopDari } from '@/lib/kop'
import BastClient from '@/components/kontrak/BastClient'

export const metadata = { title: 'BAST — Serah Terima' }

/** Progres opname = volume lolos QC di laporan harian ÷ volume SPK tukang, dibobot nilai upah. */
async function progresOpname(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string) {
  const { data: spk } = await supabase.from('manpower_spk').select('id').eq('project_id', projectId).neq('status', 'cancelled')
  const ids = (spk ?? []).map((s) => s.id)
  if (!ids.length) return null
  const { data: items } = await supabase.from('manpower_spk_items').select('id, qty, price').in('spk_id', ids)
  const { data: laporan } = await supabase.from('daily_reports').select('id').eq('project_id', projectId)
  const rid = (laporan ?? []).map((r) => r.id)
  const { data: vol } = rid.length ? await supabase.from('daily_report_volumes').select('spk_item_id, volume, lolos_qc').in('report_id', rid) : { data: [] }
  const per = new Map<string, number>()
  for (const v of vol ?? []) if (v.lolos_qc !== false) per.set(v.spk_item_id, (per.get(v.spk_item_id) ?? 0) + Number(v.volume))
  let total = 0
  let capai = 0
  for (const i of items ?? []) {
    const nilai = Number(i.qty) * Number(i.price)
    total += nilai
    capai += Math.min(Number(i.qty), per.get(i.id) ?? 0) * Number(i.price)
  }
  return total > 0 ? Math.round((capai / total) * 1000) / 10 : null
}

export default async function BastPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const k = await muatKontrak(supabase, id)
  if (!k.project) notFound()
  const { profil } = await profilPerusahaan(supabase)
  const { data: bast } = await supabase.from('project_bast').select('*').eq('project_id', id).order('created_at', { ascending: true })
  const opname = await progresOpname(supabase, id)

  return (
    <div className="space-y-5">
      <Link href={`/projects/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} /> {k.project.name}
      </Link>
      <div>
        <h1 className="font-display text-3xl font-semibold text-slate-900">BAST — Berita Acara Serah Terima</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Serah terima pekerjaan ke pemilik: bertahap sesuai opname (dasar tagihan termin), PHO saat selesai 100% (mulai masa
          pemeliharaan), dan FHO setelah masa pemeliharaan (retensi dicairkan). Nilai mengikuti kontrak akhir termasuk tambah kurang yang disetujui.
        </p>
      </div>
      <BastClient
        projectId={id}
        proyek={{ nama: k.project.name, klien: k.project.client_name ?? '', lokasi: k.project.location ?? '' }}
        rekap={k.rekap}
        spk={k.spk ? { nomor: k.spk.nomor, tanggal: k.spk.tanggal, retensi_pct: Number(k.spk.retensi_pct), termin: k.spk.termin ?? [] } : null}
        bast={(bast ?? []).map((b) => ({ ...b, progres_pct: Number(b.progres_pct), nilai_kontrak: Number(b.nilai_kontrak), nilai_diserahkan: Number(b.nilai_diserahkan), nilai_tagihan: Number(b.nilai_tagihan), retensi_pct: Number(b.retensi_pct), retensi_nominal: Number(b.retensi_nominal) })) as never}
        opname={opname}
        kop={kopDari(profil)}
      />
    </div>
  )
}
