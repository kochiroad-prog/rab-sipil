import { Fragment } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { CompanyProfile, Quotation } from '@/types/database'
import { ShieldAlert } from 'lucide-react'
import { muatDataHarga } from '@/lib/mesin-harga-data'
import { hitungHarga, KELOMPOK_LABEL, type BarisPenawaran, type KelompokRingkas } from '@/lib/mesin-harga'
import { kopDari, ttdDari } from '@/lib/kop'
import KopSurat from '@/components/KopSurat'
import { potretRks, statusRks } from '@/lib/rks'
import { merkPerBarisRab } from '@/lib/rincian-material'
import { Lock } from 'lucide-react'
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
  // Merk material yang ditetapkan di Harga & Margin ikut tampil di surat, agar klien tahu spesifikasinya.
  const merkBaris = merkPerBarisRab(dataHarga.rincianMaterial)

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
  const rks = statusRks(project, potretRks(harga.hpp_langsung, dataHarga.baris.length, dataHarga.rincianMaterial))
  const rksBelum = rks.status !== 'disetujui'
  const dikunci = diBawahBatas || rksBelum

  const defaultGreeting = `Dengan hormat,\n\nSehubungan dengan permintaan penawaran untuk pekerjaan "${project.name}", bersama ini kami sampaikan Surat Penawaran Harga sebagai berikut.`
  const defaultClosing = `Demikian penawaran ini kami sampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.`

  const kop = kopDari(companyProfile)
  const ttd = ttdDari(companyProfile)
  const tanggalSurat = `${companyProfile?.kota ? `${companyProfile.kota}, ` : ''}${formatTanggalIndo(quotation.quote_date)}`
  const termasuk = [
    harga.per_kelompok.material.hpp > 0 && 'material',
    harga.per_kelompok.upah.hpp > 0 && 'upah tenaga kerja',
    'peralatan kerja',
    (harga.per_kelompok.manajerial.hpp > 0 || harga.overhead > 0) && 'biaya manajemen & pengawasan proyek',
    harga.per_kelompok.perijinan.hpp > 0 && 'perijinan',
  ].filter(Boolean) as string[]
  const adaMaterialKlien = items.some((it) => it.material_klien)
  const kalimatTermasuk =
    `Harga di atas sudah termasuk ${termasuk.slice(0, -1).join(', ')}${termasuk.length > 1 ? ' dan ' : ''}${termasuk[termasuk.length - 1]}` +
    (adaMaterialKlien ? ', kecuali material pada pekerjaan bertanda "material disediakan pemilik"' : '') +
    (Number(project.ppn_percent) > 0 ? `. Total Penawaran sudah termasuk PPN ${project.ppn_percent}%.` : ', belum termasuk PPN.')
  const kalimatBayar =
    companyProfile?.bank_rekening
      ? `Pembayaran dapat ditransfer ke rekening ${[companyProfile.bank_nama, companyProfile.bank_rekening].filter(Boolean).join(' ')}${companyProfile.bank_atas_nama ? ` a.n. ${companyProfile.bank_atas_nama}` : ''}.`
      : null
  const barisPdf: BarisPdf[] = []
  for (const [section, secItems] of grouped) {
    barisPdf.push({ grup: section })
    secItems.forEach((it, idx) =>
      barisPdf.push([
        String(idx + 1),
        [it.material_klien ? `${it.name} (material disediakan pemilik)` : it.name, merkBaris.get(it.ref)].filter(Boolean).join('\n'),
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
    tanggal: tanggalSurat,
    perusahaan: kop,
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
      kalimatTermasuk,
      quotation.closing_notes || defaultClosing,
      ...(quotation.valid_until ? [`Penawaran ini berlaku sampai dengan ${formatTanggalIndo(quotation.valid_until)}.`] : []),
      ...(kalimatBayar ? [kalimatBayar] : []),
    ],
    ttd: [ttd],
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
          {dikunci ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 px-3.5 py-1.5 text-sm font-semibold text-slate-500"
              title={rksBelum ? 'PDF dikunci: HPP belum dicek PM' : `PDF dikunci: margin ${harga.margin_pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% di bawah batas ${dataHarga.set.margin_floor_pct}%`}
            >
              <Lock size={14} /> Cetak &amp; PDF dikunci — lihat alasannya di bawah
            </span>
          ) : (
            <>
              <PrintButton label="Cetak" />
              <UnduhPdf dokumen={dokumen} />
            </>
          )}
        </div>
      </div>

      {rksBelum && (
        <div className="print:hidden mx-auto flex max-w-3xl items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldAlert size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">
              PDF &amp; cetak dikunci: {rks.status === 'berubah' ? 'kebutuhan berubah sejak HPP dicek PM' : 'HPP belum dicek & disetujui PM'}.
            </p>
            {rks.status === 'berubah' && (
              <ul className="mt-1 list-disc pl-5 text-xs">
                {rks.perubahan.slice(0, 6).map((p, i) => (
                  <li key={i}>{p.teks}</li>
                ))}
              </ul>
            )}
            <p className="mt-1">
              PM mengecek ulang seluruh kebutuhan material &amp; harga di{' '}
              <Link href={`/projects/${id}/harga`} className="font-semibold underline">
                Harga &amp; Margin › Cek HPP
              </Link>
              , lalu menekan “Setujui”. Tombol PDF muncul sendiri sesudahnya.
            </p>
          </div>
        </div>
      )}

      {diBawahBatas && (
        <div className="print:hidden mx-auto flex max-w-3xl items-start gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          <ShieldAlert size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">PDF & cetak dikunci: penawaran ini menembus batas bawah margin.</p>
            <p className="mt-0.5">
              Margin {harga.margin_pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% di bawah batas{' '}
              {dataHarga.set.margin_floor_pct}%. Kurangi diskon atau kurangi lingkup di{' '}
              <Link href={`/projects/${id}/harga`} className="font-semibold underline">
                Harga &amp; Margin
              </Link>{' '}
              — naikkan markup, kurangi diskon surat ini ({quotation.discount_percent || 0}%), atau kurangi lingkup — lalu buka lagi halaman ini; tombol PDF muncul sendiri
              begitu margin kembali ≥ {dataHarga.set.margin_floor_pct}%. Harga minimum agar boleh dicetak:{' '}
              <b>{formatRupiah(harga.harga_minimum)}</b>.
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[78rem] flex-col items-start gap-5 xl:flex-row print:block">
      <div className="w-full max-w-3xl flex-1 rounded-xl border border-slate-200 bg-white p-8 text-sm leading-relaxed text-slate-800 print:border-0 print:p-0 print:shadow-none">
        <KopSurat p={kop} kanan={<>No: {quotation.quote_number || '-'} · {tanggalSurat}</>} />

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
                      {merkBaris.get(it.ref) && <span className="block text-[10.5px] text-slate-500">{merkBaris.get(it.ref)}</span>}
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

        <p className="mt-4 rounded-lg border-l-4 border-slate-900 bg-slate-50 px-3 py-2 text-xs text-slate-700">{kalimatTermasuk}</p>

        <p className="mt-6 whitespace-pre-line text-slate-700">{quotation.closing_notes || defaultClosing}</p>
        {quotation.valid_until && (
          <p className="mt-2 text-xs text-slate-500">Penawaran ini berlaku sampai dengan {formatTanggalIndo(quotation.valid_until)}.</p>
        )}

        {kalimatBayar && <p className="mt-2 text-xs text-slate-600">{kalimatBayar}</p>}

        <div className="mt-12 flex justify-end">
          <div className="text-center text-sm">
            <p>{ttd.judul}</p>
            <div className="mt-16 border-t border-slate-400 px-6 pt-1 font-medium">{ttd.nama}</div>
            {ttd.jabatan && <p className="text-xs text-slate-500">{ttd.jabatan}</p>}
          </div>
        </div>
      </div>
      <AnalisaInternal harga={harga} set={dataHarga.set} diskonPct={Number(quotation.discount_percent) || 0} projectId={id} />
      </div>
    </div>
  )
}

const rp = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
const pct = (n: number) => `${n.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`

/** Panel di samping surat — HANYA untuk tim, tidak ikut tercetak & tidak masuk PDF. */
function AnalisaInternal({
  harga,
  set,
  diskonPct,
  projectId,
}: {
  harga: ReturnType<typeof hitungHarga>
  set: { margin_floor_pct: number; target_margin_pct: number; overhead_kantor_pct: number; contingency_pct: number }
  diskonPct: number
  projectId: string
}) {
  const beban = (Number(set.overhead_kantor_pct) + Number(set.contingency_pct)) / 100
  const kel = (Object.keys(harga.per_kelompok) as KelompokRingkas[]).filter((k) => harga.per_kelompok[k].hpp > 0 || harga.per_kelompok[k].jual > 0)
  const warna = harga.status === 'aman' ? 'bg-emerald-500' : harga.status === 'di_bawah_target' ? 'bg-amber-400' : 'bg-red-500'
  const lebar = Math.max(0, Math.min(100, (harga.margin_pct / Math.max(set.target_margin_pct, 1)) * 100))
  return (
    <aside className="w-full shrink-0 space-y-3 print:hidden xl:sticky xl:top-24 xl:w-80">
      <div className="rounded-[22px] bg-slate-900 p-5 text-white">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/50">
          <Lock size={12} /> Internal — tidak tercetak
        </p>
        <p className="mt-2 text-xs text-white/60">Laba bersih dari surat ini</p>
        <p className="text-2xl font-semibold">{rp(harga.laba)}</p>
        <p className="text-sm text-white/70">
          margin {pct(harga.margin_pct)} · markup atas biaya {pct(harga.markup_atas_biaya_pct)}
        </p>
        <div className="mt-3 h-2 rounded-full bg-white/10">
          <div className={`h-2 rounded-full ${warna}`} style={{ width: `${lebar}%` }} />
        </div>
        <p className="mt-1 flex justify-between text-[11px] text-white/50">
          <span>batas {set.margin_floor_pct}%</span>
          <span>target {set.target_margin_pct}%</span>
        </p>
      </div>

      <div className="rounded-[22px] bg-white p-5 text-sm shadow-sm">
        <p className="font-semibold text-slate-900">Dari harga asal ke harga penawaran</p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Tiap baris = HPP + markup (laba) + bagian overhead {set.overhead_kantor_pct}% &amp; cadangan {set.contingency_pct}% — persis seperti di surat.
        </p>
        <div className="mt-2 divide-y divide-slate-100 text-xs">
          {kel.map((k) => {
            const { hpp, jual } = harga.per_kelompok[k]
            const bagianBeban = hpp * beban
            return (
              <div key={k} className="py-2">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-700">{KELOMPOK_LABEL[k]}</span>
                  <span className="font-semibold text-slate-900">{rp(jual + bagianBeban)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap justify-end gap-x-2 text-[10px] text-slate-500">
                  <span>asal {rp(hpp)}</span>
                  <span className="text-emerald-700">+ laba {rp(jual - hpp)}</span>
                  <span>+ OH &amp; cadangan {rp(bagianBeban)}</span>
                </div>
              </div>
            )
          })}
          {harga.fee_material_klien > 0 && (
            <div className="flex justify-between py-2">
              <span className="text-slate-700">Fee material klien</span>
              <span className="font-semibold text-slate-900">
                {rp(harga.fee_material_klien)} <span className="text-[10px] font-normal text-emerald-700">laba</span>
              </span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-300 py-2 font-semibold text-slate-900">
            <span>Harga penawaran</span>
            <span>{rp(harga.harga_jual)}</span>
          </div>
          {diskonPct > 0 && (
            <div className="flex justify-between py-1 text-slate-600">
              <span>Diskon surat {diskonPct}%</span>
              <span>-{rp(harga.diskon)}</span>
            </div>
          )}
        </div>
        <div className="mt-2 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
          <div className="flex justify-between"><span>Total biaya (HPP + overhead + cadangan)</span><span>{rp(harga.total_biaya)}</span></div>
          <div className="flex justify-between font-semibold text-emerald-700"><span>Laba bersih</span><span>{rp(harga.laba)}</span></div>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          Klien hanya melihat harga satuan &amp; jumlah — markup, overhead, dan cadangan sudah dilebur ke tiap baris.
          Batas aman diskon: harga tidak boleh di bawah {rp(harga.harga_minimum)}.
        </p>
        <Link href={`/projects/${projectId}/harga`} className="mt-3 inline-block text-xs font-semibold text-orange-600 hover:underline">
          Ubah markup di Harga &amp; Margin →
        </Link>
      </div>
    </aside>
  )
}
