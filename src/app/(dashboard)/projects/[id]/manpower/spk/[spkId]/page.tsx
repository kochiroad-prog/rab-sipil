import InputAngka from '@/components/InputAngka'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type {
  CompanyProfile,
  LabourTermin,
  ManpowerSpk,
  ManpowerSpkClause,
  ManpowerSpkItem,
  Project,
  SpkApproverRole,
  SpkClauseTemplate,
} from '@/types/database'
import PrintButton from '@/components/PrintButton'
import UnduhPdf from '@/components/pdf/UnduhPdf'
import { rupiahPdf, tanggalPdf, type DokumenPdf } from '@/lib/pdf-gostruc'
import SpkTahapPanel from '@/components/spk/SpkTahapPanel'
import BonusPanel from '@/components/spk/BonusPanel'
import SpkDariRab, { type BarisUpah } from '@/components/spk/SpkDariRab'
import { muatDataHarga } from '@/lib/mesin-harga-data'
import { hitungHarga } from '@/lib/mesin-harga'
import { penahanTermin, saranBonus, spkBolehDibayar, syaratNilaiFinal, SKEMA_PERAN, STATUS_SPK_LABEL, type PeranSpk } from '@/lib/tahap-spk'
import { muatKesiapan, muatKontrolBiaya } from '@/lib/eksekusi-data'
import { statusKontrol } from '@/lib/kesiapan'
import SpkApprovalForm from '@/components/SpkApprovalForm'
import {
  updateSpkHeader,
  addSpkItem,
  deleteSpkItem,
  addClause,
  deleteClause,
  saveClauseAsTemplate,
  addClauseFromTemplate,
  addTermin,
  deleteTermin,
  agreeSpk,
  updateSpkStatus,
} from '../actions'

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

const STATUS_LABEL: Record<string, string> = STATUS_SPK_LABEL

const APPROVER_ROLES: { role: SpkApproverRole; label: string }[] = [
  { role: 'pemborong', label: 'Pemborong' },
  { role: 'project_manager', label: 'Project Manager' },
  { role: 'designer', label: 'Designer' },
  { role: 'pengawas', label: 'Pengawas' },
  { role: 'admin', label: 'Admin' },
  { role: 'finance', label: 'Finance' },
  { role: 'spv_sales', label: 'SPV Sales' },
]

