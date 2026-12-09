'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ListPlus } from 'lucide-react'
import { ambilItemDariRab } from '@/app/(dashboard)/projects/[id]/manpower/spk/tahap-actions'
import { rp, tombolGelap } from '@/components/harga/ui'

export type BarisUpah = { id: string; name: string; unit: string; volume: number; upah: number; sudah: boolean }

/** Pilih pekerjaan RAB → jadi item SPK dengan harga = upah HPP (bisa diskalakan, mis. 90% untuk borongan). */
export default function SpkDariRab({ spkId, baris, anggaranUpah }: { spkId: string; baris: BarisUpah[]; anggaranUpah: number }) {
  const router = useRouter()
  const [pilih, setPilih] = useState<Record<string, boolean>>({})
  const [skala, setSkala] = useState(100)
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const total = useMemo(() => baris.filter((b) => pilih[b.id]).reduce((a, b) => a + Math.round((b.upah * skala) / 100) * b.volume, 0), [baris, pilih, skala])

  if (baris.length === 0) return null
  return (
    <section className="print:hidden glass rounded-[28px] p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[17px] font-semibold text-slate-900">
            <ListPlus size={18} className="text-brand-500" /> Ambil pekerjaan dari RAB
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Harga = komponen upah di HPP proyek. Anggaran upah seluruh proyek {rp(anggaranUpah)}.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          Harga borongan
          <input type="number" min={10} max={200} value={skala} onChange={(e) => setSkala(Number(e.target.value))} className="w-20 rounded-xl border border-slate-900/10 bg-white px-2 py-1.5 text-right text-sm" />% dari upah HPP
        </label>
      </div>
      <div className="mt-3 max-h-72 overflow-auto rounded-[20px] bg-white/70">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-900/5">
            {baris.map((b) => (
              <tr key={b.id} className={b.sudah ? 'opacity-50' : ''}>
                <td className="w-10 px-3 py-2">
                  <input type="checkbox" checked={!!pilih[b.id]} onChange={(e) => setPilih({ ...pilih, [b.id]: e.target.checked })} />
                </td>
                <td className="px-3 py-2 text-slate-800">
                  {b.name}
                  {b.sudah && <span className="ml-2 text-[10px] text-slate-500">sudah ada di SPK</span>}
                </td>
                <td className="px-3 py-2 text-right text-slate-500">
                  {b.volume.toLocaleString('id-ID')} {b.unit}
                </td>
                <td className="px-3 py-2 text-right text-slate-500">{rp(Math.round((b.upah * skala) / 100))}</td>
                <td className="px-3 py-2 text-right font-semibold text-slate-800">{rp(Math.round((b.upah * skala) / 100) * b.volume)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
        {msg && <span className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.t}</span>}
        <span className="text-sm text-slate-600">
          Terpilih <b>{rp(total)}</b>
        </span>
        <button
          className={tombolGelap}
          disabled={pending || total <= 0}
          onClick={() =>
            start(async () => {
              const r = await ambilItemDariRab(spkId, Object.keys(pilih).filter((k) => pilih[k]), skala)
              setMsg(r.ok ? { ok: true, t: r.info ?? 'Ditambahkan.' } : { ok: false, t: r.error })
              if (r.ok) {
                setPilih({})
                router.refresh()
              }
            })
          }
        >
          Tambahkan ke SPK
        </button>
      </div>
    </section>
  )
}
