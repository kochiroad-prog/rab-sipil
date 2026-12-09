import { Fragment } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { CompanyProfile, Quotation } from '@/types/database'
import { ShieldAlert } from 'lucide-react'
import { muatDataHarga } from '@/lib/mesin-harga-data'
import { hitungHarga, type BarisPenawaran } from '@/lib/mesin-harga'
import PrintButton from '@/components/PrintButton'
import UnduhPdf from '@/components/pdf/UnduhPdf'
import { rupiahPdf, type DokumenPdf, type BarisPdf } from '@/lib/pdf-gostruc'
import QuotationStatusSelect from '@/components/QuotationStatusSelect'

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

function formatTanggalIndo(dateStr: string) {
  const d = new Date(dateStr)
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)
}

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string; quotationId: string }>
}) {
  const { id, quotationId } = await params
  const supabase = await createClient()

  const dataHarga = await muatDataHarga(supabase, id)
  if (!dataHarga) notFound()
  const project = dataHarga.project

  const { data: quotation } = await supabase
    .from('quotations')
    .select('*')
    .eq('id', quotationId)
    .single<Quotation>()
  if (!quotation) notFound()

  // Semua angka penawaran dari mesin harga — sumber yang sama dengan halaman Harga & Margin.
  const harga = hitungHarga(dataHarga.baris, dataHarga.extras, dataHarga.set, {
    diskon_pct: Number(quotation.discount_percent) || 0,
  })
  const items = harga.baris

  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data: companyProfile } = await supabase
    .from('company_profile')
    .select('*')
    .eq('owner_id', user?.id ?? '')
    .maybeSingle<CompanyProfile>()

  const grouped = new Map<string, BarisPenawaran[]>()
  for (const it of items) {
    if (!grouped.has(it.section)) grouped.set(it.section, [])
    grouped.get(it.section)!.push(it)
  }

  const subtotal = harga.harga_jual
  const discount = harga.diskon
  const ppn = harga.ppn
  const total = harga.total_dengan_ppn
  const diBawahBatas = harga.status === 'di_bawah_batas'

  const defaultGreeting = `Dengan hormat,\n\nSehubungan dengan permintaan penawaran untuk pekerjaan "${project.name}", bersama ini kami sampaikan Surat Penawaran Harga sebagai berikut.`
  const defaultClosing = `Demikian penawaran ini kami sampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.`

  const namaPerusahaan = companyProfile?.company_name || 'Nama Perusahaan Anda'
  const barisPdf: BarisPdf[] = []
  for (const [section, secItems] of grouped) {
    barisPdf.push({ grup: section })
    secItems.forEach((it, idx) =>
      barisPdf.push([
        String(idx + 1),
        it.material_klien ? `${it.name} (material disediakan pemilik)` : it.name,
        it.volume.toLocaleString('id-ID'),
        it.unit ?? '',
        rupiahPdf(it.harga_satuan),
        rupiahPdf(it.jumlah),
      ]),
    )
  }
  const dokumen: DokumenPdf = {
    jenis: 'Surat Penawaran Harga',
    nomor: quotation.quote_number,
    tanggal: formatTanggalIndo(quotation.quote_date),
    perusahaan: { nama: namaPerusahaan, alamat: companyProfile?.address, telepon: companyProfile?.phone, email: companyProfile?.email },
    kepada: {
      judul: 'Kepada Yth.',
      baris: [quotation.client_name || '(Nama Klien)', quotation.client_address, quotation.client_contact].filter(Boolean) as string[],
    },
    info: [
      ['Perihal', project.name],
      ...(quotation.valid_until ? ([['Berlaku s/d', formatTanggalIndo(quotation.valid_until)]] as [string, string][]) : []),
      ['Jumlah item', `${items.length} pekerjaan`],
    ],
    paragrafAwal: [quotation.greeting || defaultGreeting],
    tabel: [
      {
        kolom: [
          { judul: 'No', lebar: 9 },
          { judul: 'Uraian Pekerjaan' },
          { judul: 'Volume', kanan: true, lebar: 18 },
          { judul: 'Sat', lebar: 13 },
          { judul: 'Harga Satuan', kanan: true, lebar: 30 },
          { judul: 'Jumlah', kanan: true, lebar: 32 },
        ],
        baris: barisPdf,
        kosong: 'Belum ada item pada proyek ini.',
      },
    ],
    ringkasan: [
      { label: 'Subtotal', nilai: rupiahPdf(subtotal) },
      ...(quotation.discount_percent > 0 ? [{ label: `Diskon (${quotation.discount_percent}%)`, nilai: '-' + rupiahPdf(discount) }] : []),
      { label: `PPN (${project.ppn_percent}%)`, nilai: rupiahPdf(ppn) },
      { label: 'Total Penawaran', nilai: rupiahPdf(total), utama: true },
    ],
    paragrafAkhir: [
      quotation.closing_notes || defaultClosing,
      ...(quotation.valid_until ? [`Penawaran ini berlaku sampai dengan ${formatTanggalIndo(quotation.valid_until)}.`] : []),
    ],
    ttd: [{ judul: 'Hormat kami,', nama: namaPerusahaan }],
    namaFile: `Penawaran ${quotation.quote_number || project.name}.pdf`,
  }

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
        <Link href={`/projects/${id}/quotation`} className="text-sm text-blue-700 hover:underline">
          &larr; Kembali
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <QuotationStatusSelect quotationId={quotation.id} projectId={id} status={quotation.status} />
          {!diBawahBatas && (
            <>
              <PrintButton label="Cetak" />
              <UnduhPdf dokumen={dokumen} />
            </>
          )}
        </div>
      </div>

      {diBawahBatas && (
        <div className="print:hidden mx-auto flex max-w-3xl items-start gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          <ShieldAlert size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Penawaran ini menembus batas bawah margin.</p>
            <p className="mt-0.5">
              Margin {harga.margin_pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% di bawah batas{' '}
              {dataHarga.set.margin_floor_pct}%. Kurangi diskon atau kurangi lingkup di{' '}
              <Link href={`/projects/${id}/harga`} className="font-semibold underline">
                Harga &amp; Margin
              </Link>{' '}
              sebelum dicetak.
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-8 text-sm leading-relaxed text-slate-800 print:border-0 print:p-0 print:shadow-none">
        <div className="flex items-start justify-between border-b border-slate-300 pb-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">{companyProfile?.company_name || 'Nama Perusahaan Anda'}</p>
            {companyProfile?.address && <p className="text-xs text-slate-500">{companyProfile.address}</p>}
            <p className="text-xs text-slate-500">
              {[companyProfile?.phone, companyProfile?.email].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>No: {quotation.quote_number || '-'}</p>
            <p>{formatTanggalIndo(quotation.quote_date)}</p>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-slate-500">Kepada Yth.</p>
          <p className="font-medium text-slate-900">{quotation.client_name || '(Nama Klien)'}</p>
          {quotation.client_address && <p className="text-slate-600">{quotation.client_address}</p>}
          {quotation.client_contact && <p className="text-slate-600">{quotation.client_contact}</p>}
        </div>

        <h2 className="mt-6 text-center font-semibold uppercase tracking-wide text-slate-900">
          Surat Penawaran Harga
        </h2>
        <p className="text-center text-xs text-slate-500">Perihal: {project.name}</p>

        <p className="mt-4 whitespace-pre-line text-slate-700">{quotation.greeting || defaultGreeting}</p>

        <table className="mt-4 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-400 text-left text-slate-600">
              <th className="py-1.5 pr-2">No</th>
              <th className="py-1.5 pr-2">Uraian Pekerjaan</th>
              <th className="py-1.5 pr-2 text-right">Volume</th>
              <th className="py-1.5 pr-2">Satuan</th>
              <th className="py-1.5 pr-2 text-right">Harga Satuan</th>
              <th className="py-1.5 text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(grouped.entries()).map(([section, secItems]) => (
              <Fragment key={section}>
                <tr>
                  <td colSpan={6} className="pt-3 pb-1 font-medium text-slate-800">{section}</td>
                </tr>
                {secItems.map((it, idx) => (
                  <tr key={it.ref} className="border-b border-slate-100">
                    <td className="py-1 pr-2 align-top text-slate-500">{idx + 1}</td>
                    <td className="py-1 pr-2 align-top">
                      {it.name}
                      {it.material_klien && <span className="block text-[10px] italic text-slate-500">material disediakan pemilik</span>}
                    </td>
                    <td className="py-1 pr-2 text-right align-top">{it.volume.toLocaleString('id-ID')}</td>
                    <td className="py-1 pr-2 align-top">{it.unit}</td>
                    <td className="py-1 pr-2 text-right align-top">{formatRupiah(it.harga_satuan)}</td>
                    <td className="py-1 text-right align-top">{formatRupiah(it.jumlah)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 text-center text-slate-400">Belum ada item pada proyek ini.</td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="mt-3 flex justify-end">
          <table className="w-64 text-xs">
            <tbody>
              <tr>
                <td className="py-1 text-slate-500">Subtotal</td>
                <td className="py-1 text-right font-medium text-slate-800">{formatRupiah(subtotal)}</td>
              </tr>
              {quotation.discount_percent > 0 && (
                <tr>
                  <td className="py-1 text-slate-500">Diskon ({quotation.discount_percent}%)</td>
                  <td className="py-1 text-right text-slate-800">-{formatRupiah(discount)}</td>
                </tr>
              )}
              <tr>
                <td className="py-1 text-slate-500">PPN ({project.ppn_percent}%)</td>
                <td className="py-1 text-right text-slate-800">{formatRupiah(ppn)}</td>
              </tr>
              <tr className="border-t border-slate-400">
                <td className="py-1.5 font-semibold text-slate-900">Total Penawaran</td>
                <td className="py-1.5 text-right font-semibold text-slate-900">{formatRupiah(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-6 whitespace-pre-line text-slate-700">{quotation.closing_notes || defaultClosing}</p>
        {quotation.valid_until && (
          <p className="mt-2 text-xs text-slate-500">Penawaran ini berlaku sampai dengan {formatTanggalIndo(quotation.valid_until)}.</p>
        )}

        <div className="mt-12 flex justify-end">
          <div className="text-center text-sm">
            <p>Hormat kami,</p>
            <div className="mt-16 border-t border-slate-400 pt-1">
              ( {companyProfile?.company_name || 'Nama Perusahaan Anda'} )
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