export default async function SpkDetailPage({
  params,
}: {
  params: Promise<{ id: string; spkId: string }>
}) {
  const { id, spkId } = await params
  const supabase = await createClient()

  const { data: project } = await supabase.from('projects').select('*').eq('id', id).single<Project>()
  if (!project) notFound()

  const { data: spk } = await supabase.from('manpower_spk').select('*').eq('id', spkId).single<ManpowerSpk>()
  if (!spk) notFound()

  const { data: itemsRaw } = await supabase
    .from('manpower_spk_items')
    .select('*')
    .eq('spk_id', spkId)
    .order('sort', { ascending: true })
    .returns<ManpowerSpkItem[]>()
  const items = itemsRaw ?? []

  const { data: clausesRaw } = await supabase
    .from('manpower_spk_clauses')
    .select('*')
    .eq('spk_id', spkId)
    .order('sort', { ascending: true })
    .returns<ManpowerSpkClause[]>()
  const clauses = clausesRaw ?? []

  const { data: terminsRaw } = await supabase
    .from('labour_termins')
    .select('*')
    .eq('spk_id', spkId)
    .order('sort', { ascending: true })
    .returns<LabourTermin[]>()
  const termins = terminsRaw ?? []

  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data: companyProfile } = await supabase
    .from('company_profile')
    .select('*')
    .eq('owner_id', user?.id ?? '')
    .maybeSingle<CompanyProfile>()
  const { data: templatesRaw } = await supabase
    .from('spk_clause_templates')
    .select('*')
    .order('created_at', { ascending: false })
    .returns<SpkClauseTemplate[]>()
  const templates = templatesRaw ?? []

  const locked = spk.status !== 'draft'
  const peran = (spk.peran ?? 'tukang') as PeranSpk
  const syaratKurang = syaratNilaiFinal({
    grand_total: Number(spk.grand_total),
    porsi_tetap_pct: Number(spk.porsi_tetap_pct ?? 80),
    worker_name: spk.worker_name,
    worker_phone: spk.worker_phone,
    jumlahItem: items.length,
    termins: termins.map((t) => ({ ...t, amount: Number(t.amount) })),
  })

  // ---- Bahan penilaian bonus dari data lapangan ----
  const { data: penilaianRaw } = await supabase.from('spk_bonus_penilaian').select('kriteria, persen_tercapai, catatan').eq('spk_id', spkId)
  const penilaian = Object.fromEntries((penilaianRaw ?? []).map((r) => [r.kriteria, { persen: Number(r.persen_tercapai), catatan: r.catatan }]))
  const { data: laporan } = await supabase.from('daily_reports').select('id').eq('project_id', id)
  const reportIds = (laporan ?? []).map((r) => r.id)
  let hadirRows: { hadir: boolean }[] = []
  let volRows: { spk_item_id: string; volume: number; lolos_qc: boolean }[] = []
  let adaGagalQc = false
  if (reportIds.length) {
    const [h, v, g] = await Promise.all([
      supabase.from('daily_report_hadir').select('hadir').eq('spk_id', spkId).in('report_id', reportIds),
      items.length
        ? supabase.from('daily_report_volumes').select('spk_item_id, volume, lolos_qc').in('spk_item_id', items.map((i) => i.id))
        : Promise.resolve({ data: [] as { spk_item_id: string; volume: number; lolos_qc: boolean }[] }),
      supabase.from('daily_report_volumes').select('id', { count: 'exact', head: true }).in('report_id', reportIds).eq('lolos_qc', false),
    ])
    hadirRows = h.data ?? []
    volRows = v.data ?? []
    adaGagalQc = (g.count ?? 0) > 0
  }
  const nilaiItem = items.reduce((a, i) => a + Number(i.total), 0)
  const pctVolume =
    nilaiItem > 0
      ? items.reduce((a, i) => {
          const lolos = volRows.filter((r) => r.spk_item_id === i.id && r.lolos_qc).reduce((x, r) => x + Number(r.volume), 0)
          return a + (Number(i.qty) > 0 ? Math.min(1, lolos / Number(i.qty)) : 0) * Number(i.total)
        }, 0) / nilaiItem * 100
      : 0
  let biayaTerkendali: boolean | null = null
  if (peran === 'mandor') {
    const k = await muatKesiapan(supabase, id)
    if (k) {
      const kontrol = await muatKontrolBiaya(supabase, id, k.harga)
      biayaTerkendali = kontrol.baris.every((b) => statusKontrol(b) !== 'lewat')
    }
  }
  const hariIni = new Date().toISOString().slice(0, 10)
  const tepatWaktu = spk.end_date ? (project.status === 'done' ? true : hariIni <= spk.end_date ? null : false) : null
  const saran = saranBonus({
    peran,
    volumeTarget: 100,
    volumeLolos: pctVolume,
    hariLaporan: hadirRows.length,
    hariHadir: hadirRows.filter((r) => r.hadir).length,
    biayaTerkendali,
    tepatWaktu,
    proyekSelesai: project.status === 'done',
    adaGagalQc,
  })
  const bonusLunas = termins.some((t) => t.is_bonus && t.status === 'paid')

  // ---- Integrasi RAB → item SPK (hanya saat draft) ----
  let barisUpah: BarisUpah[] = []
  let anggaranUpah = 0
  if (!locked) {
    const dh = await muatDataHarga(supabase, id)
    if (dh) {
      anggaranUpah = hitungHarga(dh.baris, dh.extras, dh.set).per_kelompok.upah.hpp
      const ada = new Set(items.map((i) => (i.description ?? '').trim().toLowerCase()))
      barisUpah = dh.baris
        .filter((b) => (b.rincian?.upah ?? 0) > 0 && b.volume > 0)
        .map((b) => ({ id: b.id, name: b.name, unit: b.unit, volume: b.volume, upah: b.rincian!.upah, sudah: ada.has(b.name.trim().toLowerCase()) }))
    }
  }

  const skemaPdf = SKEMA_PERAN[peran]
  const tetapPdf = Math.round((Number(spk.grand_total) * Number(spk.porsi_tetap_pct ?? 80)) / 100)
  const dokumenPdf: DokumenPdf = {
    jenis: 'Surat Perintah Kerja',
    nomor: spk.spk_number,
    tanggal: tanggalPdf(spk.spk_date),
    status: STATUS_LABEL[spk.status] ?? spk.status,
    perusahaan: {
      nama: companyProfile?.company_name || 'Nama Perusahaan Anda',
      alamat: companyProfile?.address,
      telepon: companyProfile?.phone,
      email: companyProfile?.email,
    },
    kepada: {
      judul: `Diberikan kepada (${skemaPdf.label})`,
      baris: [spk.worker_name || '-', spk.worker_phone ? `HP ${spk.worker_phone}` : ''].filter(Boolean),
    },
    info: [
      ['Proyek', project.name],
      ['Klien', spk.client_name || '-'],
      ['Durasi', `${tanggalPdf(spk.start_date) || '-'} s/d ${tanggalPdf(spk.end_date) || '-'}`],
    ],
    tabel: [
      {
        judul: 'Item Pekerjaan',
        kolom: [
          { judul: 'No', lebar: 9 },
          { judul: 'Uraian Pekerjaan' },
          { judul: 'Qty', kanan: true, lebar: 16 },
          { judul: 'Sat', lebar: 13 },
          { judul: 'Harga', kanan: true, lebar: 28 },
          { judul: 'Total', kanan: true, lebar: 32 },
        ],
        baris: items.map((it, i) => [String(i + 1), it.description ?? '', String(it.qty), it.unit ?? '', rupiahPdf(Number(it.price)), rupiahPdf(Number(it.total))]),
      },
      ...(termins.length
        ? [
            {
              judul: 'Jadwal Termin',
              kolom: [{ judul: 'Termin' }, { judul: 'Jumlah', kanan: true, lebar: 34 }, { judul: 'Status', lebar: 22 }, { judul: 'Paraf', lebar: 26 }],
              baris: termins.map((t) => [t.description ?? '', rupiahPdf(Number(t.amount)), t.status === 'paid' ? 'Lunas' : 'Belum', '']),
            },
          ]
        : []),
    ],
    ringkasan: [
      { label: `Upah tetap ${spk.porsi_tetap_pct ?? 80}%`, nilai: rupiahPdf(tetapPdf) },
      { label: 'Bonus kinerja maks.', nilai: rupiahPdf(Number(spk.grand_total) - tetapPdf) },
      { label: 'Nilai SPK', nilai: rupiahPdf(Number(spk.grand_total)), utama: true },
    ],
    paragrafAkhir: [
      `Skema upah ${skemaPdf.label} (${skemaPdf.rumus}): upah tetap dibayar sesuai jadwal termin; bonus kinerja dibayar setelah dinilai berdasarkan ${skemaPdf.kriteria
        .map((k) => k.label.toLowerCase())
        .join('; ')}. Bonus yang tidak tercapai tidak dibayarkan.`,
      ...clauses.map((c, i) => `${i + 1}. ${c.title ?? ''} — ${c.body ?? ''}`),
      ...(spk.sanksi_text ? [`Sanksi: ${spk.sanksi_text}`] : []),
    ],
    ttd: APPROVER_ROLES.map(({ role, label }) => ({
      judul: label,
      nama: spk.approvals?.[role]?.name ?? '',
      gambar: spk.approvals?.[role]?.signature_url ?? null,
    })),
    namaFile: `${spk.spk_number || 'SPK'} ${spk.worker_name ?? ''}.pdf`,
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
        <Link href={`/projects/${id}/manpower/spk`} className="text-sm text-blue-700 hover:underline">
          &larr; Kembali ke Daftar SPK
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {['agreed', 'in_progress', 'done'].includes(spk.status) && (
            <form action={updateSpkStatus} className="flex items-center gap-2">
              <input type="hidden" name="id" value={spk.id} />
              <input type="hidden" name="project_id" value={id} />
              <select name="status" defaultValue={spk.status} className="rounded-full border border-slate-300 px-3 py-1.5 text-sm">
                {['agreed', 'in_progress', 'done', 'cancelled'].map((v) => (
                  <option key={v} value={v} disabled={v === 'agreed' && spk.status !== 'agreed'}>
                    {STATUS_LABEL[v]}
                  </option>
                ))}
              </select>
              <button type="submit" className="rounded-full border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-white">
                Update Status
              </button>
            </form>
          )}
          <PrintButton label="Cetak" />
          <UnduhPdf dokumen={dokumenPdf} label="Unduh PDF SPK" />
        </div>
      </div>

      <SpkTahapPanel
        spkId={spk.id}
        status={spk.status}
        peran={peran}
        porsiTetap={Number(spk.porsi_tetap_pct ?? 80)}
        grandTotal={Number(spk.grand_total)}
        syaratKurang={syaratKurang}
        pemborongSudahTtd={!!spk.approvals?.pemborong?.signed_at}
        agreeForm={
          <form action={agreeSpk}>
            <input type="hidden" name="id" value={spk.id} />
            <input type="hidden" name="project_id" value={id} />
            <button className="w-full rounded-full bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
              Sepakati SPK
            </button>
          </form>
        }
      />

      {!locked && <SpkDariRab spkId={spk.id} baris={barisUpah} anggaranUpah={anggaranUpah} />}

      <BonusPanel
        key={`${spk.id}-${(penilaianRaw ?? []).length}`}
        spkId={spk.id}
        peran={peran}
        grandTotal={Number(spk.grand_total)}
        porsiTetap={Number(spk.porsi_tetap_pct ?? 80)}
        penilaian={penilaian}
        saran={saran}
        bonusLunas={bonusLunas}
        aktif={spkBolehDibayar(spk.status)}
      />

      {/* Dokumen SPK (printable) */}
      <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-8 text-sm print:border-0 print:p-0 print:shadow-none">
        <div className="flex items-start justify-between border-b border-slate-300 pb-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">{companyProfile?.company_name || 'Nama Perusahaan Anda'}</p>
            {companyProfile?.address && <p className="text-xs text-slate-500">{companyProfile.address}</p>}
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>No: {spk.spk_number}</p>
            <p>{spk.spk_date}</p>
            <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{STATUS_LABEL[spk.status] ?? spk.status}</span>
          </div>
        </div>

        <h2 className="mt-4 text-center font-semibold uppercase tracking-wide text-slate-900">
          Surat Perintah Kerja
        </h2>
        <p className="mt-1 text-center text-xs text-slate-500">Proyek: {project.name}</p>

        <table className="mt-4 w-full text-xs">
          <tbody>
            <tr><td className="w-40 py-1 text-slate-500">Klien/Proyek</td><td className="py-1">: {spk.client_name ?? '-'}</td></tr>
            <tr><td className="py-1 text-slate-500">Pemborong</td><td className="py-1">: {spk.worker_name ?? '-'} {spk.worker_phone ? `(${spk.worker_phone})` : ''}</td></tr>
            <tr><td className="py-1 text-slate-500">Durasi</td><td className="py-1">: {spk.start_date ?? '-'} s/d {spk.end_date ?? '-'}</td></tr>
          </tbody>
        </table>

        <table className="mt-4 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-400 text-left text-slate-600">
              <th className="py-1.5 pr-2">No</th>
              <th className="py-1.5 pr-2">Uraian Pekerjaan</th>
              <th className="py-1.5 pr-2 text-right">Qty</th>
              <th className="py-1.5 pr-2">Sat</th>
              <th className="py-1.5 pr-2 text-right">Harga</th>
              <th className="py-1.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, idx) => (
              <tr key={it.id} className="border-b border-slate-100">
                <td className="py-1 pr-2">{idx + 1}</td>
                <td className="py-1 pr-2">{it.description}</td>
                <td className="py-1 pr-2 text-right">{it.qty}</td>
                <td className="py-1 pr-2">{it.unit}</td>
                <td className="py-1 pr-2 text-right">{formatRupiah(it.price)}</td>
                <td className="py-1 text-right">{formatRupiah(it.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex justify-end text-sm font-semibold text-slate-900">
          GRAND TOTAL: {formatRupiah(spk.grand_total)}
        </div>
        {(() => {
          const sk = SKEMA_PERAN[peran]
          const tetap = Math.round((Number(spk.grand_total) * Number(spk.porsi_tetap_pct ?? 80)) / 100)
          return (
            <div className="mt-3 rounded-md border border-slate-300 p-3 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">
                Skema upah {sk.label} ({sk.rumus})
              </p>
              <p className="mt-1">
                Upah tetap {spk.porsi_tetap_pct ?? 80}% = <b>{formatRupiah(tetap)}</b>, dibayar sesuai jadwal termin.
                Bonus kinerja maksimal <b>{formatRupiah(Number(spk.grand_total) - tetap)}</b>, dibayar setelah dinilai berdasarkan:{' '}
                {sk.kriteria.map((k) => k.label.toLowerCase()).join('; ')}. Bonus yang tidak tercapai tidak dibayarkan.
              </p>
            </div>
          )
        })()}

        {termins.length > 0 && (
          <>
            <h3 className="mt-6 font-medium text-slate-800">Jadwal Termin</h3>
            <table className="mt-2 w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-400 text-left text-slate-600">
                  <th className="py-1.5 pr-2">Termin</th>
                  <th className="py-1.5 pr-2 text-right">Jumlah</th>
                  <th className="py-1.5 pr-2">Status</th>
                  <th className="py-1.5">Paraf</th>
                </tr>
              </thead>
              <tbody>
                {termins.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100">
                    <td className="py-1 pr-2">{t.description}</td>
                    <td className="py-1 pr-2 text-right">{formatRupiah(t.amount)}</td>
                    <td className="py-1 pr-2">{t.status === 'paid' ? 'Lunas' : 'Pending'}</td>
                    <td className="py-1">&nbsp;</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <h3 className="mt-6 font-medium text-slate-800">Klausul Komitmen</h3>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-xs text-slate-700">
          {clauses.map((c) => (
            <li key={c.id}>
              <span className="font-medium">{c.title}</span> — {c.body}
            </li>
          ))}
        </ol>

        {spk.sanksi_text && (
          <div className="mt-4 text-xs text-slate-700">
            <p className="font-medium text-slate-800">Sanksi</p>
            <p className="whitespace-pre-line">{spk.sanksi_text}</p>
          </div>
        )}

        <div className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-4">
          {APPROVER_ROLES.map(({ role, label }) => {
            const a = spk.approvals?.[role]
            return (
              <div key={role} className="text-center text-xs">
                <p className="text-slate-500">{label}</p>
                {a?.signature_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.signature_url} alt="TTD" className="mx-auto h-12 object-contain" />
                ) : (
                  <div className="h-12" />
                )}
                <div className="border-t border-slate-400 pt-1">({a?.name || '.....................'})</div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Editor (tidak tercetak) */}
      <div className="print:hidden space-y-6">
        {!locked && (
          <form action={updateSpkHeader} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-medium text-slate-900">Edit Data SPK</h3>
            <input type="hidden" name="id" value={spk.id} />
            <input type="hidden" name="project_id" value={id} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input name="client_name" defaultValue={spk.client_name ?? ''} placeholder="Klien/Proyek" className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
              <input name="worker_name" defaultValue={spk.worker_name ?? ''} placeholder="Nama pemborong" className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
              <input name="worker_phone" defaultValue={spk.worker_phone ?? ''} placeholder="No. HP" className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
              <input name="spk_date" type="date" defaultValue={spk.spk_date} className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
              <input name="start_date" type="date" defaultValue={spk.start_date ?? ''} className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
              <input name="end_date" type="date" defaultValue={spk.end_date ?? ''} className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
              <textarea name="sanksi_text" defaultValue={spk.sanksi_text ?? ''} placeholder="Sanksi (opsional)" rows={2} className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-4" />
              <button className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 sm:col-span-1">
                Simpan
              </button>
            </div>
          </form>
        )}

        <div>
          <h3 className="mb-2 font-medium text-slate-900">Item Pekerjaan</h3>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Uraian</th>
                  <th className="px-4 py-2 text-right font-medium">Qty</th>
                  <th className="px-4 py-2 font-medium">Sat</th>
                  <th className="px-4 py-2 text-right font-medium">Harga</th>
                  <th className="px-4 py-2 text-right font-medium">Total</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-4 py-2">{it.description}</td>
                    <td className="px-4 py-2 text-right">{it.qty}</td>
                    <td className="px-4 py-2">{it.unit}</td>
                    <td className="px-4 py-2 text-right">{formatRupiah(it.price)}</td>
                    <td className="px-4 py-2 text-right">{formatRupiah(it.total)}</td>
                    <td className="px-4 py-2 text-right">
                      {!locked && (
                        <form action={deleteSpkItem} className="inline">
                          <input type="hidden" name="id" value={it.id} />
                          <input type="hidden" name="spk_id" value={spk.id} />
                          <input type="hidden" name="project_id" value={id} />
                          <button className="text-xs text-red-600 hover:underline">Hapus</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!locked && (
            <form action={addSpkItem} className="mt-2 grid grid-cols-1 gap-2 rounded-xl border border-dashed border-slate-300 p-3 sm:grid-cols-5">
              <input type="hidden" name="spk_id" value={spk.id} />
              <input type="hidden" name="project_id" value={id} />
              <input name="description" required placeholder="Uraian pekerjaan" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm sm:col-span-2" />
              <input name="qty" type="number" step="0.01" defaultValue={1} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
              <input name="unit" placeholder="Satuan" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
              <div className="flex gap-2">
                <InputAngka name="price" placeholder="Harga" className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
                <button className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">Tambah</button>
              </div>
            </form>
          )}
        </div>

        <div>
          <h3 className="mb-2 font-medium text-slate-900">Klausul Komitmen</h3>
          <div className="space-y-2">
            {clauses.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm">
                <div>
                  <p className="font-medium text-slate-800">{c.title}</p>
                  <p className="text-slate-600">{c.body}</p>
                </div>
                {!locked && (
                  <div className="flex shrink-0 gap-2">
                    <form action={saveClauseAsTemplate}>
                      <input type="hidden" name="title" value={c.title ?? ''} />
                      <input type="hidden" name="body" value={c.body ?? ''} />
                      <input type="hidden" name="project_id" value={id} />
                      <input type="hidden" name="spk_id" value={spk.id} />
                      <button className="text-xs text-blue-700 hover:underline">Simpan sbg Template</button>
                    </form>
                    <form action={deleteClause}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="spk_id" value={spk.id} />
                      <input type="hidden" name="project_id" value={id} />
                      <button className="text-xs text-red-600 hover:underline">Hapus</button>
                    </form>
                  </div>
                )}
              </div>
            ))}
          </div>
          {!locked && (
            <div className="mt-2 space-y-2">
              <form action={addClause} className="grid grid-cols-1 gap-2 rounded-xl border border-dashed border-slate-300 p-3 sm:grid-cols-4">
                <input type="hidden" name="spk_id" value={spk.id} />
                <input type="hidden" name="project_id" value={id} />
                <input name="title" placeholder="Judul klausul" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm sm:col-span-1" />
                <input name="body" placeholder="Isi klausul" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm sm:col-span-2" />
                <button className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">Tambah Klausul</button>
              </form>
              {templates.length > 0 && (
                <form action={addClauseFromTemplate} className="flex items-center gap-2">
                  <input type="hidden" name="spk_id" value={spk.id} />
                  <input type="hidden" name="project_id" value={id} />
                  <select name="template_id" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm">
                    <option value="">-- Pilih dari library klausul --</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                  </select>
                  <button className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100">Tambahkan</button>
                </form>
              )}
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-2 font-medium text-slate-900">Termin Pembayaran</h3>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Deskripsi</th>
                  <th className="px-4 py-2 text-right font-medium">Jumlah</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {termins.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-4 text-center text-slate-500">Belum ada termin.</td>
                  </tr>
                )}
                {termins.map((t) => {
                  const penahan = t.status === 'pending' ? penahanTermin(termins, t.id) : null
                  return (
                  <tr key={t.id}>
                    <td className="px-4 py-2">
                      {t.description}
                      {t.is_bonus && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">bonus</span>}
                      {t.is_retensi && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">retensi</span>}
                      {penahan && <span className="block text-[11px] text-slate-400">menunggu &ldquo;{penahan.description}&rdquo; lunas</span>}
                    </td>
                    <td className="px-4 py-2 text-right">{formatRupiah(t.amount)}</td>
                    <td className="px-4 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs ${t.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {t.status === 'paid' ? 'Lunas' : 'Pending'}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {t.status !== 'paid' && (!locked || t.is_bonus) && (
                        <form action={deleteTermin} className="inline">
                          <input type="hidden" name="id" value={t.id} />
                          <input type="hidden" name="spk_id" value={spk.id} />
                          <input type="hidden" name="project_id" value={id} />
                          <button className="text-xs text-red-600 hover:underline">Hapus</button>
                        </form>
                      )}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {!locked && (
          <form action={addTermin} className="mt-2 grid grid-cols-1 gap-2 rounded-xl border border-dashed border-slate-300 p-3 sm:grid-cols-4">
            <input type="hidden" name="spk_id" value={spk.id} />
            <input type="hidden" name="project_id" value={id} />
            <input type="hidden" name="worker_name" value={spk.worker_name ?? ''} />
            <input name="description" required placeholder="mis. Termin 1 / DP / Retensi" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm sm:col-span-2" />
            <InputAngka name="amount" required placeholder="Jumlah" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
            <button className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">Tambah Termin</button>
            <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-4">
              <input type="checkbox" name="is_retensi" /> Termin retensi (dibayar setelah semua termin biasa)
            </label>
          </form>
          )}
          <p className="mt-1 text-xs text-slate-400">
            Termin biasa menjumlah ke <b>upah tetap</b> ({spk.porsi_tetap_pct ?? 80}% nilai SPK); bonus kinerja dibuat dari panel Bonus.
            Pembayaran berurutan lewat menu{' '}
            <Link href="/upah-kerja" className="underline">Upah Kerja</Link> setelah SPK disepakati dan proyek produksi.
          </p>
        </div>

        <div>
          <h3 className="mb-2 font-medium text-slate-900">Tanda Tangan Penyetuju</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {APPROVER_ROLES.map(({ role, label }) => (
              <SpkApprovalForm
                key={role}
                spkId={spk.id}
                projectId={id}
                role={role}
                label={label}
                existing={spk.approvals?.[role]}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
