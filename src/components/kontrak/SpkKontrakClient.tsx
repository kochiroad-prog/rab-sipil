'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDownToLine, ArrowUpFromLine, Check, CloudOff, FileSignature, Link2, Loader2, Plus, Search, Trash2, X } from 'lucide-react'
import { inputDasar, rp, tombolGelap, tombolTerang } from '@/components/harga/ui'
import UnduhPdf from '@/components/pdf/UnduhPdf'
import { terbilangRupiah } from '@/lib/kontrak'
import { rupiahPdf, tanggalPdf, type DokumenPdf, type Perusahaan } from '@/lib/pdf-gostruc'
import type { SpkOmni } from '@/lib/omnisales'
import { buatSpk, cariSpkOmnisales, hapusSpk, kirimKeOmnisales, simpanSpk, tarikDariOmnisales, type IsiSpk, type ItemSpk, type TerminSpk } from '@/app/(dashboard)/projects/[id]/spk/actions'

type SpkRow = IsiSpk & { id: string; omnisales_spk_id: string | null; omnisales_nomor: string | null; sinkron_at: string | null }
type Rekap = { awal: number; tambah: number; kurang: number; akhir: number }

const TERMIN_BAWAAN: TerminSpk[] = [
  { label: 'Uang muka (DP)', persen: 30, syarat: 'Saat SPK ditandatangani' },
  { label: 'Termin 1', persen: 30, syarat: 'Progres opname 50% (BAST tahap)' },
  { label: 'Termin 2', persen: 35, syarat: 'Pekerjaan selesai 100% (PHO)' },
  { label: 'Retensi', persen: 5, syarat: 'Akhir masa pemeliharaan (FHO)' },
]
const KLAUSUL_BAWAAN = `1. Pekerjaan dilaksanakan sesuai RAB/penawaran, gambar kerja, dan RKS yang disepakati.
2. Perubahan pekerjaan (tambah/kurang) hanya sah bila dituangkan dalam Berita Acara Pekerjaan Tambah Kurang yang disetujui kedua pihak.
3. Keterlambatan karena pihak pelaksana dikenakan denda 1‰ (satu per mil) per hari dari nilai pekerjaan yang terlambat, maksimal 5% nilai kontrak.
4. Keterlambatan karena force majeure, perubahan pekerjaan, atau keterlambatan pembayaran tidak dikenakan denda dan waktu pelaksanaan diperpanjang.
5. Serah terima dilakukan dengan BAST: bertahap sesuai opname, PHO saat selesai 100%, dan FHO setelah masa pemeliharaan.
6. Selama masa pemeliharaan, pelaksana wajib memperbaiki cacat pekerjaan atas biaya sendiri.`

const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
const num = (s: string | number) => {
  const t = String(s).trim()
  if (!t) return 0
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t)
  return Number.isFinite(n) ? n : 0
}

