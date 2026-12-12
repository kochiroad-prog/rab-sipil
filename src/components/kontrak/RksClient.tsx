'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, BookOpenCheck, Check, FileText, History, Loader2, Pencil, Plus, RotateCcw, Send, Sparkles, Trash2, X } from 'lucide-react'
import { inputDasar, tombolGelap, tombolTerang } from '@/components/harga/ui'
import UnduhPdf from '@/components/pdf/UnduhPdf'
import { BAB_RKS, type BabRks, type PasalRks } from '@/lib/rks-dokumen'
import type { DokumenPdf, Perusahaan } from '@/lib/pdf-gostruc'
import { geserPasal, hapusPasal, isiTemplat, simpanPasal, statusRksDok, terapkanPasal } from '@/app/(dashboard)/projects/[id]/rks/actions'

type Pasal = { id: string; bab: BabRks; urut: number; judul: string; isi: string; diubah_oleh: string | null; updated_at: string }
type Log = { id: string; versi: number | null; aksi: string; judul: string | null; isi_lama: string | null; isi_baru: string | null; alasan: string | null; oleh: string | null; created_at: string }
type Kepala = { versi: number; status: 'draft' | 'diajukan' | 'disetujui'; disetujui_oleh: string | null; disetujui_at: string | null; catatan: string | null } | null

const ROMAWI = ['I', 'II', 'III', 'IV']
const LABEL_AKSI: Record<string, string> = { tambah: 'Tambah', ubah: 'Ubah', hapus: 'Hapus', susun_ulang: 'Susun ulang', ajukan: 'Ajukan', setujui: 'Disetujui', tolak: 'Dikembalikan', buka: 'Dibuka ulang' }

