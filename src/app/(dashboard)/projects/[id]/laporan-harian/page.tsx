import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import LaporanHarianClient, { type SpkLaporan, type LaporanLama } from '@/components/lapangan/LaporanHarianClient'

export const metadata = { title: 'Laporan Harian' }

/** Tanggal hari ini di WIB (server Vercel berjalan di UTC). */
function hariIniWib() {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
}

export default async function LaporanHarianPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tanggal?: string }>
}) {
  const { id } = await params
  const { tanggal: tq } = await searchParams
  const supabase = await createClient()
  const { data: project } = await supabase.from('projects').select('id, name, status').eq('id', id).maybeSingle()
  if (!project) notFound()

  const hariIni = hariIniWib()
  const tanggal = tq && /^\d{4}-\d{2}-\d{2}$/.test(tq) ? tq : hariIni

  const { data: spks } = await supabase
    .from('manpower_spk')
    .select('id, spk_number, worker_name, peran, status')
    .eq('project_id', id)
    .in('status', ['agreed', 'in_progress', 'done'])
    .order('created_at', { ascending: true })
  const spkIds = (spks ?? []).map((s) => s.id)
  const { data: items } = spkIds.length
    ? await supabase.from('manpower_spk_items').select('id, spk_id, description, qty, unit').in('spk_id', spkIds).order('sort')
    : { data: [] as { id: string; spk_id: string; description: string | null; qty: number; unit: string | null }[] }

  const { data: reports } = await supabase
    .from('daily_reports')
    .select('id, tanggal, cuaca, catatan, kendala, foto_urls')
    .eq('project_id', id)
    .order('tanggal', { ascending: false })
  const reportIds = (reports ?? []).map((r) => r.id)
  const [{ data: vols }, { data: hadir }] = reportIds.length
    ? await Promise.all([
        supabase.from('daily_report_volumes').select('report_id, spk_item_id, volume, lolos_qc, catatan').in('report_id', reportIds),
        supabase.from('daily_report_hadir').select('report_id, spk_id, hadir').in('report_id', reportIds),
      ])
    : [{ data: [] }, { data: [] }]

  const volList = (vols ?? []) as { report_id: string; spk_item_id: string; volume: number; lolos_qc: boolean; catatan: string | null }[]
  const hadirList = (hadir ?? []) as { report_id: string; spk_id: string; hadir: boolean }[]

  const spkData: SpkLaporan[] = (spks ?? []).map((s) => ({
    id: s.id,
    nomor: s.spk_number ?? '',
    nama: s.worker_name ?? '-',
    peran: s.peran,
    items: (items ?? [])
      .filter((i) => i.spk_id === s.id)
      .map((i) => {
        const v = volList.filter((x) => x.spk_item_id === i.id)
        return {
          id: i.id,
          nama: i.description ?? '-',
          target: Number(i.qty),
          satuan: i.unit ?? '',
          terpasang: v.reduce((a, x) => a + Number(x.volume), 0),
          lolos: v.filter((x) => x.lolos_qc).reduce((a, x) => a + Number(x.volume), 0),
        }
      }),
    hariHadir: hadirList.filter((h) => h.spk_id === s.id && h.hadir).length,
    hariTercatat: hadirList.filter((h) => h.spk_id === s.id).length,
  }))

  const lama: LaporanLama[] = (reports ?? []).map((r) => ({
    id: r.id,
    tanggal: r.tanggal,
    cuaca: r.cuaca,
    catatan: r.catatan,
    kendala: r.kendala,
    foto_urls: r.foto_urls ?? [],
    hadir: hadirList.filter((h) => h.report_id === r.id).map((h) => ({ spk_id: h.spk_id, hadir: h.hadir })),
    volumes: volList.filter((v) => v.report_id === r.id).map((v) => ({ spk_item_id: v.spk_item_id, volume: Number(v.volume), lolos_qc: v.lolos_qc, catatan: v.catatan ?? '' })),
  }))

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/projects/${id}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft size={15} /> {project.name}
        </Link>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-slate-900">Laporan Harian</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Kehadiran, volume terpasang, dan hasil QC per tukang. Angka di sini menjadi saran nilai bonus di SPK — bonus
          tukang dari volume yang <b>lolos QC</b>, disiplin kenek dari kehadiran.
        </p>
      </div>
      <LaporanHarianClient key={tanggal} projectId={id} tanggal={tanggal} hariIni={hariIni} spks={spkData} laporan={lama} />
    </div>
  )
}
