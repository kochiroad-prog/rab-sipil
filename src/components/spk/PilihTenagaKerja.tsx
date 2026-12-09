'use client'

import { useMemo, useState } from 'react'
import { UserPlus, UserCheck } from 'lucide-react'

export type LabourOpsi = { id: string; name: string; phone: string | null; kategori: string; bank_info: string | null }

const PERAN_DARI_KATEGORI = (k: string) => (k === 'mandor' ? 'mandor' : k === 'helper' ? 'kenek' : 'tukang')

/**
 * Isian pemborong/tukang untuk form SPK: pilih dari master Tenaga Kerja.
 * Nama baru yang diketik otomatis DIDAFTARKAN ke Tenaga Kerja saat SPK dibuat —
 * jadi tidak ada data tukang yang hidup di luar database master.
 */
export default function PilihTenagaKerja({ labours }: { labours: LabourOpsi[] }) {
  const [nama, setNama] = useState('')
  const [pilih, setPilih] = useState<LabourOpsi | null>(null)
  const [hp, setHp] = useState('')
  const [peran, setPeran] = useState('tukang')
  const [buka, setBuka] = useState(false)

  const cocok = useMemo(() => {
    const q = nama.trim().toLowerCase()
    return labours.filter((l) => !q || l.name.toLowerCase().includes(q)).slice(0, 8)
  }, [nama, labours])

  return (
    <>
      <input type="hidden" name="labour_id" value={pilih?.id ?? ''} />
      <input type="hidden" name="peran" value={peran} />
      <div className="relative sm:col-span-2">
        <input
          name="worker_name"
          required
          autoComplete="off"
          value={nama}
          onFocus={() => setBuka(true)}
          onBlur={() => setTimeout(() => setBuka(false), 150)}
          onChange={(e) => {
            setNama(e.target.value)
            setPilih(null)
            setBuka(true)
          }}
          placeholder="Cari / ketik nama tukang"
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <span className={`mt-1 flex items-center gap-1 text-[11px] ${pilih ? 'text-emerald-700' : 'text-slate-500'}`}>
          {pilih ? <UserCheck size={12} /> : <UserPlus size={12} />}
          {pilih ? 'Dari database Tenaga Kerja' : nama.trim() ? 'Nama baru — akan didaftarkan ke Tenaga Kerja' : 'Pilih dari database Tenaga Kerja'}
        </span>
        {buka && cocok.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-2xl border border-slate-900/10 bg-white p-1 shadow-xl">
            {cocok.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setPilih(l)
                    setNama(l.name)
                    setHp(l.phone ?? '')
                    setPeran(PERAN_DARI_KATEGORI(l.kategori))
                    setBuka(false)
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-50"
                >
                  <span>
                    <b className="text-slate-800">{l.name}</b>
                    <span className="block text-[11px] text-slate-500">{l.kategori.replace('_', ' ')}{l.phone ? ` · ${l.phone}` : ' · HP belum ada'}</span>
                  </span>
                  {!l.bank_info && <span className="text-[10px] text-amber-600">rekening?</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <input name="worker_phone" value={hp} onChange={(e) => setHp(e.target.value)} inputMode="tel" placeholder="No. HP" className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1" />
      <select value={peran} onChange={(e) => setPeran(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:col-span-1">
        <option value="mandor">Mandor · 7-2-1</option>
        <option value="tukang">Tukang · 8-2</option>
        <option value="kenek">Kenek · 9-1</option>
      </select>
    </>
  )
}
