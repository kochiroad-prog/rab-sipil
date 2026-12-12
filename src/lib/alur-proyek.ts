/**
 * Status alur kerja satu proyek — SATU sumber untuk sidebar proyek, bilah fase, dan
 * kartu "Perlu tindakan" di Ringkasan. Status dibaca dari data, bukan dicentang orang.
 * (Server saja: menerima klien Supabase.)
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export type StatusLangkah = 'selesai' | 'perlu' | 'siap' | 'belum'
export type Langkah = { kunci: string; judul: string; href: string; cocok: string[]; status: StatusLangkah; ket: string; ikon: string }
export type Fase = { kunci: string; judul: string; langkah: Langkah[] }
export type AlurProyek = {
  id: string
  nama: string
  klien: string | null
  lokasi: string | null
  statusProyek: string
  fase: Fase[]
}

export async function muatAlurProyek(supabase: SupabaseClient, id: string): Promise<AlurProyek | null> {
  const hitung = (tabel: string) => supabase.from(tabel).select('id', { count: 'exact', head: true }).eq('project_id', id)
  const [{ data: project }, takeoff, borongan, rab, rabTertaut, penawaran, spk, po, laporan, rksDok, rksPasal, spkKontrak, cco, bast] = await Promise.all([
    supabase.from('projects').select('id, name, client_name, location, status, rks_disetujui_at').eq('id', id).maybeSingle(),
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
  if (!project) return null

  const n = (r: { count: number | null }) => r.count ?? 0
  const nRab = n(rab)
  const nTertaut = n(rabTertaut)
  const aktif = project.status === 'active' || project.status === 'done'
  const b = `/projects/${id}`
  const spkK = spkKontrak.data?.[0]
  const ccoL = cco.data ?? []
  const bastL = bast.data ?? []
  const nUkur = n(takeoff) + n(borongan)

  const fase: Fase[] = [
    {
      kunci: 'perencanaan',
      judul: 'Perencanaan',
      langkah: [
        { kunci: 'ukur', judul: 'Ukur volume', ikon: 'ruler', href: `${b}/ukur`, cocok: ['/ukur', '/takeoff', '/borongan', '/volume', '/from-template'], status: nUkur || nRab ? 'selesai' : 'siap', ket: n(takeoff) ? `${n(takeoff)} ukuran take-off` : n(borongan) ? 'dari borongan tukang' : 'take-off, borongan, impor, foto' },
        { kunci: 'rab', judul: 'RAB & AHSP', ikon: 'table', href: `${b}#rab`, cocok: [], status: !nRab ? 'belum' : nTertaut / nRab >= 0.9 ? 'selesai' : 'perlu', ket: nRab ? `${nRab} pekerjaan · ${nTertaut} tertaut AHSP` : 'kirim dari ukur volume' },
        { kunci: 'harga', judul: 'Harga & margin', ikon: 'percent', href: `${b}/harga`, cocok: ['/harga'], status: !nRab ? 'belum' : project.rks_disetujui_at ? 'selesai' : 'perlu', ket: !nRab ? 'markup & merk material' : project.rks_disetujui_at ? 'HPP dicek PM' : 'HPP belum dicek PM' },
        { kunci: 'rks', judul: 'RKS', ikon: 'book', href: `${b}/rks`, cocok: ['/rks'], status: rksDok.data?.status === 'disetujui' ? 'selesai' : n(rksPasal) ? 'perlu' : nRab ? 'siap' : 'belum', ket: rksDok.data?.status === 'disetujui' ? `v${rksDok.data.versi} disetujui` : n(rksPasal) ? `${n(rksPasal)} pasal, belum disetujui` : 'syarat & spesifikasi teknis' },
      ],
    },
    {
      kunci: 'kontrak',
      judul: 'Kontrak',
      langkah: [
        { kunci: 'penawaran', judul: 'Penawaran', ikon: 'mail', href: `${b}/quotation`, cocok: ['/quotation'], status: n(penawaran) ? 'selesai' : nRab ? 'siap' : 'belum', ket: n(penawaran) ? `${n(penawaran)} surat` : 'PDF berkop ke klien' },
        { kunci: 'spk-kontrak', judul: 'SPK kontrak', ikon: 'contract', href: `${b}/spk`, cocok: ['/spk'], status: spkK ? (spkK.status === 'draft' ? 'perlu' : 'selesai') : n(penawaran) ? 'siap' : 'belum', ket: spkK ? `${spkK.nomor} · ${spkK.status}` : 'perintah kerja klien' },
      ],
    },
    {
      kunci: 'pelaksanaan',
      judul: 'Pelaksanaan',
      langkah: [
        { kunci: 'produksi', judul: 'Produksi & kontrol', ikon: 'play', href: `${b}/produksi`, cocok: ['/produksi'], status: aktif ? 'selesai' : n(penawaran) ? 'siap' : 'belum', ket: aktif ? 'sedang berjalan' : 'pilar siap, DP klien' },
        { kunci: 'spk-tukang', judul: 'SPK tukang', ikon: 'helmet', href: `${b}/manpower/spk`, cocok: ['/manpower'], status: n(spk) ? 'selesai' : aktif ? 'siap' : 'belum', ket: n(spk) ? `${n(spk)} SPK` : 'upah & termin tukang' },
        { kunci: 'belanja', judul: 'Belanja & gudang', ikon: 'cart', href: `${b}/purchasing`, cocok: ['/purchasing', '/warehouse'], status: n(po) ? 'selesai' : nRab && aktif ? 'siap' : 'belum', ket: n(po) ? `${n(po)} PO` : 'daftar beli → PO' },
        { kunci: 'lapangan', judul: 'Laporan harian', ikon: 'notebook', href: `${b}/laporan-harian`, cocok: ['/laporan-harian'], status: n(laporan) ? 'selesai' : aktif ? 'siap' : 'belum', ket: n(laporan) ? `${n(laporan)} laporan` : 'progres & opname' },
        { kunci: 'cco', judul: 'Tambah kurang', ikon: 'diff', href: `${b}/tambah-kurang`, cocok: ['/tambah-kurang'], status: ccoL.some((c) => c.status === 'diajukan') ? 'perlu' : ccoL.some((c) => c.status === 'disetujui') ? 'selesai' : 'belum', ket: ccoL.length ? `${ccoL.length} perubahan · ${ccoL.filter((c) => c.status === 'diajukan').length} menunggu` : 'bila ada perubahan' },
      ],
    },
    {
      kunci: 'serah-terima',
      judul: 'Serah terima',
      langkah: [
        { kunci: 'bast', judul: 'BAST', ikon: 'award', href: `${b}/bast`, cocok: ['/bast'], status: bastL.some((x) => x.jenis === 'fho' && x.status === 'ditandatangani') ? 'selesai' : bastL.length ? 'perlu' : n(laporan) ? 'siap' : 'belum', ket: bastL.length ? `${Math.max(...bastL.map((x) => Number(x.progres_pct)))}% diserahkan` : 'tahap · PHO · FHO' },
      ],
    },
  ]
  return { id, nama: project.name, klien: project.client_name, lokasi: project.location, statusProyek: project.status, fase }
}

/** Langkah opsional tidak dihitung "belum selesai" (tambah kurang memang bisa tidak ada). */
const OPSIONAL = new Set(['cco'])

export function ringkasFase(f: Fase) {
  const wajib = f.langkah.filter((l) => !OPSIONAL.has(l.kunci))
  return { selesai: wajib.filter((l) => l.status === 'selesai').length, total: wajib.length, perlu: f.langkah.some((l) => l.status === 'perlu') }
}

export function langkahBerikutnya(a: AlurProyek): Langkah | null {
  const semua = a.fase.flatMap((f) => f.langkah)
  return semua.find((l) => l.status === 'perlu') ?? semua.find((l) => l.status === 'siap' && !OPSIONAL.has(l.kunci)) ?? null
}

export const LABEL_STATUS_PROYEK: Record<string, { t: string; c: string }> = {
  draft: { t: 'Estimasi', c: 'bg-brand-50 text-brand-700' },
  active: { t: 'Produksi', c: 'bg-emerald-50 text-emerald-700' },
  done: { t: 'Selesai', c: 'bg-slate-900 text-white' },
  archived: { t: 'Diarsipkan', c: 'bg-slate-100 text-slate-500' },
}
