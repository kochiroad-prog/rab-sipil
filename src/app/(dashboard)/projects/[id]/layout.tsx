import { createClient } from '@/lib/supabase/server'
import AlurProyek, { type LangkahAlur } from '@/components/proyek/AlurProyek'

/**
 * Semua halaman proyek dibungkus penunjuk alur kerja: dari ukur volume sampai
 * lapangan. Statusnya dibaca dari data, bukan dicentang orang — jadi "berikutnya"
 * selalu menunjuk pekerjaan yang memang belum ada.
 */
export default async function ProyekLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const hitung = (tabel: string) => supabase.from(tabel).select('id', { count: 'exact', head: true }).eq('project_id', id)
  const [{ data: project }, takeoff, borongan, rab, rabTertaut, penawaran, spk, po, laporan] = await Promise.all([
    supabase.from('projects').select('id, name, status, rks_disetujui_at').eq('id', id).maybeSingle(),
    hitung('takeoff_marks'),
    hitung('borongan_sheets'),
    hitung('rab_items'),
    supabase.from('rab_items').select('id', { count: 'exact', head: true }).eq('project_id', id).not('ahsp_item_id', 'is', null),
    hitung('quotations'),
    hitung('manpower_spk'),
    hitung('purchase_orders'),
    hitung('daily_reports'),
  ])
  if (!project) return <>{children}</>

  const n = (r: { count: number | null }) => r.count ?? 0
  const nRab = n(rab)
  const nTertaut = n(rabTertaut)
  const b = `/projects/${id}`
  const langkah: LangkahAlur[] = [
    {
      kunci: 'ukur',
      judul: 'Ukur volume',
      href: `${b}/takeoff`,
      cocok: ['/takeoff', '/borongan', '/volume', '/from-template'],
      status: n(takeoff) || n(borongan) || nRab ? 'selesai' : 'belum',
      ket: n(takeoff) ? `${n(takeoff)} ukuran take-off` : n(borongan) ? 'dari borongan tukang' : 'take-off denah / borongan / template',
    },
    {
      kunci: 'rab',
      judul: 'RAB & AHSP',
      href: b,
      cocok: ['__rab'],
      status: !nRab ? 'belum' : nTertaut / nRab >= 0.9 ? 'selesai' : 'perlu',
      ket: nRab ? `${nRab} pekerjaan · ${nTertaut} tertaut AHSP` : 'kirim dari take-off atau isi manual',
    },
    {
      kunci: 'harga',
      judul: 'Harga & margin',
      href: `${b}/harga`,
      cocok: ['/harga'],
      status: !nRab ? 'belum' : project.rks_disetujui_at ? 'selesai' : 'perlu',
      ket: !nRab ? 'markup, merk material, cek margin' : project.rks_disetujui_at ? 'RKS disetujui PM' : 'koreksi kebutuhan → RKS oleh PM',
    },
    {
      kunci: 'penawaran',
      judul: 'Penawaran',
      href: `${b}/quotation`,
      cocok: ['/quotation'],
      status: n(penawaran) ? 'selesai' : nRab ? 'siap' : 'belum',
      ket: n(penawaran) ? `${n(penawaran)} surat` : 'PDF berkop ke klien',
    },
    {
      kunci: 'produksi',
      judul: 'Mulai produksi',
      href: `${b}/produksi`,
      cocok: ['/produksi'],
      status: project.status === 'active' || project.status === 'completed' ? 'selesai' : n(penawaran) ? 'siap' : 'belum',
      ket: 'pilar siap, DP klien',
    },
    {
      kunci: 'spk',
      judul: 'SPK tukang',
      href: `${b}/manpower/spk`,
      cocok: ['/manpower'],
      status: n(spk) ? 'selesai' : project.status === 'active' ? 'siap' : 'belum',
      ket: n(spk) ? `${n(spk)} SPK` : 'kontrak upah & termin',
    },
    {
      kunci: 'belanja',
      judul: 'Belanja material',
      href: `${b}/purchasing`,
      cocok: ['/purchasing', '/warehouse'],
      status: n(po) ? 'selesai' : nRab ? 'siap' : 'belum',
      ket: n(po) ? `${n(po)} PO` : 'daftar beli → PO',
    },
    {
      kunci: 'lapangan',
      judul: 'Lapangan',
      href: `${b}/laporan-harian`,
      cocok: ['/laporan-harian'],
      status: n(laporan) ? 'selesai' : project.status === 'active' ? 'siap' : 'belum',
      ket: n(laporan) ? `${n(laporan)} laporan harian` : 'laporan harian & progres',
    },
  ]

  return (
    <div className="space-y-5">
      <AlurProyek projectId={id} langkah={langkah} />
      {children}
    </div>
  )
}
