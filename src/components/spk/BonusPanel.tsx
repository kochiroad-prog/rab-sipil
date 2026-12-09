'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Award, Lightbulb, Save } from 'lucide-react'
import { cairkanBonus, simpanPenilaianBonus } from '@/app/(dashboard)/projects/[id]/manpower/spk/tahap-actions'
import { SKEMA_PERAN, hitungBonus, type PeranSpk } from '@/lib/tahap-spk'
import { rp, tombolGelap, tombolTerang } from '@/components/harga/ui'

export default function BonusPanel({
  spkId,
  peran,
  grandTotal,
  porsiTetap,
  penilaian,
  saran,
  bonusLunas,
  aktif,
}: {
  spkId: string
  peran: PeranSpk
  grandTotal: number
  porsiTetap: number
  penilaian: Record<string, { persen: number; catatan: string | null }>
  saran: Record<string, number | null>
  bonusLunas: boolean
  aktif: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const skema = SKEMA_PERAN[peran]
  const [nilai, setNilai] = useState<Record<string, { persen: number | ''; catatan: string }>>(() =>
    Object.fromEntries(
      skema.kriteria.map((k) => [k.key, { persen: penilaian[k.key]?.persen ?? '', catatan: penilaian[k.key]?.catatan ?? '' }]),
    ),
  )
  const peta = Object.fromEntries(
    Object.entries(nilai).map(([k, v]) => [k, v.persen === '' ? undefined : Number(v.persen)]),
  )
  const b = hitungBonus(grandTotal, porsiTetap, peran, peta)
  const kunci = bonusLunas || !aktif

  const run = (fn: () => Promise<{ ok: boolean; error?: string; info?: string }>, sukses: string) =>
    start(async () => {
      const r = await fn()
      setMsg(r.ok ? { ok: true, t: r.info ?? sukses } : { ok: false, t: r.error ?? 'Gagal' })
      if (r.ok) router.refresh()
    })

  return (
    <section className="print:hidden glass rounded-[28px] p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[17px] font-semibold text-slate-900">
            <Award size={19} className="text-brand-500" /> Bonus kinerja · {skema.label} {skema.rumus}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Kerja lebih bagus → dapat lebih. Bonus yang tidak tercapai kembali menjadi margin proyek.
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-slate-500">Bonus tercapai</p>
          <p className="num-display text-2xl text-slate-900">
            {rp(b.dicapai)} <span className="text-sm text-slate-400">/ {rp(b.pool)}</span>
          </p>
        </div>
      </div>

      {!aktif && <p className="mt-3 rounded-2xl bg-slate-900/[0.04] px-4 py-3 text-sm text-slate-500">Penilaian dibuka setelah SPK disepakati.</p>}

      <div className="mt-4 space-y-3">
        {skema.kriteria.map((k) => {
          const pk = b.perKriteria.find((x) => x.key === k.key)!
          const s = saran[k.key]
          const v = nilai[k.key]
          return (
            <div key={k.key} className="rounded-[20px] bg-white/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{k.label}</p>
                  <p className="text-[11px] text-slate-500">
                    porsi {rp(pk.pool)} · sumber: {k.sumber}
                  </p>
                </div>
                <p className="text-sm font-semibold text-emerald-700">{rp(pk.nilai)}</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={kunci}
                  value={v.persen === '' ? 0 : v.persen}
                  onChange={(e) => setNilai({ ...nilai, [k.key]: { ...v, persen: Number(e.target.value) } })}
                  className="h-2 flex-1 accent-[#fd6701]"
                />
                <span className="w-12 text-right text-sm font-semibold text-slate-800">{v.persen === '' ? '—' : `${v.persen}%`}</span>
                {s !== null && s !== undefined && !kunci && (
                  <button
                    type="button"
                    onClick={() => setNilai({ ...nilai, [k.key]: { ...v, persen: s } })}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                    title="Pakai angka dari data laporan harian / kontrol biaya"
                  >
                    <Lightbulb size={12} /> data: {s}%
                  </button>
                )}
              </div>
              <input
                placeholder="Catatan penilaian (alasan, bukti)"
                disabled={kunci}
                value={v.catatan}
                onChange={(e) => setNilai({ ...nilai, [k.key]: { ...v, catatan: e.target.value } })}
                className="mt-2 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-xs"
              />
            </div>
          )
        })}
      </div>

      {aktif && !bonusLunas && (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            className={tombolTerang}
            disabled={pending}
            onClick={() =>
              run(
                () =>
                  simpanPenilaianBonus(
                    spkId,
                    Object.fromEntries(
                      Object.entries(nilai)
                        .filter(([, v]) => v.persen !== '')
                        .map(([k, v]) => [k, { persen: Number(v.persen), catatan: v.catatan }]),
                    ),
                  ),
                'Penilaian tersimpan.',
              )
            }
          >
            <Save size={15} /> Simpan penilaian
          </button>
          <button
            className={tombolGelap}
            disabled={pending || !b.lengkap}
            onClick={() =>
              confirm(`Buat termin bonus ${rp(b.dicapai)}? (simpan penilaian dulu bila ada perubahan)`) &&
              run(() => cairkanBonus(spkId), 'Termin bonus dibuat.')
            }
          >
            <Award size={15} /> Cairkan bonus
          </button>
        </div>
      )}
      {bonusLunas && <p className="mt-3 text-sm text-emerald-700">Bonus sudah dibayar — penilaian terkunci.</p>}
      {msg && (
        <p className={`mt-3 rounded-2xl px-4 py-2.5 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{msg.t}</p>
      )}
    </section>
  )
}
