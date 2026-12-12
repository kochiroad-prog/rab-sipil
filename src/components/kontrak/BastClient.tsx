'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BadgeCheck, Check, ChevronDown, ClipboardCheck, Loader2, PenLine, RotateCcw, Trash2, X } from 'lucide-react'
import { inputDasar, rp, tombolGelap, tombolTerang } from '@/components/harga/ui'
import UnduhPdf from '@/components/pdf/UnduhPdf'
import PhotoUploadInput from '@/components/PhotoUploadInput'
import { JENIS_BAST, hitungBast, terbilangRupiah, type BastRingkas } from '@/lib/kontrak'
import { rupiahPdf, tanggalPdf, type DokumenPdf, type Perusahaan } from '@/lib/pdf-gostruc'
import { buatBast, hapusBast, simpanBast, statusBast } from '@/app/(dashboard)/projects/[id]/bast/actions'

type Bast = BastRingkas & {
  nomor: string; nilai_kontrak: number; nilai_diserahkan: number; retensi_pct: number; masa_pemeliharaan_hari: number | null
  pihak_pertama: string | null; jabatan_pertama: string | null; pihak_kedua: string | null; jabatan_kedua: string | null
  checklist: { t: string; ok: boolean }[]; catatan: string | null; foto_urls: string[]; ditandatangani_at: string | null
}
type Rekap = { awal: number; tambah: number; kurang: number; akhir: number }

