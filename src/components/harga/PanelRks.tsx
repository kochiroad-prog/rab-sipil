'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, ClipboardCheck, History, Loader2 } from 'lucide-react'
import type { StatusRks } from '@/lib/rks'
import { batalkanRks, setujuiRks } from '@/app/(dashboard)/projects/[id]/harga/actions'

export type LogHarga = { id: string; dibuat_at: string; oleh: string | null; jenis: string; uraian: string; alasan: string | null }

const waktu = (s: string) =>
  new Date(s).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })

const LABEL_JENIS: Record<string, string> = { koreksi: 'Koreksi', harga: 'Harga', spek: 'Spesifikasi', rks: 'Cek HPP' }

export default function PanelRks({ projectId, rks, log, namaAwal }: { projectId: string; rks: StatusRks; log: LogHarga[]; namaAwal: string }) {
  const router = useRouter()
  const [pending, mulai] = useTransition()
  const [form, setForm] = useState(false)
  const [oleh, setOleh] = useState(namaAwal)
  const [catatan, setCatatan] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [semuaLog, setSemuaLog] = useState(false)

  const sejak = rks.status === 'belum' ? null : rks.pada
  const logSejak = sejak ? log.filter((l) => l.dibuat_at > sejak && l.jenis !== 'rks') : log.filter((l) => l.jenis !== 'rks')
  const tampilLog = semuaLog ? log : log.slice(0, 6)

  const setujui = () =>
    mulai(async () => {
      setErr(null)
      const r = await setujuiRks(projectId, { oleh, catatan })
      if (!r.ok) return setErr(r.error)
      setForm(false)
      setCatatan('')
      router.refresh()
    })
  const batal = () =>
    mulai(async () => {
      const r = await batalkanRks(projectId, 'dibuka ulang untuk direvisi')
      if (!r.ok) return setErr(r.error)
      router.refresh()
    })

  const gaya =
    rks.status === 'disetujui'
      ? { kotak: 'bg-emerald-50 ring-emerald-200', ikon: <CheckCircle2 className="text-emerald-600" size={22} />, judul: 'HPP sudah dicek PM — penawaran boleh dicetak' }
      : rks.status === 'berubah'
        ? { kotak: 'bg-amber-50 ring-amber-300', ikon: <AlertTriangle className="text-amber-600" size={22} />, judul: 'Ada perubahan sejak HPP dicek — PM perlu cek ulang' }
        : { kotak: 'bg-slate-50 ring-slate-200', ikon: <ClipboardCheck className="text-slate-500" size={22} />, judul: 'HPP belum dicek PM — penawaran belum bisa dicetak' }

  return (
    <section className={`rounded-[28px] p-5 ring-1 ${gaya.kotak}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {gaya.ikon}
          <div>
            <p className="font-semibold text-slate-900">{gaya.judul}</p>
            <p className="mt-0.5 max-w-2xl text-sm text-slate-600">
              Alur: estimator mengoreksi kebutuhan &amp; spesifikasi di <b>Rincian material</b> di bawah → PM mengecek seluruh kebutuhan &amp; HPP lalu
              menyetujui → baru surat penawaran bisa dicetak/PDF. Markup &amp; diskon tetap boleh diubah sesudahnya tanpa membatalkan persetujuan ini. (Dokumen syarat &amp; spesifikasi teknis ada di menu <b>RKS</b>.).
            </p>
            {rks.status !== 'belum' && (
              <p className="mt-1 text-xs text-slate-500">
                Disetujui {rks.oleh ? <b>{rks.oleh}</b> : ''} · {waktu(rks.pada)}
                {rks.catatan && <> · “{rks.catatan}”</>}
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {rks.status !== 'disetujui' && !form && (
            <button onClick={() => setForm(true)} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
              {rks.status === 'berubah' ? 'Cek ulang & setujui' : 'Cek & setujui HPP'}
            </button>
          )}
          {rks.status !== 'belum' && (
            <button onClick={batal} disabled={pending} className="rounded-full border border-slate-900/15 bg-white px-4 py-2 text-sm text-slate-600">
              Buka ulang
            </button>
          )}
        </div>
      </div>

      {rks.status === 'berubah' && (
        <ul className="mt-3 space-y-1 rounded-2xl bg-white/80 p-3 text-sm text-slate-700">
          {rks.perubahan.map((p, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-amber-600">•</span>
              {p.teks}
            </li>
          ))}
        </ul>
      )}

      {logSejak.length > 0 && rks.status !== 'disetujui' && (
        <div className="mt-3 rounded-2xl bg-white/80 p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{sejak ? 'Diubah sejak dicek' : 'Perubahan yang perlu dicek'}</p>
          <ul className="mt-1 space-y-1.5 text-sm">
            {logSejak.slice(0, 12).map((l) => (
              <li key={l.id}>
                <span className="mr-1.5 rounded bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">{LABEL_JENIS[l.jenis] ?? l.jenis}</span>
                {l.uraian}
                {l.alasan && <span className="text-slate-500"> — “{l.alasan}”</span>}
                <span className="ml-1 text-xs text-slate-400">
                  {l.oleh} · {waktu(l.dibuat_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {form && (
        <div className="mt-4 grid gap-3 rounded-2xl bg-white p-4 sm:grid-cols-[14rem_1fr_auto] sm:items-end">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Nama PM yang memeriksa</span>
            <input value={oleh} onChange={(e) => setOleh(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/10 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Catatan cek HPP (opsional)</span>
            <input
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="mis. kebutuhan cat & thinner sudah dicek, spek keramik sesuai klien"
              className="mt-1 w-full rounded-xl border border-slate-900/10 px-3 py-2 text-sm"
            />
          </label>
          <div className="flex gap-2">
            <button onClick={() => setForm(false)} className="rounded-full px-3 py-2 text-sm text-slate-500">
              Batal
            </button>
            <button onClick={setujui} disabled={pending} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
              {pending && <Loader2 size={14} className="animate-spin" />} Saya sudah cek — setujui
            </button>
          </div>
          <p className="text-[11px] text-slate-500 sm:col-span-3">
            Yang dipotret: daftar & jumlah kebutuhan material, harga yang dipakai, dan HPP langsung. Kalau salah satunya berubah (RAB, take-off, koreksi,
            spesifikasi), status otomatis menjadi “perlu cek ulang”.
          </p>
        </div>
      )}
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}

      {log.length > 0 && (
        <details className="mt-3 text-sm" open={false}>
          <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-500">
            <History size={13} /> Riwayat perubahan harga &amp; kebutuhan ({log.length})
          </summary>
          <ul className="mt-2 space-y-1.5">
            {tampilLog.map((l) => (
              <li key={l.id} className="text-slate-700">
                <span className="mr-1.5 rounded bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">{LABEL_JENIS[l.jenis] ?? l.jenis}</span>
                {l.uraian}
                {l.alasan && <span className="text-slate-500"> — “{l.alasan}”</span>}
                <span className="ml-1 text-xs text-slate-400">
                  {l.oleh} · {waktu(l.dibuat_at)}
                </span>
              </li>
            ))}
          </ul>
          {log.length > 6 && (
            <button onClick={() => setSemuaLog(!semuaLog)} className="mt-1 text-xs font-semibold text-orange-600">
              {semuaLog ? 'Ringkas' : `Tampilkan semua (${log.length})`}
            </button>
          )}
        </details>
      )}
    </section>
  )
}