export default function SpkKontrakClient(p: {
  projectId: string
  proyek: { nama: string; klien: string; lokasi: string }
  daftar: SpkRow[]
  nilaiPenawaran: number
  nomorPenawaran: string | null
  ppnPct: number
  boqBawaan: ItemSpk[]
  omnisalesSiap: boolean
  kop: Perusahaan
  penerimaBawaan: { nama: string; jabatan: string }
  rekap: Rekap
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [pilihId, setPilihId] = useState<string | null>(p.daftar.find((s) => s.status !== 'batal')?.id ?? p.daftar[0]?.id ?? null)
  const [cariOmni, setCariOmni] = useState(false)
  const jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) =>
    start(async () => {
      const r = await fn()
      setMsg(r.ok ? (sukses || r.pesan ? { ok: true, t: r.pesan ?? sukses! } : null) : { ok: false, t: r.error ?? 'Gagal' })
      router.refresh()
    })
  const pilih = p.daftar.find((s) => s.id === pilihId) ?? null

  function buatBaru() {
    start(async () => {
      const r = await buatSpk(p.projectId, {
        pemberi_nama: p.proyek.klien || null,
        pemberi_jabatan: 'Pemilik Pekerjaan',
        penerima_nama: p.penerimaBawaan.nama || null,
        penerima_jabatan: p.penerimaBawaan.jabatan || null,
        nilai: p.nilaiPenawaran,
        items: p.boqBawaan,
        termin: TERMIN_BAWAAN,
        klausul: KLAUSUL_BAWAAN,
        catatan: p.nomorPenawaran ? `Berdasarkan penawaran ${p.nomorPenawaran}.` : null,
      })
      if (r.ok && r.data) setPilihId(r.data.id)
      else if (!r.ok) setMsg({ ok: false, t: r.error })
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-4">
        <div className="flex items-center gap-3">
          <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${p.omnisalesSiap ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500'}`}>
            {p.omnisalesSiap ? <Link2 size={18} /> : <CloudOff size={18} />}
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">OMNISALES — SPK Gostruc</p>
            <p className="text-xs text-slate-500">
              {p.omnisalesSiap ? 'Tersambung. SPK yang dibuat sales di OMNISALES bisa diambil ke proyek ini, dan sebaliknya.' : 'Belum tersambung — isi GOSTRUC_INTEGRATION_SECRET di Vercel kedua aplikasi. SPK tetap bisa dibuat di sini.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button disabled={!p.omnisalesSiap} onClick={() => setCariOmni(true)} className={tombolTerang}><ArrowDownToLine size={14} /> Ambil dari OMNISALES</button>
          <button disabled={pending} onClick={buatBaru} className={tombolGelap}><Plus size={14} /> Buat SPK baru</button>
        </div>
      </div>
      {msg && <p className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.t}</p>}

      {p.daftar.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {p.daftar.map((s) => (
            <button key={s.id} onClick={() => setPilihId(s.id)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${s.id === pilihId ? 'bg-slate-900 text-white' : 'bg-white/80 text-slate-600'}`}>
              {s.nomor} · {s.status}
            </button>
          ))}
        </div>
      )}

      {!pilih ? (
        <div className="glass rounded-[24px] p-8 text-center">
          <FileSignature className="mx-auto text-slate-400" />
          <p className="mt-2 font-semibold text-slate-800">Belum ada SPK kontrak untuk proyek ini</p>
          <p className="mt-1 text-sm text-slate-500">Buat dari penawaran ({rp(p.nilaiPenawaran)}) atau ambil SPK yang sudah dibuat sales di OMNISALES.</p>
        </div>
      ) : (
        <FormSpk key={pilih.id + (pilih.sinkron_at ?? '')} {...p} s={pilih} jalan={jalan} pending={pending} />
      )}

      {cariOmni && (
        <CariOmni
          onClose={() => setCariOmni(false)}
          onPilih={(o, timpa) => {
            setCariOmni(false)
            start(async () => {
              const r = await tarikDariOmnisales(p.projectId, o.id, timpa ? pilihId : null)
              setMsg(r.ok ? { ok: true, t: r.pesan ?? 'Diambil.' } : { ok: false, t: r.error })
              if (r.ok && r.data) setPilihId(r.data.id)
              router.refresh()
            })
          }}
          adaLokal={!!pilih}
          namaProyek={p.proyek.nama}
        />
      )}
    </div>
  )
}

function FormSpk(p: Parameters<typeof SpkKontrakClient>[0] & { s: SpkRow; jalan: (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) => void; pending: boolean }) {
  const { s, jalan, pending, projectId } = p
  const [f, setF] = useState<IsiSpk>({
    nomor: s.nomor, tanggal: s.tanggal, pemberi_nama: s.pemberi_nama, pemberi_jabatan: s.pemberi_jabatan, pemberi_alamat: s.pemberi_alamat, pemberi_kontak: s.pemberi_kontak,
    penerima_nama: s.penerima_nama, penerima_jabatan: s.penerima_jabatan, nilai: Number(s.nilai), termasuk_ppn: s.termasuk_ppn, mulai: s.mulai, selesai: s.selesai,
    masa_pemeliharaan_hari: s.masa_pemeliharaan_hari, retensi_pct: Number(s.retensi_pct), termin: s.termin ?? [], items: s.items ?? [], klausul: s.klausul, catatan: s.catatan, status: s.status,
  })
  const totalBoq = f.items.reduce((t, i) => t + Math.round(num(i.qty) * num(i.harga_satuan)), 0)
  const totalTermin = f.termin.reduce((t, x) => t + num(x.persen), 0)
  const hari = f.mulai && f.selesai ? Math.round((new Date(f.selesai).getTime() - new Date(f.mulai).getTime()) / 86400000) + 1 : null
  const set = (patch: Partial<IsiSpk>) => setF((x) => ({ ...x, ...patch }))
  const setItem = (i: number, patch: Partial<ItemSpk>) => set({ items: f.items.map((x, k) => (k === i ? { ...x, ...patch } : x)) })
  const setTermin = (i: number, patch: Partial<TerminSpk>) => set({ termin: f.termin.map((x, k) => (k === i ? { ...x, ...patch } : x)) })

  const dokumen: DokumenPdf = useMemo(
    () => ({
      jenis: 'Surat Perintah Kerja',
      nomor: f.nomor,
      tanggal: f.tanggal,
      status: f.status,
      perusahaan: p.kop,
      kepada: { judul: 'Pihak Pertama (Pemberi Tugas)', baris: [f.pemberi_nama, f.pemberi_jabatan, f.pemberi_alamat, f.pemberi_kontak].filter(Boolean) as string[] },
      info: [
        ['Proyek', p.proyek.nama],
        ['Lokasi', p.proyek.lokasi || '-'],
        ['Waktu pelaksanaan', hari ? `${hari} hari kalender` : '-'],
        ['Mulai – selesai', f.mulai ? `${tanggalPdf(f.mulai)} – ${tanggalPdf(f.selesai)}` : '-'],
        ['Masa pemeliharaan', `${f.masa_pemeliharaan_hari} hari`],
        ['Retensi', `${f.retensi_pct}%`],
      ],
      paragrafAwal: [
        `Pihak Pertama memerintahkan kepada Pihak Kedua, ${p.kop.nama}${f.penerima_nama ? ` yang diwakili ${f.penerima_nama}${f.penerima_jabatan ? ` selaku ${f.penerima_jabatan}` : ''}` : ''}, untuk melaksanakan pekerjaan ${p.proyek.nama} dengan rincian sebagai berikut:`,
      ],
      tabel: [
        {
          judul: 'Rincian pekerjaan',
          kolom: [{ judul: 'No', lebar: 9 }, { judul: 'Uraian' }, { judul: 'Qty', kanan: true, lebar: 16 }, { judul: 'Sat', lebar: 14 }, { judul: 'Harga satuan', kanan: true, lebar: 32 }, { judul: 'Jumlah', kanan: true, lebar: 34 }],
          baris: f.items.map((i, k) => [String(k + 1), i.deskripsi, fmt(num(i.qty)), i.satuan, rupiahPdf(num(i.harga_satuan)), rupiahPdf(Math.round(num(i.qty) * num(i.harga_satuan)))]),
        },
        {
          judul: 'Cara pembayaran',
          kolom: [{ judul: 'Termin' }, { judul: '%', kanan: true, lebar: 14 }, { judul: 'Nilai', kanan: true, lebar: 34 }, { judul: 'Syarat' }],
          baris: f.termin.map((t) => [t.label, `${t.persen}%`, rupiahPdf((num(t.persen) * f.nilai) / 100), t.syarat]),
        },
      ],
      ringkasan: [{ label: `Nilai kontrak ${f.termasuk_ppn ? '(termasuk PPN)' : '(belum termasuk PPN)'}`, nilai: rupiahPdf(f.nilai), utama: true }],
      paragrafAkhir: [`Terbilang: ${terbilangRupiah(f.nilai)}.`, ...(f.klausul ? ['Ketentuan:', ...f.klausul.split('\n').filter(Boolean)] : []), ...(f.catatan ? [f.catatan] : [])],
      ttd: [
        { judul: 'Pihak Pertama,', nama: f.pemberi_nama || '(..................)', jabatan: f.pemberi_jabatan || undefined },
        { judul: 'Pihak Kedua,', nama: f.penerima_nama || p.kop.nama, jabatan: [f.penerima_jabatan, p.kop.nama].filter(Boolean).join(', ') || undefined },
      ],
      namaFile: `SPK-${f.nomor.replace(/\//g, '-')}.pdf`,
    }),
    [f, p.kop, p.proyek, hari],
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kotak label="Nilai kontrak (SPK)" nilai={rp(f.nilai)} gelap />
        <Kotak label="Nilai penawaran" nilai={rp(p.nilaiPenawaran)} ket={p.nomorPenawaran ?? 'harga jual RAB'} />
        <Kotak label="Tambah kurang disetujui" nilai={`${p.rekap.tambah - p.rekap.kurang >= 0 ? '+' : '−'} ${rp(Math.abs(p.rekap.tambah - p.rekap.kurang))}`} />
        <Kotak label="Nilai kontrak akhir" nilai={rp(p.rekap.akhir)} />
      </div>

      <div className="glass space-y-4 rounded-[24px] p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <L t="Nomor SPK"><input value={f.nomor} onChange={(e) => set({ nomor: e.target.value })} className={inputDasar} /></L>
          <L t="Tanggal"><input type="date" value={f.tanggal} onChange={(e) => set({ tanggal: e.target.value })} className={inputDasar} /></L>
          <L t="Status">
            <select value={f.status} onChange={(e) => set({ status: e.target.value as IsiSpk['status'] })} className={inputDasar}>
              <option value="draft">Draf</option><option value="aktif">Aktif (ditandatangani)</option><option value="selesai">Selesai</option><option value="batal">Batal</option>
            </select>
          </L>
          <L t="Nilai kontrak (Rp)"><input inputMode="decimal" value={String(f.nilai)} onChange={(e) => set({ nilai: Math.round(num(e.target.value)) })} className={inputDasar} /></L>
          <L t="Pihak pertama (klien)"><input value={f.pemberi_nama ?? ''} onChange={(e) => set({ pemberi_nama: e.target.value })} className={inputDasar} /></L>
          <L t="Jabatan"><input value={f.pemberi_jabatan ?? ''} onChange={(e) => set({ pemberi_jabatan: e.target.value })} className={inputDasar} /></L>
          <L t="Alamat klien"><input value={f.pemberi_alamat ?? ''} onChange={(e) => set({ pemberi_alamat: e.target.value })} className={inputDasar} /></L>
          <L t="Kontak klien"><input value={f.pemberi_kontak ?? ''} onChange={(e) => set({ pemberi_kontak: e.target.value })} className={inputDasar} /></L>
          <L t="Pihak kedua (wakil GoStruc)"><input value={f.penerima_nama ?? ''} onChange={(e) => set({ penerima_nama: e.target.value })} className={inputDasar} /></L>
          <L t="Jabatan"><input value={f.penerima_jabatan ?? ''} onChange={(e) => set({ penerima_jabatan: e.target.value })} className={inputDasar} /></L>
          <L t="Mulai"><input type="date" value={f.mulai ?? ''} onChange={(e) => set({ mulai: e.target.value || null })} className={inputDasar} /></L>
          <L t={`Selesai${hari ? ` (${hari} hari)` : ''}`}><input type="date" value={f.selesai ?? ''} onChange={(e) => set({ selesai: e.target.value || null })} className={inputDasar} /></L>
          <L t="Masa pemeliharaan (hari)"><input inputMode="numeric" value={String(f.masa_pemeliharaan_hari)} onChange={(e) => set({ masa_pemeliharaan_hari: Math.round(num(e.target.value)) })} className={inputDasar} /></L>
          <L t="Retensi (%)"><input inputMode="decimal" value={String(f.retensi_pct)} onChange={(e) => set({ retensi_pct: num(e.target.value) })} className={inputDasar} /></L>
          <label className="flex items-center gap-2 pt-5 text-sm text-slate-600"><input type="checkbox" checked={f.termasuk_ppn} onChange={(e) => set({ termasuk_ppn: e.target.checked })} /> Nilai termasuk PPN{p.ppnPct ? ` ${p.ppnPct}%` : ''}</label>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5">
          <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600">
            <span>Rincian pekerjaan (BoQ) · total {rp(totalBoq)}</span>
            <div className="flex gap-2">
              {totalBoq !== f.nilai && <button onClick={() => set({ nilai: totalBoq })} className="text-brand-600 hover:underline">Pakai total BoQ sebagai nilai</button>}
              <button onClick={() => set({ items: p.boqBawaan })} className="text-brand-600 hover:underline">Isi ulang dari penawaran</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <tbody>
                {f.items.map((i, k) => (
                  <tr key={k} className="border-t border-slate-100">
                    <td className="px-3 py-1.5"><input value={i.deskripsi} onChange={(e) => setItem(k, { deskripsi: e.target.value })} className="w-full rounded border border-slate-200 px-2 py-1" /></td>
                    <td className="w-20 px-1"><input value={String(i.qty)} onChange={(e) => setItem(k, { qty: num(e.target.value) })} className="w-full rounded border border-slate-200 px-2 py-1 text-right" /></td>
                    <td className="w-16 px-1"><input value={i.satuan} onChange={(e) => setItem(k, { satuan: e.target.value })} className="w-full rounded border border-slate-200 px-2 py-1" /></td>
                    <td className="w-36 px-1"><input value={String(i.harga_satuan)} onChange={(e) => setItem(k, { harga_satuan: Math.round(num(e.target.value)) })} className="w-full rounded border border-slate-200 px-2 py-1 text-right" /></td>
                    <td className="w-36 px-2 text-right">{rp(Math.round(num(i.qty) * num(i.harga_satuan)))}</td>
                    <td className="w-8"><button onClick={() => set({ items: f.items.filter((_, x) => x !== k) })} className="text-slate-300 hover:text-red-500"><X size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button onClick={() => set({ items: [...f.items, { deskripsi: '', qty: 1, satuan: 'ls', harga_satuan: 0, subtotal: 0 }] })} className="px-4 py-2 text-xs font-semibold text-brand-600">+ Baris</button>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5">
          <div className={`px-4 py-2 text-xs font-semibold ${Math.abs(totalTermin - 100) > 0.01 ? 'bg-amber-50 text-amber-800' : 'bg-slate-50 text-slate-600'}`}>Termin pembayaran · total {totalTermin}% {Math.abs(totalTermin - 100) > 0.01 && '(harus 100%)'}</div>
          {f.termin.map((t, k) => (
            <div key={k} className="grid grid-cols-[1fr_70px_130px_2fr_24px] items-center gap-2 border-t border-slate-100 px-3 py-1.5 text-sm">
              <input value={t.label} onChange={(e) => setTermin(k, { label: e.target.value })} className="rounded border border-slate-200 px-2 py-1" />
              <input value={String(t.persen)} onChange={(e) => setTermin(k, { persen: num(e.target.value) })} className="rounded border border-slate-200 px-2 py-1 text-right" />
              <span className="text-right text-xs text-slate-500">{rp((num(t.persen) * f.nilai) / 100)}</span>
              <input value={t.syarat} onChange={(e) => setTermin(k, { syarat: e.target.value })} className="rounded border border-slate-200 px-2 py-1" />
              <button onClick={() => set({ termin: f.termin.filter((_, x) => x !== k) })} className="text-slate-300 hover:text-red-500"><X size={14} /></button>
            </div>
          ))}
          <button onClick={() => set({ termin: [...f.termin, { label: `Termin ${f.termin.length + 1}`, persen: 0, syarat: '' }] })} className="px-4 py-2 text-xs font-semibold text-brand-600">+ Termin</button>
        </div>

        <L t="Ketentuan / klausul"><textarea rows={6} value={f.klausul ?? ''} onChange={(e) => set({ klausul: e.target.value })} className={inputDasar} /></L>
        <L t="Catatan"><textarea rows={2} value={f.catatan ?? ''} onChange={(e) => set({ catatan: e.target.value })} className={inputDasar} /></L>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/5 pt-3">
          <p className="text-xs text-slate-500">
            {s.omnisales_spk_id ? <>Tertaut OMNISALES <b>{s.omnisales_nomor}</b>{s.sinkron_at ? ` · sinkron ${new Date(s.sinkron_at).toLocaleString('id-ID')}` : ''}</> : 'Belum tertaut OMNISALES'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button disabled={pending} onClick={() => { if (confirm('Hapus SPK ini?')) jalan(() => hapusSpk(projectId, s.id)) }} className={tombolTerang}><Trash2 size={14} /> Hapus</button>
            {s.omnisales_spk_id && <button disabled={pending || !p.omnisalesSiap} onClick={() => jalan(() => tarikDariOmnisales(projectId, s.omnisales_spk_id!, s.id))} className={tombolTerang}><ArrowDownToLine size={14} /> Tarik ulang</button>}
            <button disabled={pending || !p.omnisalesSiap} onClick={() => jalan(async () => { const r = await simpanSpk(projectId, s.id, f); return r.ok ? kirimKeOmnisales(projectId, s.id) : r })} className={tombolTerang}><ArrowUpFromLine size={14} /> Simpan & kirim ke OMNISALES</button>
            <UnduhPdf dokumen={dokumen} label="PDF SPK" />
            <button disabled={pending} onClick={() => jalan(() => simpanSpk(projectId, s.id, f), 'SPK disimpan.')} className={tombolGelap}>{pending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Simpan</button>
          </div>
        </div>
      </div>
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
      {ket && <p className="mt-1 text-[11px] text-slate-400">{ket}</p>}
    </div>
  )
}

function CariOmni({ onClose, onPilih, adaLokal, namaProyek }: { onClose: () => void; onPilih: (s: SpkOmni, timpa: boolean) => void; adaLokal: boolean; namaProyek: string }) {
  const [q, setQ] = useState('')
  const [hasil, setHasil] = useState<SpkOmni[] | null>(null)
  const [sibuk, setSibuk] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [timpa, setTimpa] = useState(adaLokal)
  async function cari(teks: string) {
    setSibuk(true)
    setErr(null)
    const r = await cariSpkOmnisales(teks)
    setSibuk(false)
    if (r.ok) setHasil(r.data ?? [])
    else setErr(r.error)
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cari('')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-[#f7f6f2] shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between bg-white px-5 py-4">
          <p className="text-lg font-semibold">SPK Gostruc di OMNISALES</p>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="space-y-3 overflow-y-auto p-5">
          <div className="flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cari(q)} placeholder={`Cari nomor / nama proyek, mis. "${namaProyek.split(' ')[0]}"`} className={inputDasar} />
            <button onClick={() => cari(q)} className={tombolGelap}>{sibuk ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}</button>
          </div>
          {adaLokal && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={timpa} onChange={(e) => setTimpa(e.target.checked)} /> Timpa SPK yang sedang dibuka (bukan buat baru)</label>}
          {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
          {hasil?.length === 0 && <p className="text-sm text-slate-500">Tidak ada SPK.</p>}
          {hasil?.map((s) => (
            <button key={s.id} onClick={() => onPilih(s, timpa)} className="block w-full rounded-2xl bg-white p-3 text-left ring-1 ring-slate-900/5 hover:ring-brand-400">
              <p className="text-sm font-semibold text-slate-900">{s.nomor} · {s.nama_proyek || '-'}</p>
              <p className="text-xs text-slate-500">{s.pihak_i?.nama || '-'} · {s.tanggal} · {rp(Number(s.biaya))} · {s.status}{/\[GoStruc:/.test(s.catatan ?? '') ? ' · sudah tertaut proyek GoStruc' : ''}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