const tambahHari = (iso: string, n: number) => {
  const d = new Date(iso)
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

export default function BastClient(p: {
  projectId: string
  proyek: { nama: string; klien: string; lokasi: string }
  rekap: Rekap
  spk: { nomor: string; tanggal: string; retensi_pct: number; termin: { label: string; persen: number; syarat: string }[] } | null
  bast: Bast[]
  opname: number | null
  kop: Perusahaan
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const sah = p.bast.filter((b) => b.status !== 'batal')
  const progresLalu = Math.max(0, ...sah.filter((b) => b.jenis !== 'fho').map((b) => b.progres_pct))
  const adaPho = sah.find((b) => b.jenis === 'pho')
  const adaFho = sah.some((b) => b.jenis === 'fho')
  const [progres, setProgres] = useState(String(p.opname && p.opname > progresLalu ? p.opname : Math.min(100, progresLalu + 25)))
  const [buka, setBuka] = useState<string | null>(p.bast.find((b) => b.status === 'draft')?.id ?? null)
  const jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) =>
    start(async () => {
      const r = await fn()
      setMsg(r.ok ? (sukses || r.pesan ? { ok: true, t: r.pesan ?? sukses! } : null) : { ok: false, t: r.error ?? 'Gagal' })
      router.refresh()
    })
  const ditagih = sah.filter((b) => b.status === 'ditandatangani').reduce((s, b) => s + b.nilai_tagihan, 0)
  const retensiTahan = hitungBast({ jenis: 'fho', progresPct: 100, nilaiKontrak: p.rekap.akhir, retensiPct: 0, sebelumnya: sah }).tagihan
  const pratinjau = hitungBast({ jenis: 'tahap', progresPct: Number(progres) || 0, nilaiKontrak: p.rekap.akhir, retensiPct: p.spk?.retensi_pct ?? 5, sebelumnya: p.bast })

  const buat = (jenis: 'tahap' | 'pho' | 'fho') =>
    start(async () => {
      const r = await buatBast(p.projectId, jenis, Number(progres) || 0)
      if (r.ok && r.data) { setBuka(r.data.id); setMsg(null) } else if (!r.ok) setMsg({ ok: false, t: r.error })
      router.refresh()
    })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kotak label="Nilai kontrak akhir" nilai={rp(p.rekap.akhir)} gelap ket={p.spk ? `SPK ${p.spk.nomor}` : 'belum ada SPK kontrak'} />
        <Kotak label="Progres diserahkan" nilai={`${progresLalu}%`} ket={adaFho ? 'FHO selesai' : adaPho ? 'PHO — masa pemeliharaan' : 'bertahap'} />
        <Kotak label="Progres opname lapangan" nilai={p.opname == null ? '—' : `${p.opname}%`} ket="volume lolos QC ÷ volume SPK tukang" />
        <Kotak label="Sudah ditagihkan (BAST ttd)" nilai={rp(ditagih)} />
        <Kotak label="Retensi tertahan" nilai={rp(retensiTahan)} ket="cair saat FHO" />
      </div>
      {!p.spk && <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200">Belum ada SPK kontrak — nilai dari penawaran dan retensi bawaan 5%. Isi menu SPK Kontrak supaya BAST mengikuti kontrak.</p>}
      {msg && <p className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.t}</p>}

      {!adaFho && (
        <div className="glass grid gap-3 rounded-[24px] p-4 lg:grid-cols-3">
          {!adaPho ? (
            <>
              <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/5">
                <p className="text-sm font-semibold text-slate-900">BAST bertahap (opname)</p>
                <p className="text-xs text-slate-500">{JENIS_BAST.tahap.ket}</p>
                <div className="mt-3 flex items-center gap-2">
                  <input inputMode="decimal" value={progres} onChange={(e) => setProgres(e.target.value)} className={`${inputDasar} w-24`} />
                  <span className="text-sm text-slate-500">% kumulatif</span>
                </div>
                <p className="mt-2 text-xs text-slate-500">Periode ini {rp(pratinjau.nilaiPeriode)} − retensi {rp(pratinjau.retensi)} = tagihan <b className="text-slate-900">{rp(pratinjau.tagihan)}</b></p>
                <button disabled={pending} onClick={() => buat('tahap')} className={`${tombolGelap} mt-3`}><ClipboardCheck size={14} /> Buat BAST tahap</button>
              </div>
              <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/5">
                <p className="text-sm font-semibold text-slate-900">PHO — selesai 100%</p>
                <p className="text-xs text-slate-500">{JENIS_BAST.pho.ket}</p>
                <button disabled={pending} onClick={() => buat('pho')} className={`${tombolGelap} mt-3`}><BadgeCheck size={14} /> Buat BAST PHO</button>
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/5 lg:col-span-2">
              <p className="text-sm font-semibold text-slate-900">FHO — serah terima akhir</p>
              <p className="text-xs text-slate-500">
                {JENIS_BAST.fho.ket} Masa pemeliharaan {adaPho.masa_pemeliharaan_hari ?? 90} hari sejak PHO {tanggalPdf(adaPho.tanggal)} → berakhir {tanggalPdf(tambahHari(adaPho.tanggal, adaPho.masa_pemeliharaan_hari ?? 90))}.
              </p>
              <button disabled={pending} onClick={() => buat('fho')} className={`${tombolGelap} mt-3`}><BadgeCheck size={14} /> Buat BAST FHO</button>
            </div>
          )}
          {p.spk?.termin?.length ? (
            <div className="rounded-2xl bg-slate-50 p-4 text-xs text-slate-600">
              <p className="mb-1 font-semibold">Termin di SPK</p>
              {p.spk.termin.map((t) => <p key={t.label}>• {t.label} {t.persen}% — {t.syarat}</p>)}
            </div>
          ) : null}
        </div>
      )}

      {[...p.bast].reverse().map((b) => (
        <KartuBast key={b.id} {...p} b={b} terbuka={buka === b.id} toggle={() => setBuka(buka === b.id ? null : b.id)} jalan={jalan} pending={pending} />
      ))}
    </div>
  )
}

