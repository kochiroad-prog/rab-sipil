'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCheck, Lock, Plus, Rocket, Trash2 } from 'lucide-react'
import { hapusUangMasuk, mulaiProduksi, tambahUangMasuk, ubahStatusSelesai } from '@/app/(dashboard)/projects/[id]/produksi/actions'
import { AngkaInput, inputDasar, rp, tombolGelap, tombolTerang } from '@/components/harga/ui'
import PhotoUploadInput from '@/components/PhotoUploadInput'

export function TombolProduksi({ projectId, status, siap }: { projectId: string; status: string; siap: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)

  const jalankan = (fn: () => Promise<{ ok: boolean; error?: string }>, konfirmasi?: string) => {
    if (konfirmasi && !confirm(konfirmasi)) return
    start(async () => {
      const r = await fn()
      if (r.ok) {
        setErr(null)
        router.refresh()
      } else setErr(r.error ?? 'Gagal')
    })
  }

  return (
    <div className="max-w-xs text-right">
      {status === 'active' ? (
        <button
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-900 disabled:opacity-60"
          disabled={pending}
          onClick={() => jalankan(() => ubahStatusSelesai(projectId, 'done'), 'Tandai proyek SELESAI? Bonus mandor "selesai & lolos QC" mulai bisa dinilai.')}
        >
          <CheckCheck size={17} /> Tandai Selesai
        </button>
      ) : status === 'done' ? null : (
        <button
          className="inline-flex items-center gap-2 rounded-full bg-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/50 disabled:shadow-none"
          disabled={pending || !siap}
          onClick={() => jalankan(() => mulaiProduksi(projectId), 'Mulai produksi? Mulai saat ini PO dan termin boleh dibayar.')}
        >
          {siap ? <Rocket size={17} /> : <Lock size={17} />} Mulai Produksi
        </button>
      )}
      {!siap && status !== 'active' && status !== 'done' && (
        <p className="mt-2 text-xs text-white/60">Tombol menyala setelah semua pilar terpenuhi.</p>
      )}
      {err && <p className="mt-2 rounded-xl bg-red-500/20 px-3 py-2 text-left text-xs text-red-100">{err}</p>}
    </div>
  )
}

type Income = { id: string; tanggal: string; jenis: string; amount: number; note: string | null; proof_url: string | null }

const JENIS: Record<string, string> = { dp: 'DP', termin: 'Termin', pelunasan: 'Pelunasan', lainnya: 'Lainnya' }

export function UangMasukPanel({ projectId, incomes }: { projectId: string; incomes: Income[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [buka, setBuka] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [f, setF] = useState({ tanggal: new Date().toISOString().slice(0, 10), jenis: incomes.length ? 'termin' : 'dp', amount: 0, note: '', proof_url: '' })

  const simpan = () =>
    start(async () => {
      const r = await tambahUangMasuk(projectId, f)
      if (r.ok) {
        setBuka(false)
        setErr(null)
        setF({ ...f, amount: 0, note: '', proof_url: '', jenis: 'termin' })
        router.refresh()
      } else setErr(r.error)
    })

  const hapus = (id: string) =>
    confirm('Hapus catatan uang masuk ini?') &&
    start(async () => {
      const r = await hapusUangMasuk(projectId, id)
      if (r.ok) router.refresh()
      else setErr(r.error)
    })

  return (
    <section className="glass rounded-[28px] p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-slate-900">Uang masuk klien</h2>
          <p className="mt-0.5 text-xs text-slate-500">DP pertama membuka pilar 5.</p>
        </div>
        {!buka && (
          <button className={tombolGelap} onClick={() => setBuka(true)}>
            <Plus size={15} /> Catat
          </button>
        )}
      </div>

      {buka && (
        <div className="mt-4 space-y-3 rounded-[22px] bg-white/80 p-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Tanggal</span>
              <input type="date" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} className={`${inputDasar} mt-1`} />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Jenis</span>
              <select value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value })} className={`${inputDasar} mt-1`}>
                {Object.entries(JENIS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <AngkaInput label="Nominal" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} suffix="Rp" step={100000} />
          <input placeholder="Catatan (opsional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={inputDasar} />
          <PhotoUploadInput bucket="payment-proofs" name="proof_url" label="Bukti transfer (opsional)" onChange={(url: string | null) => setF({ ...f, proof_url: url ?? '' })} />
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex justify-end gap-2">
            <button className={tombolTerang} onClick={() => setBuka(false)}>
              Batal
            </button>
            <button className={tombolGelap} disabled={pending} onClick={simpan}>
              Simpan
            </button>
          </div>
        </div>
      )}

      <ul className="mt-4 space-y-2">
        {incomes.length === 0 && <li className="rounded-2xl bg-white/60 p-4 text-sm text-slate-500">Belum ada uang masuk.</li>}
        {incomes.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{rp(Number(i.amount))}</p>
              <p className="truncate text-xs text-slate-500">
                {JENIS[i.jenis] ?? i.jenis} · {new Date(i.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                {i.note && <> · {i.note}</>}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {i.proof_url && (
                <a href={i.proof_url} target="_blank" rel="noreferrer" className="text-xs text-brand-600 hover:underline">
                  bukti
                </a>
              )}
              <button title="Hapus" onClick={() => hapus(i.id)} className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                <Trash2 size={14} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {err && !buka && <p className="mt-2 text-sm text-red-600">{err}</p>}
    </section>
  )
}
