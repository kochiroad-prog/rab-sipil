'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays, Camera, CheckCircle2, CloudSun, Save, UserCheck, UserX, XCircle } from 'lucide-react'
import { simpanLaporan } from '@/app/(dashboard)/projects/[id]/laporan-harian/actions'
import PhotoUploadInput from '@/components/PhotoUploadInput'
import { inputDasar, tombolGelap } from '@/components/harga/ui'

export type SpkLaporan = {
  id: string
  nomor: string
  nama: string
  peran: string
  items: { id: string; nama: string; target: number; satuan: string; terpasang: number; lolos: number }[]
  hariHadir: number
  hariTercatat: number
}

export type LaporanLama = {
  id: string
  tanggal: string
  cuaca: string | null
  catatan: string | null
  kendala: string | null
  foto_urls: string[]
  hadir: { spk_id: string; hadir: boolean }[]
  volumes: { spk_item_id: string; volume: number; lolos_qc: boolean; catatan: string }[]
}

const CUACA = ['Cerah', 'Berawan', 'Hujan ringan', 'Hujan deras']

export default function LaporanHarianClient({
  projectId,
  tanggal,
  hariIni,
  spks,
  laporan,
}: {
  projectId: string
  tanggal: string
  hariIni: string
  spks: SpkLaporan[]
  laporan: LaporanLama[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const ada = laporan.find((l) => l.tanggal === tanggal)

  const [f, setF] = useState(() => ({
    cuaca: ada?.cuaca ?? 'Cerah',
    catatan: ada?.catatan ?? '',
    kendala: ada?.kendala ?? '',
    foto_urls: ada?.foto_urls ?? [],
    hadir: Object.fromEntries(spks.map((s) => [s.id, ada ? (ada.hadir.find((h) => h.spk_id === s.id)?.hadir ?? false) : true])),
    vol: Object.fromEntries(
      spks.flatMap((s) => s.items).map((i) => {
        const v = ada?.volumes.find((x) => x.spk_item_id === i.id)
        return [i.id, { volume: v?.volume ?? 0, lolos_qc: v?.lolos_qc ?? true, catatan: v?.catatan ?? '' }]
      }),
    ) as Record<string, { volume: number; lolos_qc: boolean; catatan: string }>,
  }))

  // volume terpasang SEBELUM hari ini (supaya progres tidak dihitung dua kali saat menyunting)
  const volHariIniAwal = useMemo(() => Object.fromEntries((ada?.volumes ?? []).map((v) => [v.spk_item_id, v])), [ada])

  const simpan = () =>
    start(async () => {
      const r = await simpanLaporan(projectId, {
        tanggal,
        cuaca: f.cuaca,
        catatan: f.catatan,
        kendala: f.kendala,
        foto_urls: f.foto_urls,
        hadir: spks.map((s) => ({ spk_id: s.id, hadir: !!f.hadir[s.id] })),
        volumes: Object.entries(f.vol).map(([spk_item_id, v]) => ({ spk_item_id, ...v })),
      })
      setMsg(r.ok ? { ok: true, t: `Laporan ${tanggal} tersimpan.` } : { ok: false, t: r.error })
      if (r.ok) router.refresh()
    })

  const gantiTanggal = (t: string) => router.push(`/projects/${projectId}/laporan-harian?tanggal=${t}`)

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <section className="glass rounded-[28px] p-5 md:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="block">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <CalendarDays size={14} /> Tanggal laporan
              </span>
              <input type="date" max={hariIni} value={tanggal} onChange={(e) => e.target.value && gantiTanggal(e.target.value)} className={`${inputDasar} mt-1 w-48`} />
            </label>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ada ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {ada ? 'Sudah ada laporan — menyimpan akan memperbarui' : 'Belum ada laporan untuk tanggal ini'}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {CUACA.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setF({ ...f, cuaca: c })}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition ${
                  f.cuaca === c ? 'bg-slate-900 text-white' : 'bg-slate-900/[0.05] text-slate-600 hover:bg-slate-900/10'
                }`}
              >
                <CloudSun size={14} /> {c}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <textarea rows={3} placeholder="Pekerjaan hari ini" value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} className={inputDasar} />
            <textarea rows={3} placeholder="Kendala (material telat, hujan, revisi gambar…)" value={f.kendala} onChange={(e) => setF({ ...f, kendala: e.target.value })} className={inputDasar} />
          </div>
          <div className="mt-3">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Camera size={14} /> Foto progres
            </span>
            <PhotoUploadInput
              key={tanggal}
              bucket="project-photos"
              name="foto"
              multiple
              defaultUrl={f.foto_urls[0] ?? null}
              onChange={(_, all) => setF((x) => ({ ...x, foto_urls: all }))}
              className="mt-1"
            />
          </div>
        </section>

        {spks.length === 0 ? (
          <section className="glass rounded-[28px] p-6 text-sm text-slate-500">
            Belum ada SPK yang disepakati di proyek ini. Kehadiran & volume dicatat per SPK setelah disepakati.
          </section>
        ) : (
          spks.map((s) => {
            const hadir = !!f.hadir[s.id]
            return (
              <section key={s.id} className="glass rounded-[28px] p-5 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] font-semibold text-slate-900">{s.nama}</p>
                    <p className="text-xs text-slate-500">
                      {s.nomor} · {s.peran} · hadir {s.hariHadir}/{s.hariTercatat} hari tercatat
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setF({ ...f, hadir: { ...f.hadir, [s.id]: !hadir } })}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
                      hadir ? 'bg-emerald-600 text-white' : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {hadir ? <UserCheck size={15} /> : <UserX size={15} />} {hadir ? 'Hadir' : 'Tidak hadir'}
                  </button>
                </div>
                {s.items.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {s.items.map((i) => {
                      const v = f.vol[i.id]
                      const awal = volHariIniAwal[i.id]
                      const sebelum = i.terpasang - (awal?.volume ?? 0)
                      const total = sebelum + (Number(v.volume) || 0)
                      const pct = i.target > 0 ? Math.min(100, (total / i.target) * 100) : 0
                      return (
                        <div key={i.id} className="rounded-2xl bg-white/70 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 truncate text-sm text-slate-800">{i.nama}</p>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                value={v.volume || ''}
                                placeholder="0"
                                onChange={(e) => setF({ ...f, vol: { ...f.vol, [i.id]: { ...v, volume: Number(e.target.value) } } })}
                                className="w-24 rounded-xl border border-slate-900/10 bg-white px-2.5 py-1.5 text-right text-sm"
                              />
                              <span className="w-10 text-xs text-slate-500">{i.satuan}</span>
                              <button
                                type="button"
                                title={v.lolos_qc ? 'Lolos QC' : 'Tidak lolos QC'}
                                onClick={() => setF({ ...f, vol: { ...f.vol, [i.id]: { ...v, lolos_qc: !v.lolos_qc } } })}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                  v.lolos_qc ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {v.lolos_qc ? <CheckCircle2 size={12} /> : <XCircle size={12} />} QC
                              </button>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-900/[0.06]">
                              <div className="h-full rounded-full bg-gradient-to-r from-brand-300 to-brand-500" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {total.toLocaleString('id-ID', { maximumFractionDigits: 2 })} / {i.target.toLocaleString('id-ID')} {i.satuan}
                            </span>
                          </div>
                          {!v.lolos_qc && (
                            <input
                              placeholder="Apa yang tidak lolos QC?"
                              value={v.catatan}
                              onChange={(e) => setF({ ...f, vol: { ...f.vol, [i.id]: { ...v, catatan: e.target.value } } })}
                              className="mt-2 w-full rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            )
          })
        )}

        <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3">
          {msg && <p className={`rounded-full px-4 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{msg.t}</p>}
          <button className={`${tombolGelap} shadow-lg`} disabled={pending} onClick={simpan}>
            <Save size={15} /> Simpan laporan
          </button>
        </div>
      </div>

      <aside className="glass h-fit rounded-[28px] p-5">
        <p className="text-[15px] font-semibold text-slate-900">Riwayat</p>
        <ul className="mt-3 space-y-1.5">
          {laporan.length === 0 && <li className="text-sm text-slate-500">Belum ada laporan.</li>}
          {laporan.slice(0, 40).map((l) => {
            const gagal = l.volumes.filter((v) => !v.lolos_qc).length
            return (
              <li key={l.id}>
                <button
                  onClick={() => gantiTanggal(l.tanggal)}
                  className={`w-full rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${l.tanggal === tanggal ? 'bg-slate-900 text-white' : 'bg-white/70 hover:bg-white'}`}
                >
                  <span className="font-medium">
                    {new Date(l.tanggal).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}
                  </span>
                  <span className={`block text-[11px] ${l.tanggal === tanggal ? 'text-white/60' : 'text-slate-500'}`}>
                    {l.cuaca ?? '-'} · {l.hadir.filter((h) => h.hadir).length} hadir · {l.volumes.length} item
                    {gagal > 0 && <> · {gagal} gagal QC</>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </aside>
    </div>
  )
}