function KartuBast(p: Parameters<typeof BastClient>[0] & { b: Bast; terbuka: boolean; toggle: () => void; jalan: (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, s?: string) => void; pending: boolean }) {
  const { b, jalan, pending, projectId } = p
  const kunci = b.status !== 'draft'
  const [f, setF] = useState({
    nomor: b.nomor, tanggal: b.tanggal, progres_pct: String(b.progres_pct), pihak_pertama: b.pihak_pertama ?? '', jabatan_pertama: b.jabatan_pertama ?? '',
    pihak_kedua: b.pihak_kedua ?? '', jabatan_kedua: b.jabatan_kedua ?? '', checklist: b.checklist ?? [], catatan: b.catatan ?? '', masa: String(b.masa_pemeliharaan_hari ?? ''), foto: b.foto_urls ?? [],
  })
  const j = JENIS_BAST[b.jenis]
  const warna = b.status === 'ditandatangani' ? 'bg-emerald-100 text-emerald-700' : b.status === 'batal' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'

  const dokumen: DokumenPdf = useMemo(() => {
    const ringkas: DokumenPdf['ringkasan'] =
      b.jenis === 'fho'
        ? [{ label: 'Nilai kontrak akhir', nilai: rupiahPdf(b.nilai_kontrak) }, { label: 'Retensi yang dicairkan', nilai: rupiahPdf(b.nilai_tagihan), utama: true }]
        : [
            { label: 'Nilai kontrak akhir', nilai: rupiahPdf(b.nilai_kontrak) },
            { label: `Nilai pekerjaan diserahkan s/d ${b.progres_pct}%`, nilai: rupiahPdf(b.nilai_diserahkan) },
            { label: 'Nilai periode ini', nilai: rupiahPdf(b.nilai_tagihan + b.retensi_nominal) },
            { label: `Retensi ${b.retensi_pct}% (ditahan)`, nilai: `− ${rupiahPdf(b.retensi_nominal)}` },
            { label: 'Nilai yang dapat ditagihkan', nilai: rupiahPdf(b.nilai_tagihan), utama: true },
          ]
    return {
      jenis: j.label,
      nomor: f.nomor,
      tanggal: f.tanggal,
      status: b.status === 'ditandatangani' ? 'Ditandatangani' : b.status,
      perusahaan: p.kop,
      kepada: { judul: 'Pihak Pertama (Pemilik)', baris: [f.pihak_pertama, f.jabatan_pertama, p.proyek.nama, p.proyek.lokasi].filter(Boolean) },
      info: [['Proyek', p.proyek.nama], ['Dasar', p.spk ? `SPK ${p.spk.nomor} (${tanggalPdf(p.spk.tanggal)})` : 'Penawaran/kontrak'], ['Progres', `${b.progres_pct}%`], ...(b.masa_pemeliharaan_hari ? ([['Masa pemeliharaan', `${b.masa_pemeliharaan_hari} hari s/d ${tanggalPdf(tambahHari(f.tanggal, b.masa_pemeliharaan_hari))}`]] as [string, string][]) : [])],
      paragrafAwal: [
        `Pada hari ini, ${tanggalPdf(f.tanggal)}, Pihak Kedua (${p.kop.nama}) telah menyerahkan kepada Pihak Pertama ${b.jenis === 'tahap' ? `hasil pekerjaan sampai dengan progres ${b.progres_pct}%` : b.jenis === 'pho' ? 'seluruh hasil pekerjaan (100%) untuk serah terima pertama' : 'seluruh hasil pekerjaan setelah berakhirnya masa pemeliharaan (serah terima akhir)'} pada proyek ${p.proyek.nama}, dan Pihak Pertama menyatakan menerima dengan hasil pemeriksaan sebagai berikut:`,
      ],
      tabel: [{ judul: 'Hasil pemeriksaan bersama', kolom: [{ judul: 'No', lebar: 9 }, { judul: 'Butir pemeriksaan' }, { judul: 'Hasil', lebar: 28 }], baris: f.checklist.map((c, i) => [String(i + 1), c.t, c.ok ? 'Sesuai' : 'Belum']) }],
      ringkasan: ringkas,
      paragrafAkhir: [
        `Terbilang: ${terbilangRupiah(b.nilai_tagihan)}.`,
        ...(b.jenis === 'pho' ? ['Sejak tanggal berita acara ini dimulai masa pemeliharaan; Pihak Kedua wajib memperbaiki cacat yang timbul selama masa tersebut.'] : []),
        ...(f.catatan ? [`Catatan: ${f.catatan}`] : []),
        'Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.',
      ],
      ttd: [
        { judul: 'Pihak Pertama,', nama: f.pihak_pertama || '(..................)', jabatan: f.jabatan_pertama || undefined },
        { judul: 'Pihak Kedua,', nama: f.pihak_kedua || p.kop.nama, jabatan: [f.jabatan_kedua, p.kop.nama].filter(Boolean).join(', ') || undefined },
      ],
      namaFile: `${f.nomor.replace(/\//g, '-')}.pdf`,
    }
  }, [b, f, j.label, p.kop, p.proyek, p.spk])

  return (
    <div className="glass overflow-hidden rounded-[24px]">
      <button onClick={p.toggle} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <ChevronDown size={18} className={`text-slate-400 transition ${p.terbuka ? '' : '-rotate-90'}`} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900">{j.singkat} · {b.progres_pct}%</p>
          <p className="text-xs text-slate-500">{b.nomor} · {tanggalPdf(b.tanggal)}</p>
        </div>
        <div className="text-right text-xs"><p className="text-slate-400">tagihan</p><p className="font-semibold text-slate-900">{rp(b.nilai_tagihan)}</p></div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${warna}`}>{b.status === 'ditandatangani' ? 'Ditandatangani' : b.status === 'batal' ? 'Batal' : 'Draf'}</span>
      </button>
      {p.terbuka && (
        <div className="space-y-3 border-t border-slate-900/5 bg-white/40 p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <L t="Nomor"><input disabled={kunci} value={f.nomor} onChange={(e) => setF({ ...f, nomor: e.target.value })} className={inputDasar} /></L>
            <L t="Tanggal"><input disabled={kunci} type="date" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} className={inputDasar} /></L>
            {b.jenis === 'tahap' && <L t="Progres kumulatif (%)"><input disabled={kunci} value={f.progres_pct} onChange={(e) => setF({ ...f, progres_pct: e.target.value })} className={inputDasar} /></L>}
            {b.jenis === 'pho' && <L t="Masa pemeliharaan (hari)"><input disabled={kunci} value={f.masa} onChange={(e) => setF({ ...f, masa: e.target.value })} className={inputDasar} /></L>}
            <div />
            <L t="Pihak pertama"><input disabled={kunci} value={f.pihak_pertama} onChange={(e) => setF({ ...f, pihak_pertama: e.target.value })} className={inputDasar} /></L>
            <L t="Jabatan"><input disabled={kunci} value={f.jabatan_pertama} onChange={(e) => setF({ ...f, jabatan_pertama: e.target.value })} className={inputDasar} /></L>
            <L t="Pihak kedua"><input disabled={kunci} value={f.pihak_kedua} onChange={(e) => setF({ ...f, pihak_kedua: e.target.value })} className={inputDasar} /></L>
            <L t="Jabatan"><input disabled={kunci} value={f.jabatan_kedua} onChange={(e) => setF({ ...f, jabatan_kedua: e.target.value })} className={inputDasar} /></L>
          </div>
          <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-900/5">
            <p className="mb-2 text-xs font-semibold text-slate-600">Pemeriksaan bersama (wajib dicentang semua sebelum ditandatangani)</p>
            {f.checklist.map((c, i) => (
              <div key={i} className="flex items-center gap-2 py-1 text-sm">
                <input type="checkbox" disabled={kunci} checked={c.ok} onChange={(e) => setF({ ...f, checklist: f.checklist.map((x, k) => (k === i ? { ...x, ok: e.target.checked } : x)) })} />
                <input disabled={kunci} value={c.t} onChange={(e) => setF({ ...f, checklist: f.checklist.map((x, k) => (k === i ? { ...x, t: e.target.value } : x)) })} className="flex-1 rounded border border-transparent px-1 hover:border-slate-200" />
                {!kunci && <button onClick={() => setF({ ...f, checklist: f.checklist.filter((_, k) => k !== i) })} className="text-slate-300 hover:text-red-500"><X size={13} /></button>}
              </div>
            ))}
            {!kunci && <button onClick={() => setF({ ...f, checklist: [...f.checklist, { t: '', ok: false }] })} className="mt-1 text-xs font-semibold text-brand-600">+ Butir</button>}
          </div>
          <L t="Catatan / daftar perbaikan (punch list)"><textarea disabled={kunci} rows={2} value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} className={inputDasar} /></L>
          <div>
            <p className="text-xs text-slate-500">Foto serah terima ({f.foto.length})</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {f.foto.map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="h-16 w-16 rounded-lg object-cover" /></a>
              ))}
            </div>
            {!kunci && <PhotoUploadInput name="foto_bast" bucket="project-photos" multiple className="mt-1" onChange={(_, all) => setF((x) => ({ ...x, foto: [...new Set([...(b.foto_urls ?? []), ...all])] }))} />}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-900/5 pt-3">
            <UnduhPdf dokumen={dokumen} label="PDF BAST" />
            {b.status === 'draft' && (
              <>
                <button disabled={pending} onClick={() => { if (confirm('Hapus BAST ini?')) jalan(() => hapusBast(projectId, b.id)) }} className={tombolTerang}><Trash2 size={14} /> Hapus</button>
                <button
                  disabled={pending}
                  onClick={() => jalan(() => simpanBast(projectId, b.id, { nomor: f.nomor, tanggal: f.tanggal, progres_pct: Number(f.progres_pct.replace(',', '.')) || 0, pihak_pertama: f.pihak_pertama || null, jabatan_pertama: f.jabatan_pertama || null, pihak_kedua: f.pihak_kedua || null, jabatan_kedua: f.jabatan_kedua || null, checklist: f.checklist.filter((c) => c.t.trim()), catatan: f.catatan || null, masa_pemeliharaan_hari: f.masa ? Number(f.masa) : null, foto_urls: f.foto }), 'BAST disimpan & nilai dihitung ulang.')}
                  className={tombolTerang}
                >
                  {pending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Simpan
                </button>
                <button disabled={pending} onClick={() => jalan(async () => { const r = await simpanBast(projectId, b.id, { nomor: f.nomor, tanggal: f.tanggal, progres_pct: Number(f.progres_pct.replace(',', '.')) || 0, pihak_pertama: f.pihak_pertama || null, jabatan_pertama: f.jabatan_pertama || null, pihak_kedua: f.pihak_kedua || null, jabatan_kedua: f.jabatan_kedua || null, checklist: f.checklist.filter((c) => c.t.trim()), catatan: f.catatan || null, masa_pemeliharaan_hari: f.masa ? Number(f.masa) : null, foto_urls: f.foto }); return r.ok ? statusBast(projectId, b.id, 'ditandatangani') : r }, 'BAST ditandatangani.')} className={tombolGelap}>
                  <PenLine size={14} /> Tandai ditandatangani
                </button>
              </>
            )}
            {b.status !== 'draft' && (
              <button disabled={pending} onClick={() => { if (confirm('Kembalikan BAST ke draf?')) jalan(() => statusBast(projectId, b.id, 'draft')) }} className={tombolTerang}><RotateCcw size={14} /> Ke draf</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function L({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-slate-500">{t}</span>
      <div className="mt-1">{children}</div>
    </label>
  )
}
function Kotak({ label, nilai, ket, gelap }: { label: string; nilai: string; ket?: string; gelap?: boolean }) {
  return (
    <div className={`rounded-[22px] p-4 ${gelap ? 'bg-slate-900 text-white' : 'glass'}`}>
      <p className={`text-xs ${gelap ? 'text-white/60' : 'text-slate-500'}`}>{label}</p>
      <p className={`num-display mt-1 text-lg ${gelap ? 'text-white' : 'text-slate-900'}`}>{nilai}</p>
      {ket && <p className={`mt-1 text-[11px] ${gelap ? 'text-white/50' : 'text-slate-400'}`}>{ket}</p>}
    </div>
  )
}
