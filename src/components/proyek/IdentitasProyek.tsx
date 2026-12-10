'use client'

import { useState, useTransition } from 'react'
import { Check, Loader2, Pencil, X } from 'lucide-react'
import { ubahIdentitasProyek } from '@/app/(dashboard)/projects/actions'

export default function IdentitasProyek({ id, name, client, location }: { id: string; name: string; client: string | null; location: string | null }) {
  const [edit, setEdit] = useState(false)
  const [f, setF] = useState({ name, client_name: client ?? '', location: location ?? '' })
  const [err, setErr] = useState<string | null>(null)
  const [pending, mulai] = useTransition()

  if (!edit)
    return (
      <div>
        <div className="group flex items-center gap-2">
          <h1 className="text-3xl font-medium tracking-tight text-slate-900">{name}</h1>
          <button
            onClick={() => {
              setF({ name, client_name: client ?? '', location: location ?? '' })
              setEdit(true)
            }}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-900/5 hover:text-slate-900"
            title="Ganti nama, klien & lokasi"
            aria-label="Ganti nama proyek"
          >
            <Pencil size={16} />
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {client ?? 'Tanpa klien'} · {location ?? 'Tanpa lokasi'}
        </p>
      </div>
    )

  const simpan = () =>
    mulai(async () => {
      setErr(null)
      const r = await ubahIdentitasProyek(id, f)
      if (r.ok) setEdit(false)
      else setErr(r.error)
    })
  const input = 'w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm text-slate-900'
  return (
    <div className="w-full max-w-2xl space-y-2">
      <input
        autoFocus
        value={f.name}
        onChange={(e) => setF({ ...f, name: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') simpan()
          if (e.key === 'Escape') setEdit(false)
        }}
        className="w-full rounded-xl border border-slate-900/15 bg-white px-3 py-2 text-2xl font-medium tracking-tight text-slate-900"
        placeholder="Nama proyek"
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={f.client_name} onChange={(e) => setF({ ...f, client_name: e.target.value })} placeholder="Nama klien" className={input} />
        <input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Lokasi" className={input} />
      </div>
      <div className="flex items-center gap-2">
        <button disabled={pending} onClick={simpan} className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
          {pending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Simpan
        </button>
        <button onClick={() => setEdit(false)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-slate-500 hover:bg-slate-900/5">
          <X size={14} /> Batal
        </button>
        {err && <span className="text-sm text-red-600">{err}</span>}
      </div>
    </div>
  )
}
