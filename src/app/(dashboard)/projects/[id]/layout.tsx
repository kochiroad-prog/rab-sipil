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
  const [{ data: project }, takeoff, borongan, rab, rabTertaut, penawaran, spk, po, laporan, rksDok, rksPasal, spkKontrak, cco, bast] = await Promise.all([
    supabase.from('projects').select('id, name, status, rks_disetujui_at').eq('id', id).maybeSingle(),
    hitung('takeoff_marks'),
    hitung('borongan_sheets'),
    hitung('rab_items'),
    supabase.from('rab_items').select('id', { count: 'exact', head: true }).eq('project_id', id).not('ahsp_item_id', 'is', null),
    hitung('quotations'),
    hitung('manpower_spk'),
    hitung('purchase_orders'),
    hitung('daily_reports'),
    supabase.from('project_rks').select('status, versi').eq('project_id', id).maybeSingle(),
    hitung('project_rks_pasal'),
    supabase.from('project_spk_kontrak').select('status, nomor').eq('project_id', id).neq('status', 'batal').order('created_at', { ascending: false }).limit(1),
    supabase.from('project_cco').select('status').eq('project_id', id),
    supabase.from('project_bast').select('jenis, status, progres_pct').eq('project_id', id).neq('status', 'batal'),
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
      ket: !nRab ? 'markup, merk material, cek margin' : project.rks_disetujui_at ? 'HPP dicek PM' : 'koreksi kebutuhan → cek HPP oleh PM',
    },
    {
      kunci: 'rks',
      judul: 'RKS',
      href: `${b}/rks`,
      cocok: ['/rks'],
      status: rksDok.data?.status === 'disetujui' ? 'selesai' : n(rksPasal) ? 'perlu' : nRab ? 'siap' : 'belum',
      ket: rksDok.data?.status === 'disetujui' ? `v${rksDok.data.versi} disetujui` : n(rksPasal) ? `${n(rksPasal)} pasal · belum disetujui` : 'syarat & spesifikasi teknis',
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
      kunci: 'spk-kontrak',
      judul: 'SPK kontrak',
      href: `${b}/spk`,
      cocok: ['/spk'],
      status: spkKontrak.data?.[0] ? (spkKontrak.data[0].status === 'draft' ? 'perlu' : 'selesai') : n(penawaran) ? 'siap' : 'belum',
      ket: spkKontrak.data?.[0] ? `${spkKontrak.data[0].nomor} · ${spkKontrak.data[0].status}` : 'perintah kerja klien · OMNISALES',
    },
    {
      kunci: 'produksi',
      judul: 'Mulai produksi',
      href: `${b}/produksi`,
      cocok: ['/produksi'],
      status: project.status === 'active' || project.status === 'done' ? 'selesai' : n(penawaran) ? 'siap' : 'belum',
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
    {
      kunci: 'cco',
      judul: 'Tambah kurang',
      href: `${b}/tambah-kurang`,
      cocok: ['/tambah-kurang'],
      status: (cco.data ?? []).some((c) => c.status === 'diajukan') ? 'perlu' : (cco.data ?? []).some((c) => c.status === 'disetujui') ? 'selesai' : project.status === 'active' ? 'siap' : 'belum',
      ket: (cco.data ?? []).length ? `${(cco.data ?? []).length} perubahan · ${(cco.data ?? []).filter((c) => c.status === 'diajukan').length} menunggu` : 'perubahan pekerjaan di lapangan',
    },
    {
      kunci: 'bast',
      judul: 'BAST',
      href: `${b}/bast`,
      cocok: ['/bast'],
      status: (bast.data ?? []).some((x) => x.jenis === 'fho' && x.status === 'ditandatangani') ? 'selesai' : (bast.data ?? []).length ? 'perlu' : n(laporan) ? 'siap' : 'belum',
      ket: (bast.data ?? []).length ? `${Math.max(...(bast.data ?? []).map((x) => Number(x.progres_pct)))}% diserahkan` : 'serah terima bertahap / PHO / FHO',
    },
  ]

  return (
    <div className="space-y-5">
      <AlurProyek projectId={id} langkah={langkah} />
      {children}
    </div>
  )
}
