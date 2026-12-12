'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Check, ChevronDown, Loader2, Minus, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react'
import { inputDasar, rp, tombolGelap, tombolTerang } from '@/components/harga/ui'
import UnduhPdf from '@/components/pdf/UnduhPdf'
import { BATAS_TAMBAH_PCT, KATEGORI_CCO, STATUS_CCO, nilaiCco, terbilangRupiah } from '@/lib/kontrak'
import type { Perusahaan, DokumenPdf } from '@/lib/pdf-gostruc'
import { rupiahPdf, tanggalPdf } from '@/lib/pdf-gostruc'
import { buatCco, hapusCco, hapusItemCco, simpanCco, simpanItemCco, ubahStatusCco } from '@/app/(dashboard)/projects/[id]/tambah-kurang/actions'

type ItemCco = { id: string; cco_id: string; jenis: 'tambah' | 'kurang'; rab_item_id: string | null; uraian: string; satuan: string; volume: number; harga_satuan: number; sumber_harga: 'kontrak' | 'baru'; catatan: string | null }
type CcoRow = {
  id: string; nomor: string; tanggal: string; judul: string; kategori: string; alasan: string | null; diminta_oleh: string | null; dampak_hari: number
  status: string; diputus_oleh: string | null; diputus_at: string | null; catatan_putusan: string | null; items: ItemCco[]
}
type Rekap = { awal: number; tambah: number; kurang: number; akhir: number; menunggu: number; pctTambah: number; pctUbah: number; lewatBatas: boolean }
type Baris = { ref: string; section: string; name: string; unit: string; volume: number; harga_satuan: number }

const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 })
const num = (s: string) => {
  const t = s.trim()
  if (!t) return 0
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t)
  return Number.isFinite(n) ? n : 0
}

export default function TambahKurangClient(p: {
  projectId: string
  proyek: { nama: string; klien: string; lokasi: string }
  rekap: Rekap
  sumber: 'spk' | 'penawaran' | 'rab'
  spkNomor: string | null
  baris: Baris[]
  cco: CcoRow[]
  kop: Perusahaan
  namaUser: string
  penandatangan: { nama: string; jabatan: string }
  pemberi: { nama: string; jabatan: string }
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [buka, setBuka] = useState<string | null>(p.cco.find((c) => c.status === 'draft')?.id ?? null)
  const jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) =>
    start(async () => {
      const r = await fn()
      setMsg(r.ok ? (sukses || r.pesan ? { ok: true, t: r.pesan ?? sukses! } : null) : { ok: false, t: r.error ?? 'Gagal' })
      router.refresh()
    })
  const r = p.rekap
  const labelSumber = p.sumber === 'spk' ? `SPK ${p.spkNomor ?? ''}` : p.sumber === 'penawaran' ? 'penawaran terakhir' : 'harga jual RAB'

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Nilai kontrak awal" nilai={rp(r.awal)} catatan={`dari ${labelSumber}`} />
        <Kpi label="Pekerjaan tambah" nilai={`+ ${rp(r.tambah)}`} warna="text-emerald-700" catatan={`${r.pctTambah.toFixed(1)}% dari kontrak`} />
        <Kpi label="Pekerjaan kurang" nilai={`− ${rp(r.kurang)}`} warna="text-red-600" />
        <Kpi label="Nilai kontrak akhir" nilai={rp(r.akhir)} gelap catatan={`${r.pctUbah >= 0 ? '+' : ''}${r.pctUbah.toFixed(2)}% dari awal`} />
        <Kpi label="Menunggu persetujuan" nilai={rp(r.menunggu)} catatan="belum masuk nilai akhir" />
      </div>
      {r.lewatBatas && (
        <p className="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" /> Pekerjaan tambah sudah {r.pctTambah.toFixed(1)}% dari nilai kontrak (lazimnya maks. {BATAS_TAMBAH_PCT}%). Sebaiknya dibuat addendum kontrak tertulis dengan pemilik.
        </p>
      )}
      {p.sumber !== 'spk' && (
        <p className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-500 ring-1 ring-slate-200">
          Nilai kontrak awal sementara diambil dari {labelSumber}. Isi menu <b>SPK Kontrak</b> supaya nilai ini mengikuti kontrak yang ditandatangani klien.
        </p>
      )}
      {msg && <p className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.t}</p>}

      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">{p.cco.length} dokumen tambah kurang</p>
        <button disabled={pending} onClick={() => start(async () => { const x = await buatCco(p.projectId); if (x.ok && x.data) setBuka(x.data.id); else if (!x.ok) setMsg({ ok: false, t: x.error }); router.refresh() })} className={tombolGelap}>
          {pending ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Buat tambah kurang
        </button>
      </div>

      {p.cco.length === 0 && (
        <div className="glass rounded-[24px] p-8 text-center text-sm text-slate-500">
          Belum ada pekerjaan tambah kurang. Buat satu dokumen untuk setiap kejadian perubahan (mis. &ldquo;Klien minta tambah kanopi&rdquo;, &ldquo;Keramik dapur dibatalkan&rdquo;).
        </div>
      )}

      {[...p.cco].reverse().map((c) => (
        <KartuCco key={c.id} {...p} c={c} terbuka={buka === c.id} toggle={() => setBuka(buka === c.id ? null : c.id)} jalan={jalan} pending={pending} />
      ))}
    </div>
  )
}

