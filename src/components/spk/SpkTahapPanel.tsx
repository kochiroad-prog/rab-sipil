'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, CircleDashed, Lock, RotateCcw, ShieldCheck, Wand2 } from 'lucide-react'
import {
  aturPeran,
  buatTerminOtomatis,
  kembalikanKeDraft,
  tandaiNilaiFinal,
} from '@/app/(dashboard)/projects/[id]/manpower/spk/tahap-actions'
import { SKEMA_PERAN, STATUS_SPK_LABEL, nilaiTetap, type PeranSpk } from '@/lib/tahap-spk'
import { rp, tombolGelap, tombolTerang } from '@/components/harga/ui'

const TAHAP = [
  { key: 'draft', label: 'Draft', ket: 'Susun item, peran & termin' },
  { key: 'final', label: 'Nilai Final', ket: 'Nilai beku · pilar SPK terpenuhi' },
  { key: 'agreed', label: 'Disepakati', ket: 'Ditandatangani · termin boleh dibayar' },
]

export default function SpkTahapPanel({
  spkId,
  status,
  peran,
  porsiTetap,
  grandTotal,
  syaratKurang,
  pemborongSudahTtd,
  agreeForm,
}: {
  spkId: string
  status: string
  peran: PeranSpk
  porsiTetap: number
  grandTotal: number
  syaratKurang: string[]
  pemborongSudahTtd: boolean
  agreeForm: React.ReactNode
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [pola, setPola] = useState('30,40,30')
  const [p, setP] = useState({ peran, porsi: porsiTetap })

  const run = (fn: () => Promise<{ ok: boolean; error?: string; info?: string }>, sukses: string) =>
    start(async () => {
      const r = await fn()
      setMsg(r.ok ? { ok: true, t: r.info ?? sukses } : { ok: false, t: r.error ?? 'Gagal' })
      if (r.ok) router.refresh()
    })

  const idx = status === 'draft' ? 0 : status === 'final' ? 1 : status === 'cancelled' ? -1 : 2
  const skema = SKEMA_PERAN[p.peran]
  const tetap = nilaiTetap(grandTotal, p.porsi)
  const draft = status === 'draft'

  return (
    <section className="print:hidden glass rounded-[28px] p-5 md:p-6">
      {/* Penunjuk tahap */}
      <div className="grid grid-cols-3 gap-2">
        {TAHAP.map((t, i) => {
          const selesai = idx > i
          const aktif = idx === i
          return (
            <div
              key={t.key}
              className={`rounded-2xl p-3.5 transition ${
                aktif ? 'bg-slate-900 text-white shadow-lg' : selesai ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-900/[0.04] text-slate-400'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                {selesai ? <Check size={16} /> : aktif ? <CircleDashed size={16} /> : <Lock size={14} />}
                {i + 1}. {t.label}
              </div>
              <p className={`mt-1 text-[11px] ${aktif ? 'text-white/70' : ''}`}>{t.ket}</p>
            </div>
          )
        })}
      </div>
      {status === 'cancelled' && <p className="mt-3 text-sm text-red-600">SPK ini dibatalkan.</p>}
      {idx >= 2 && status !== 'agreed' && (
        <p className="mt-3 text-xs text-slate-500">Status sekarang: {STATUS_SPK_LABEL[status] ?? status}</p>
      )}

      {/* Peran & skema bonus */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-[22px] bg-white/70 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Skema upah + bonus</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(Object.keys(SKEMA_PERAN) as PeranSpk[]).map((k) => (
              <button
                key={k}
                type="button"
                disabled={!draft}
                onClick={() => setP({ peran: k, porsi: SKEMA_PERAN[k].porsiTetap })}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${
                  p.peran === k ? 'bg-slate-900 text-white' : 'bg-slate-900/[0.05] text-slate-600 hover:bg-slate-900/10'
                }`}
              >
                {SKEMA_PERAN[k].label} · {SKEMA_PERAN[k].rumus}
              </button>
            ))}
          </div>
          <div className="mt-4 flex h-9 overflow-hidden rounded-full text-[11px] font-semibold text-white">
            <div className="flex items-center justify-center bg-[#2f5673]" style={{ width: `${p.porsi}%` }}>
              {p.porsi}% tetap
            </div>
            {skema.kriteria.map((k, i) => {
              const tot = skema.kriteria.reduce((a, x) => a + x.bobot, 0)
              const w = ((100 - p.porsi) * k.bobot) / tot
              return (
                <div
                  key={k.key}
                  title={k.label}
                  className={`flex items-center justify-center ${i % 2 ? 'bg-emerald-600' : 'bg-[#c99a2e]'}`}
                  style={{ width: `${w}%` }}
                >
                  {w >= 6 ? `${Math.round(w * 10) / 10}%` : ''}
                </div>
              )
            })}
          </div>
          <ul className="mt-3 space-y-1 text-xs text-slate-600">
            <li>
              <b>{rp(tetap)}</b> upah tetap — dibayar lewat termin
            </li>
            {skema.kriteria.map((k) => (
              <li key={k.key}>
                bonus · {k.label} <span className="text-slate-400">({k.sumber})</span>
              </li>
            ))}
          </ul>
          {draft && (p.peran !== peran || p.porsi !== porsiTetap) && (
            <button className={`${tombolGelap} mt-3`} disabled={pending} onClick={() => run(() => aturPeran(spkId, p.peran, p.porsi), 'Skema tersimpan.')}>
              Simpan skema
            </button>
          )}
        </div>

        {/* Aksi tahap */}
        <div className="rounded-[22px] bg-white/70 p-4">
          {draft && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Langkah berikutnya</p>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-500">Pola termin upah tetap (%)</span>
                  <input
                    value={pola}
                    onChange={(e) => setPola(e.target.value)}
                    className="mt-1 w-36 rounded-2xl border border-slate-900/10 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <button
                  className={tombolTerang}
                  disabled={pending}
                  onClick={() =>
                    confirm('Termin biasa yang belum dibayar akan diganti. Lanjut?') &&
                    run(() => buatTerminOtomatis(spkId, pola.split(/[,; ]+/).map(Number)), 'Termin disusun dari upah tetap.')
                  }
                >
                  <Wand2 size={15} /> Susun termin
                </button>
              </div>
              {syaratKurang.length > 0 ? (
                <ul className="mt-4 space-y-1">
                  {syaratKurang.map((s) => (
                    <li key={s} className="flex gap-2 text-xs text-amber-800">
                      <CircleDashed size={13} className="mt-0.5 shrink-0" /> {s}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 flex items-center gap-2 text-xs text-emerald-700">
                  <Check size={14} /> Semua syarat Nilai Final terpenuhi.
                </p>
              )}
              <button
                className={`${tombolGelap} mt-4 w-full`}
                disabled={pending || syaratKurang.length > 0}
                onClick={() =>
                  confirm('Kunci nilai SPK? Setelah final, item, nilai, termin & klausul tidak bisa diubah.') &&
                  run(() => tandaiNilaiFinal(spkId), 'SPK dikunci menjadi Nilai Final.')
                }
              >
                <Lock size={15} /> Tandai Nilai Final
              </button>
            </>
          )}
          {status === 'final' && (
            <>
              <p className="text-sm text-slate-700">
                Nilai sudah beku. Minta pemborong/tukang menandatangani di bagian <b>Tanda Tangan Penyetuju</b>, lalu sepakati.
              </p>
              <div className="mt-4">
                {pemborongSudahTtd ? (
                  agreeForm
                ) : (
                  <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                    <CircleDashed size={14} /> Menunggu tanda tangan pemborong
                  </p>
                )}
              </div>
            </>
          )}
          {idx >= 2 && status !== 'cancelled' && (
            <p className="flex items-center gap-2 text-sm text-emerald-800">
              <ShieldCheck size={17} /> SPK disepakati. Termin dibayar berurutan lewat menu Upah Kerja, bonus dinilai di bawah.
            </p>
          )}
          {(status === 'final' || status === 'agreed') && (
            <button
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600"
              disabled={pending}
              onClick={() => {
                const alasan = prompt('Alasan mengembalikan ke draft? (tanda tangan akan dihapus)')
                if (alasan) run(() => kembalikanKeDraft(spkId, alasan), 'SPK kembali ke draft.')
              }}
            >
              <RotateCcw size={13} /> Kembalikan ke draft
            </button>
          )}
        </div>
      </div>
      {msg && (
        <p className={`mt-4 rounded-2xl px-4 py-2.5 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{msg.t}</p>
      )}
    </section>
  )
}