export default function RksClient(p: { projectId: string; proyek: { nama: string; klien: string; lokasi: string }; rks: Kepala; pasal: Pasal[]; log: Log[]; kop: Perusahaan; namaUser: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [bab, setBab] = useState<BabRks>('umum')
  const [lihatLog, setLihatLog] = useState(false)
  const [usul, setUsul] = useState<{ pasal: PasalRks[]; bab: BabRks | null; model: string } | null>(null)
  const [aiSibuk, setAiSibuk] = useState(false)
  const [instruksi, setInstruksi] = useState('')
  const [nama, setNama] = useState(p.namaUser)
  const [catatan, setCatatan] = useState('')
  const jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) =>
    start(async () => {
      const r = await fn()
      setMsg(r.ok ? (sukses || r.pesan ? { ok: true, t: r.pesan ?? sukses! } : null) : { ok: false, t: r.error ?? 'Gagal' })
      router.refresh()
    })
  const status = p.rks?.status ?? 'draft'
  const perBab = (b: BabRks) => p.pasal.filter((x) => x.bab === b).sort((a, c) => a.urut - c.urut)

  async function susunAi(babPilih: BabRks | null) {
    setAiSibuk(true)
    setMsg(null)
    try {
      const r = await fetch('/api/ai/rks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId: p.projectId, mode: 'susun', bab: babPilih, instruksi }) })
      const j = await r.json().catch(() => ({ error: `Server ${r.status}` }))
      if (!r.ok) throw new Error(j.error)
      setUsul({ pasal: j.pasal, bab: babPilih, model: j.model })
    } catch (e) {
      setMsg({ ok: false, t: e instanceof Error ? e.message : 'AI gagal' })
    } finally {
      setAiSibuk(false)
    }
  }

  const dokumen: DokumenPdf = useMemo(() => {
    let nomor = 0
    return {
      jenis: 'Rencana Kerja dan Syarat-syarat (RKS)',
      nomor: `RKS v${p.rks?.versi ?? 0}`,
      tanggal: (p.rks?.disetujui_at ?? new Date().toISOString()).slice(0, 10),
      status: status === 'disetujui' ? `Disetujui ${p.rks?.disetujui_oleh ?? ''}` : status === 'diajukan' ? 'Menunggu persetujuan' : 'Draf',
      perusahaan: p.kop,
      kepada: { judul: 'Proyek', baris: [p.proyek.nama, p.proyek.lokasi, p.proyek.klien && `Pemilik: ${p.proyek.klien}`].filter(Boolean) as string[] },
      paragrafAwal: ['Dokumen ini merupakan bagian yang tidak terpisahkan dari SPK/kontrak dan gambar kerja.'],
      tabel: BAB_RKS.filter((b) => perBab(b.kunci).length).map((b) => ({
        judul: b.judul,
        kolom: [{ judul: 'Pasal', lebar: 16 }, { judul: 'Ketentuan' }],
        baris: perBab(b.kunci).map((x) => [`${++nomor}`, `${x.judul}\n${x.isi}`]),
      })),
      ttd: status === 'disetujui' ? [{ judul: 'Disetujui,', nama: p.rks?.disetujui_oleh ?? '' }, { judul: 'Disusun,', nama: p.kop.nama }] : [{ judul: 'Disusun,', nama: p.kop.nama }],
      namaFile: `RKS-${p.proyek.nama.replace(/[^\w]+/g, '-')}-v${p.rks?.versi ?? 0}.pdf`,
    }
  }, [p.pasal, p.rks, p.kop, p.proyek, status]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-4">
        <div className="flex items-center gap-3">
          <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${status === 'disetujui' ? 'bg-emerald-500 text-white' : status === 'diajukan' ? 'bg-amber-400 text-amber-950' : 'bg-slate-200 text-slate-600'}`}>
            <BookOpenCheck size={20} />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {status === 'disetujui' ? `Versi ${p.rks?.versi} disetujui` : status === 'diajukan' ? 'Menunggu persetujuan' : p.rks?.versi ? `Draf perubahan dari versi ${p.rks.versi}` : 'Draf — belum pernah disetujui'}
            </p>
            <p className="text-xs text-slate-500">
              {p.pasal.length} pasal{p.rks?.disetujui_oleh ? ` · terakhir disetujui ${p.rks.disetujui_oleh}${p.rks.disetujui_at ? `, ${new Date(p.rks.disetujui_at).toLocaleString('id-ID')}` : ''}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setLihatLog(!lihatLog)} className={tombolTerang}><History size={14} /> Riwayat ({p.log.length})</button>
          <UnduhPdf dokumen={dokumen} label="PDF RKS" disabled={!p.pasal.length} />
          {status === 'draft' && p.pasal.length > 0 && <button disabled={pending} onClick={() => jalan(() => statusRksDok(p.projectId, 'ajukan', p.namaUser, null), 'Diajukan untuk persetujuan.')} className={tombolGelap}><Send size={14} /> Ajukan persetujuan</button>}
        </div>
      </div>

      {status === 'diajukan' && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
          <span className="text-sm font-medium text-amber-900">Persetujuan RKS:</span>
          <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama yang menyetujui (PM / pemilik)" className="w-56 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-sm" />
          <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan (opsional)" className="w-56 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-sm" />
          <button disabled={pending} onClick={() => jalan(() => statusRksDok(p.projectId, 'tolak', nama, catatan || null), 'Dikembalikan ke draf.')} className={tombolTerang}><RotateCcw size={14} /> Kembalikan</button>
          <button disabled={pending} onClick={() => jalan(() => statusRksDok(p.projectId, 'setujui', nama, catatan || null), 'RKS disetujui — versi baru tercatat.')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white"><Check size={14} /> Setujui</button>
        </div>
      )}
      {status === 'disetujui' && <p className="rounded-2xl bg-emerald-50 p-3 text-xs text-emerald-800 ring-1 ring-emerald-200">Mengubah pasal apa pun akan membuka draf perubahan dan perlu disetujui ulang. Semua perubahan tercatat di Riwayat.</p>}
      {msg && <p className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.t}</p>}

      {lihatLog && <PanelLog log={p.log} />}

      <div className="glass rounded-[24px] p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-700"><Sparkles size={15} /> Asisten AI RKS</p>
        <p className="text-xs text-slate-500">AI membaca daftar pekerjaan RAB dan merk/spesifikasi material proyek ini, lalu menyusun pasal yang bisa diperiksa di lapangan. Hasil selalu ditampilkan dulu sebelum dimasukkan.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input value={instruksi} onChange={(e) => setInstruksi(e.target.value)} placeholder="Instruksi opsional, mis. 'beton K-300, keramik 60x60 granit, masa pemeliharaan 6 bulan'" className={`${inputDasar} min-w-[260px] flex-1`} />
          <button disabled={aiSibuk} onClick={() => susunAi(null)} className={tombolGelap}>{aiSibuk ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {aiSibuk ? 'Menyusun… (±1 menit)' : 'Susun seluruh RKS'}</button>
          <button disabled={aiSibuk} onClick={() => susunAi(bab)} className={tombolTerang}><Sparkles size={14} /> Susun bab ini saja</button>
          {!p.pasal.length && <button disabled={pending} onClick={() => jalan(() => isiTemplat(p.projectId))} className={tombolTerang}><FileText size={14} /> Pakai templat standar</button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-full bg-slate-900/5 p-1 text-xs font-semibold">
        {BAB_RKS.map((b, i) => (
          <button key={b.kunci} onClick={() => setBab(b.kunci)} className={`rounded-full px-3 py-1.5 ${bab === b.kunci ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>
            Bab {ROMAWI[i]} · {b.judul.split('— ')[1]} ({perBab(b.kunci).length})
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">{BAB_RKS.find((b) => b.kunci === bab)?.ket}</p>

      <div className="space-y-3">
        {perBab(bab).map((x, i, arr) => (
          <KartuPasal key={x.id + x.updated_at} projectId={p.projectId} x={x} nomor={p.pasal.filter((y) => BAB_RKS.findIndex((b) => b.kunci === y.bab) < BAB_RKS.findIndex((b) => b.kunci === bab)).length + i + 1} awal={i === 0} akhir={i === arr.length - 1} jalan={jalan} pending={pending} />
        ))}
        {!perBab(bab).length && <div className="glass rounded-[24px] p-6 text-center text-sm text-slate-500">Belum ada pasal di bab ini.</div>}
        <TambahPasal projectId={p.projectId} bab={bab} jalan={jalan} pending={pending} />
      </div>

      {usul && (
        <UsulanAi
          usul={usul}
          onClose={() => setUsul(null)}
          adaIsi={usul.bab ? perBab(usul.bab).length > 0 : p.pasal.length > 0}
          onMasukkan={(pasal, mode) => {
            setUsul(null)
            jalan(() => terapkanPasal(p.projectId, pasal, mode, `AI (${usul.model})${instruksi ? `: ${instruksi}` : ''}`, usul.bab))
          }}
        />
      )}
    </div>
  )
}

type Jalan = (fn: () => Promise<{ ok: boolean; error?: string; pesan?: string }>, sukses?: string) => void

function KartuPasal({ projectId, x, nomor, awal, akhir, jalan, pending }: { projectId: string; x: Pasal; nomor: number; awal: boolean; akhir: boolean; jalan: Jalan; pending: boolean }) {
  const [edit, setEdit] = useState(false)
  const [f, setF] = useState({ judul: x.judul, isi: x.isi, alasan: '' })
  const [ai, setAi] = useState<{ instruksi: string; sibuk: boolean; hasil: { judul: string; isi: string; ringkasan: string } | null; err: string | null } | null>(null)

  async function mintaAi() {
    if (!ai?.instruksi.trim()) return
    setAi({ ...ai, sibuk: true, err: null })
    try {
      const r = await fetch('/api/ai/rks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, mode: 'ubah', pasal: { bab: x.bab, judul: x.judul, isi: x.isi }, instruksi: ai.instruksi }) })
      const j = await r.json().catch(() => ({ error: `Server ${r.status}` }))
      if (!r.ok) throw new Error(j.error)
      setAi({ ...ai, sibuk: false, hasil: j })
    } catch (e) {
      setAi({ ...ai, sibuk: false, err: e instanceof Error ? e.message : 'AI gagal' })
    }
  }

  return (
    <div className="glass rounded-[22px] p-4">
      {!edit ? (
        <>
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-slate-900">Pasal {nomor}. {x.judul}</p>
            <div className="flex shrink-0 items-center gap-1 text-slate-400">
              <button disabled={awal || pending} onClick={() => jalan(() => geserPasal(projectId, x.id, -1))} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ArrowUp size={14} /></button>
              <button disabled={akhir || pending} onClick={() => jalan(() => geserPasal(projectId, x.id, 1))} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ArrowDown size={14} /></button>
              <button onClick={() => setAi({ instruksi: '', sibuk: false, hasil: null, err: null })} className="rounded p-1 text-brand-500 hover:bg-brand-50" title="Ubah dengan AI"><Sparkles size={14} /></button>
              <button onClick={() => setEdit(true)} className="rounded p-1 hover:bg-slate-100" title="Edit"><Pencil size={14} /></button>
              <button disabled={pending} onClick={() => { const a = prompt(`Hapus pasal "${x.judul}"? Tulis alasannya:`); if (a !== null) jalan(() => hapusPasal(projectId, x.id, a || null)) }} className="rounded p-1 hover:bg-red-50 hover:text-red-500" title="Hapus"><Trash2 size={14} /></button>
            </div>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{x.isi}</p>
          <p className="mt-2 text-[11px] text-slate-400">diubah {x.diubah_oleh ?? '-'} · {new Date(x.updated_at).toLocaleString('id-ID')}</p>
        </>
      ) : (
        <div className="space-y-2">
          <input value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} className={inputDasar} />
          <textarea rows={Math.min(18, Math.max(5, f.isi.split('\n').length + 2))} value={f.isi} onChange={(e) => setF({ ...f, isi: e.target.value })} className={inputDasar} />
          <input value={f.alasan} onChange={(e) => setF({ ...f, alasan: e.target.value })} placeholder="Alasan perubahan (tercatat di riwayat)" className={inputDasar} />
          <div className="flex gap-2">
            <button disabled={pending} onClick={() => jalan(async () => { const r = await simpanPasal(projectId, { id: x.id, bab: x.bab, judul: f.judul, isi: f.isi, alasan: f.alasan || null }); if (r.ok) setEdit(false); return r }, 'Pasal disimpan.')} className={tombolGelap}><Check size={14} /> Simpan</button>
            <button onClick={() => { setEdit(false); setF({ judul: x.judul, isi: x.isi, alasan: '' }) }} className={tombolTerang}>Batal</button>
          </div>
        </div>
      )}
      {ai && (
        <div className="mt-3 rounded-2xl bg-brand-50/60 p-3 ring-1 ring-brand-200">
          <div className="flex gap-2">
            <input autoFocus value={ai.instruksi} onChange={(e) => setAi({ ...ai, instruksi: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && mintaAi()} placeholder="Minta AI, mis. 'tambahkan uji slump 10±2 cm dan benda uji kubus'" className={inputDasar} />
            <button disabled={ai.sibuk} onClick={mintaAi} className={tombolGelap}>{ai.sibuk ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}</button>
            <button onClick={() => setAi(null)} className={tombolTerang}><X size={14} /></button>
          </div>
          {ai.err && <p className="mt-2 text-xs text-red-600">{ai.err}</p>}
          {ai.hasil && (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="rounded-xl bg-white p-3 text-xs"><p className="mb-1 font-semibold text-slate-400">SEBELUM</p><p className="font-semibold">{x.judul}</p><p className="whitespace-pre-wrap text-slate-600">{x.isi}</p></div>
              <div className="rounded-xl bg-white p-3 text-xs ring-2 ring-emerald-300"><p className="mb-1 font-semibold text-emerald-600">USULAN AI</p><p className="font-semibold">{ai.hasil.judul}</p><p className="whitespace-pre-wrap text-slate-700">{ai.hasil.isi}</p></div>
              {ai.hasil.ringkasan && <p className="text-xs text-slate-500 md:col-span-2">Perubahan: {ai.hasil.ringkasan}</p>}
              <div className="flex gap-2 md:col-span-2">
                <button disabled={pending} onClick={() => jalan(async () => { const r = await simpanPasal(projectId, { id: x.id, bab: x.bab, judul: ai.hasil!.judul, isi: ai.hasil!.isi, alasan: `AI: ${ai.instruksi}${ai.hasil!.ringkasan ? ` — ${ai.hasil!.ringkasan}` : ''}` }); if (r.ok) setAi(null); return r }, 'Usulan AI diterapkan & tercatat.')} className={tombolGelap}><Check size={14} /> Terapkan</button>
                <button onClick={() => { setF({ judul: ai.hasil!.judul, isi: ai.hasil!.isi, alasan: `AI: ${ai.instruksi} (disunting)` }); setEdit(true); setAi(null) }} className={tombolTerang}><Pencil size={14} /> Sunting dulu</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TambahPasal({ projectId, bab, jalan, pending }: { projectId: string; bab: BabRks; jalan: Jalan; pending: boolean }) {
  const [f, setF] = useState<{ judul: string; isi: string } | null>(null)
  if (!f) return <button onClick={() => setF({ judul: '', isi: '' })} className={tombolTerang}><Plus size={14} /> Tambah pasal</button>
  return (
    <div className="glass space-y-2 rounded-[22px] p-4">
      <input value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} placeholder="Judul pasal" className={inputDasar} />
      <textarea rows={5} value={f.isi} onChange={(e) => setF({ ...f, isi: e.target.value })} placeholder="Isi ketentuan" className={inputDasar} />
      <div className="flex gap-2">
        <button disabled={pending} onClick={() => jalan(async () => { const r = await simpanPasal(projectId, { bab, ...f }); if (r.ok) setF(null); return r })} className={tombolGelap}><Check size={14} /> Simpan</button>
        <button onClick={() => setF(null)} className={tombolTerang}>Batal</button>
      </div>
    </div>
  )
}

function UsulanAi({ usul, onClose, onMasukkan, adaIsi }: { usul: { pasal: PasalRks[]; bab: BabRks | null; model: string }; onClose: () => void; onMasukkan: (p: PasalRks[], mode: 'tambah' | 'ganti') => void; adaIsi: boolean }) {
  const [pilih, setPilih] = useState<Set<number>>(new Set(usul.pasal.map((_, i) => i)))
  const [mode, setMode] = useState<'tambah' | 'ganti'>(adaIsi ? 'tambah' : 'ganti')
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] bg-[#f7f6f2] shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between bg-white px-5 py-4">
          <div><p className="text-lg font-semibold">Usulan AI — {usul.pasal.length} pasal</p><p className="text-xs text-slate-400">{usul.model}</p></div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-5">
          {usul.pasal.map((x, i) => (
            <label key={i} className={`block cursor-pointer rounded-2xl bg-white p-3 ring-1 ${pilih.has(i) ? 'ring-brand-400' : 'ring-slate-900/5 opacity-60'}`}>
              <div className="flex items-start gap-2">
                <input type="checkbox" checked={pilih.has(i)} onChange={(e) => setPilih((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n })} className="mt-1" />
                <div><p className="text-sm font-semibold">[{x.bab}] {x.judul}</p><p className="whitespace-pre-wrap text-xs text-slate-600">{x.isi}</p></div>
              </div>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-white px-5 py-3">
          <div className="flex gap-1 rounded-full bg-slate-900/5 p-1 text-xs font-semibold">
            {([['tambah', 'Tambahkan'], ['ganti', usul.bab ? 'Ganti isi bab ini' : 'Ganti seluruh RKS']] as const).map(([v, t]) => (
              <button key={v} onClick={() => setMode(v)} className={`rounded-full px-3 py-1.5 ${mode === v ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>{t}</button>
            ))}
          </div>
          <button disabled={!pilih.size} onClick={() => onMasukkan(usul.pasal.filter((_, i) => pilih.has(i)), mode)} className={tombolGelap}><Check size={14} /> Masukkan {pilih.size} pasal</button>
        </div>
      </div>
    </div>
  )
}

function PanelLog({ log }: { log: Log[] }) {
  const [buka, setBuka] = useState<string | null>(null)
  return (
    <div className="glass max-h-[480px] overflow-y-auto rounded-[24px] p-4">
      <p className="mb-2 text-sm font-semibold text-slate-800">Riwayat perubahan RKS</p>
      {!log.length && <p className="text-xs text-slate-500">Belum ada.</p>}
      {log.map((l) => (
        <div key={l.id} className="border-t border-slate-900/5 py-2 text-xs">
          <button onClick={() => setBuka(buka === l.id ? null : l.id)} className="flex w-full items-start gap-2 text-left">
            <span className="w-32 shrink-0 text-slate-400">{new Date(l.created_at).toLocaleString('id-ID')}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">{LABEL_AKSI[l.aksi] ?? l.aksi}</span>
            <span className="flex-1 text-slate-700">{l.judul}{l.alasan ? <span className="text-slate-400"> — {l.alasan}</span> : null}</span>
            <span className="text-slate-400">{l.oleh} · v{l.versi ?? 0}</span>
          </button>
          {buka === l.id && (l.isi_lama || l.isi_baru) && (
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              <pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-sans text-red-900">{l.isi_lama || '(kosong)'}</pre>
              <pre className="whitespace-pre-wrap rounded-lg bg-emerald-50 p-2 font-sans text-emerald-900">{l.isi_baru || '(dihapus)'}</pre>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