function Kpi({ label, nilai, catatan, gelap, warna }: { label: string; nilai: string; catatan?: string; gelap?: boolean; warna?: string }) {
  return (
    <div className={`rounded-[22px] p-4 ${gelap ? 'bg-slate-900 text-white' : 'glass'}`}>
      <p className={`text-xs ${gelap ? 'text-white/60' : 'text-slate-500'}`}>{label}</p>
      <p className={`num-display mt-1 text-lg ${warna ?? (gelap ? 'text-white' : 'text-slate-900')}`}>{nilai}</p>
      {catatan && <p className={`mt-1 text-[11px] ${gelap ? 'text-white/50' : 'text-slate-400'}`}>{catatan}</p>}
    </div>
  )
}

type Jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) => void

function KartuCco(p: Parameters<typeof TambahKurangClient>[0] & { c: CcoRow; terbuka: boolean; toggle: () => void; jalan: Jalan; pending: boolean }) {
  const { c, jalan, pending, projectId } = p
  const n = nilaiCco(c.items)
  const kunci = c.status === 'disetujui'
  const st = STATUS_CCO[c.status] ?? STATUS_CCO.draft
  const [f, setF] = useState({ judul: c.judul, nomor: c.nomor, tanggal: c.tanggal, kategori: c.kategori, alasan: c.alasan ?? '', diminta_oleh: c.diminta_oleh ?? '', dampak_hari: String(c.dampak_hari ?? 0) })
  const [oleh, setOleh] = useState(p.pemberi.nama || p.namaUser)
  const [catatan, setCatatan] = useState('')

  const dokumen: DokumenPdf = useMemo(() => {
    const baris = (jenis: 'tambah' | 'kurang') =>
      c.items.filter((i) => i.jenis === jenis).map((i, k) => [String(k + 1), i.uraian + (i.sumber_harga === 'baru' ? ' (harga baru)' : ''), fmt(i.volume), i.satuan, rupiahPdf(i.harga_satuan), rupiahPdf(Math.round(i.volume * i.harga_satuan))])
    const kolom = [{ judul: 'No', lebar: 9 }, { judul: 'Uraian pekerjaan' }, { judul: 'Volume', kanan: true, lebar: 20 }, { judul: 'Sat', lebar: 14 }, { judul: 'Harga satuan', kanan: true, lebar: 30 }, { judul: 'Jumlah', kanan: true, lebar: 32 }]
    return {
      jenis: 'Berita Acara Pekerjaan Tambah Kurang',
      nomor: c.nomor,
      tanggal: c.tanggal,
      status: st.label,
      perusahaan: p.kop,
      kepada: { judul: 'Pemilik pekerjaan', baris: [p.pemberi.nama || p.proyek.klien, p.proyek.nama, p.proyek.lokasi].filter(Boolean) },
      info: [['Proyek', p.proyek.nama], ['Penyebab', KATEGORI_CCO[c.kategori] ?? c.kategori], ['Diminta oleh', c.diminta_oleh || '-'], ['Tambahan waktu', `${c.dampak_hari || 0} hari`]],
      paragrafAwal: [
        `Pada tanggal ${tanggalPdf(c.tanggal)} telah disepakati perubahan pekerjaan "${c.judul}" pada proyek ${p.proyek.nama}${p.spkNomor ? ` (SPK ${p.spkNomor})` : ''}.`,
        c.alasan ? `Justifikasi: ${c.alasan}` : '',
      ].filter(Boolean),
      tabel: [
        { judul: 'A. Pekerjaan tambah', kolom, baris: baris('tambah'), kosong: 'Tidak ada pekerjaan tambah' },
        { judul: 'B. Pekerjaan kurang', kolom, baris: baris('kurang'), kosong: 'Tidak ada pekerjaan kurang' },
      ],
      ringkasan: [
        { label: 'Nilai kontrak sebelum perubahan ini', nilai: rupiahPdf(p.rekap.akhir - (c.status === 'disetujui' ? n.selisih : 0)) },
        { label: 'Jumlah pekerjaan tambah (A)', nilai: rupiahPdf(n.tambah) },
        { label: 'Jumlah pekerjaan kurang (B)', nilai: rupiahPdf(n.kurang) },
        { label: 'Selisih (A − B)', nilai: rupiahPdf(n.selisih) },
        { label: 'Nilai kontrak setelah perubahan', nilai: rupiahPdf(p.rekap.akhir + (c.status === 'disetujui' ? 0 : n.selisih)), utama: true },
      ],
      paragrafAkhir: [
        `Terbilang selisih: ${terbilangRupiah(n.selisih)}${n.selisih < 0 ? ' (berkurang)' : ''}.`,
        'Harga satuan pekerjaan yang sudah ada di kontrak mengikuti harga satuan kontrak; harga satuan pekerjaan baru sesuai kesepakatan para pihak. Berita acara ini menjadi bagian yang tidak terpisahkan dari kontrak/SPK.',
      ],
      ttd: [
        { judul: 'Pemilik pekerjaan,', nama: c.diputus_oleh || p.pemberi.nama || '(..................)', jabatan: p.pemberi.jabatan },
        { judul: 'Pelaksana,', nama: p.penandatangan.nama || p.kop.nama, jabatan: p.penandatangan.jabatan || undefined },
      ],
      namaFile: `Tambah-Kurang-${c.nomor.replace(/\//g, '-')}.pdf`,
    }
  }, [c, n, p.kop, p.pemberi, p.proyek, p.rekap.akhir, p.spkNomor, p.penandatangan, st.label])

  return (
    <div className="glass overflow-hidden rounded-[24px]">
      <button onClick={p.toggle} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition ${p.terbuka ? '' : '-rotate-90'}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{c.judul}</p>
          <p className="text-xs text-slate-500">{c.nomor} · {KATEGORI_CCO[c.kategori] ?? c.kategori} · {c.items.length} item</p>
        </div>
        <div className="text-right text-xs">
          <p className="text-emerald-700">+ {rp(n.tambah)}</p>
          <p className="text-red-600">− {rp(n.kurang)}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${st.warna}`}>{st.label}</span>
      </button>
      {p.terbuka && (
        <div className="space-y-4 border-t border-slate-900/5 bg-white/40 p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <label className="md:col-span-2"><span className="text-xs text-slate-500">Judul perubahan</span><input disabled={kunci} value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} className={`${inputDasar} mt-1`} /></label>
            <label><span className="text-xs text-slate-500">Nomor</span><input disabled={kunci} value={f.nomor} onChange={(e) => setF({ ...f, nomor: e.target.value })} className={`${inputDasar} mt-1`} /></label>
            <label><span className="text-xs text-slate-500">Tanggal</span><input type="date" disabled={kunci} value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} className={`${inputDasar} mt-1`} /></label>
            <label><span className="text-xs text-slate-500">Penyebab</span>
              <select disabled={kunci} value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value })} className={`${inputDasar} mt-1`}>
                {Object.entries(KATEGORI_CCO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label><span className="text-xs text-slate-500">Diminta oleh</span><input disabled={kunci} value={f.diminta_oleh} onChange={(e) => setF({ ...f, diminta_oleh: e.target.value })} placeholder="mis. Pak Budi (pemilik)" className={`${inputDasar} mt-1`} /></label>
            <label><span className="text-xs text-slate-500">Tambahan waktu (hari)</span><input disabled={kunci} inputMode="numeric" value={f.dampak_hari} onChange={(e) => setF({ ...f, dampak_hari: e.target.value })} className={`${inputDasar} mt-1`} /></label>
            <div className="flex items-end">
              {!kunci && (
                <button disabled={pending} onClick={() => jalan(() => simpanCco(projectId, c.id, { ...f, alasan: f.alasan || null, diminta_oleh: f.diminta_oleh || null, dampak_hari: Math.round(num(f.dampak_hari)) }), 'Tersimpan.')} className={tombolTerang}>
                  <Check size={14} /> Simpan kepala
                </button>
              )}
            </div>
            <label className="md:col-span-4"><span className="text-xs text-slate-500">Justifikasi teknis / alasan perubahan</span><textarea disabled={kunci} rows={2} value={f.alasan} onChange={(e) => setF({ ...f, alasan: e.target.value })} placeholder="Kenapa pekerjaan ini berubah, siapa yang meminta, kondisi lapangan apa yang ditemukan" className={`${inputDasar} mt-1`} /></label>
          </div>

          <TabelItem {...p} jenis="tambah" />
          <TabelItem {...p} jenis="kurang" />

          <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-white p-3 ring-1 ring-slate-900/5">
            <div className="text-sm">
              <p className="text-slate-500">Selisih perubahan ini</p>
              <p className={`num-display text-xl ${n.selisih >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{n.selisih >= 0 ? '+' : '−'} {rp(Math.abs(n.selisih))}</p>
              {c.diputus_oleh && <p className="text-xs text-slate-500">{c.status === 'disetujui' ? 'Disetujui' : 'Diputus'} oleh {c.diputus_oleh} · {c.diputus_at ? new Date(c.diputus_at).toLocaleString('id-ID') : ''}{c.catatan_putusan ? ` — ${c.catatan_putusan}` : ''}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <UnduhPdf dokumen={dokumen} label="PDF berita acara" disabled={!c.items.length} />
              {(c.status === 'draft' || c.status === 'ditolak') && (
                <>
                  <button disabled={pending} onClick={() => { if (confirm('Hapus dokumen tambah kurang ini?')) jalan(() => hapusCco(projectId, c.id)) }} className={tombolTerang}><Trash2 size={14} /> Hapus</button>
                  <button disabled={pending} onClick={() => jalan(() => ubahStatusCco(projectId, c.id, 'diajukan', p.namaUser, null), 'Diajukan ke pemilik untuk disetujui.')} className={tombolGelap}><Send size={14} /> Ajukan persetujuan</button>
                </>
              )}
              {c.status === 'diajukan' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input value={oleh} onChange={(e) => setOleh(e.target.value)} placeholder="Nama yang memutuskan" className="w-44 rounded-xl border border-slate-900/10 bg-white px-3 py-1.5 text-sm" />
                  <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan (opsional)" className="w-44 rounded-xl border border-slate-900/10 bg-white px-3 py-1.5 text-sm" />
                  <button disabled={pending} onClick={() => jalan(() => ubahStatusCco(projectId, c.id, 'ditolak', oleh, catatan || null), 'Ditolak.')} className={tombolTerang}><X size={14} /> Tolak</button>
                  <button disabled={pending} onClick={() => jalan(() => ubahStatusCco(projectId, c.id, 'disetujui', oleh, catatan || null), 'Disetujui — nilai kontrak akhir diperbarui.')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"><Check size={14} /> Setujui</button>
                </div>
              )}
              {c.status !== 'draft' && (
                <button disabled={pending} onClick={() => { if (confirm('Kembalikan ke draf? Persetujuan dibatalkan dan nilai kontrak akhir dihitung ulang.')) jalan(() => ubahStatusCco(projectId, c.id, 'draft', p.namaUser, 'dikembalikan ke draf')) }} className={tombolTerang}><RotateCcw size={14} /> Ke draf</button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function TabelItem(p: Parameters<typeof KartuCco>[0] & { jenis: 'tambah' | 'kurang' }) {
  const { c, jenis, jalan, pending, projectId } = p
  const kunci = c.status === 'disetujui'
  const items = c.items.filter((i) => i.jenis === jenis)
  const total = items.reduce((s, i) => s + Math.round(i.volume * i.harga_satuan), 0)
  const kosong = { ref: '', uraian: '', satuan: 'm2', volume: '', harga: '', sumber: 'kontrak' as 'kontrak' | 'baru', catatan: '' }
  const [f, setF] = useState<typeof kosong | null>(null)
  const [cari, setCari] = useState('')
  const saran = useMemo(() => {
    const q = cari.trim().toLowerCase()
    if (!q) return []
    return p.baris.filter((b) => `${b.section} ${b.name}`.toLowerCase().includes(q)).slice(0, 8)
  }, [cari, p.baris])
  const tambah = jenis === 'tambah'

  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5">
      <div className={`flex items-center justify-between px-4 py-2 text-sm font-semibold ${tambah ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
        <span className="flex items-center gap-1.5">{tambah ? <Plus size={15} /> : <Minus size={15} />} Pekerjaan {jenis}</span>
        <span>{rp(total)}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs text-slate-400"><tr><th className="px-4 py-2">Uraian</th><th className="px-2 text-right">Volume</th><th className="px-2">Sat</th><th className="px-2 text-right">Harga satuan</th><th className="px-2 text-right">Jumlah</th><th className="w-8" /></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-t border-slate-100">
                <td className="px-4 py-2">{i.uraian}<span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] ${i.sumber_harga === 'baru' ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500'}`}>{i.sumber_harga === 'baru' ? 'harga baru' : 'harga kontrak'}</span>{i.catatan && <span className="block text-[11px] text-slate-400">{i.catatan}</span>}</td>
                <td className="px-2 text-right">{fmt(i.volume)}</td>
                <td className="px-2">{i.satuan}</td>
                <td className="px-2 text-right">{rp(i.harga_satuan)}</td>
                <td className="px-2 text-right font-medium">{rp(Math.round(i.volume * i.harga_satuan))}</td>
                <td className="px-2">{!kunci && <button disabled={pending} onClick={() => jalan(() => hapusItemCco(projectId, i.id, c.id))} className="text-slate-300 hover:text-red-500"><Trash2 size={14} /></button>}</td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={6} className="px-4 py-3 text-xs text-slate-400">Belum ada.</td></tr>}
          </tbody>
        </table>
      </div>
      {!kunci && (
        <div className="border-t border-slate-100 p-3">
          {!f ? (
            <button onClick={() => setF(kosong)} className="text-xs font-semibold text-brand-600 hover:underline">+ Tambah item pekerjaan {jenis}</button>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari pekerjaan di kontrak/RAB (harga kontrak otomatis)… atau isi manual di bawah untuk pekerjaan baru" className={inputDasar} />
                {saran.length > 0 && (
                  <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-900/10">
                    {saran.map((b) => (
                      <button key={b.ref} onClick={() => { setF({ ...kosong, ref: b.ref, uraian: b.name, satuan: b.unit, harga: String(b.harga_satuan), sumber: 'kontrak' }); setCari('') }} className="block w-full px-3 py-2 text-left text-xs hover:bg-slate-50">
                        <span className="font-medium text-slate-800">{b.name}</span> <span className="text-slate-400">· {b.section} · vol kontrak {fmt(b.volume)} {b.unit} · {rp(b.harga_satuan)}/{b.unit}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_90px_70px_130px_130px]">
                <input value={f.uraian} onChange={(e) => setF({ ...f, uraian: e.target.value, ref: f.ref && e.target.value !== f.uraian ? f.ref : f.ref })} placeholder="Uraian pekerjaan" className={inputDasar} />
                <input value={f.volume} onChange={(e) => setF({ ...f, volume: e.target.value })} placeholder="Volume" inputMode="decimal" className={inputDasar} />
                <input value={f.satuan} onChange={(e) => setF({ ...f, satuan: e.target.value })} placeholder="Sat" className={inputDasar} />
                <input value={f.harga} onChange={(e) => setF({ ...f, harga: e.target.value, sumber: f.ref ? f.sumber : 'baru' })} placeholder="Harga satuan" inputMode="decimal" className={inputDasar} />
                <select value={f.sumber} onChange={(e) => setF({ ...f, sumber: e.target.value as 'kontrak' | 'baru' })} className={inputDasar}>
                  <option value="kontrak">Harga kontrak</option>
                  <option value="baru">Harga baru (nego)</option>
                </select>
              </div>
              <input value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} placeholder="Catatan (lokasi, gambar revisi, dsb.)" className={inputDasar} />
              <div className="flex gap-2">
                <button
                  disabled={pending}
                  onClick={() =>
                    jalan(async () => {
                      const r = await simpanItemCco(projectId, { cco_id: c.id, jenis, rab_item_id: f.ref || null, uraian: f.uraian, satuan: f.satuan || 'ls', volume: num(f.volume), harga_satuan: Math.round(num(f.harga)), sumber_harga: f.sumber, catatan: f.catatan || null })
                      if (r.ok) setF(null)
                      return r
                    })
                  }
                  className={tombolGelap}
                >
                  <Check size={14} /> Simpan item
                </button>
                <button onClick={() => setF(null)} className={tombolTerang}>Batal</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
