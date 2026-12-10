'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { labelKategori } from '@/lib/material-konstanta'

export type MaterialOpsi = { id: string; name: string; unit: string; price: number; category: string; brand?: string | null; code?: string | null }

const rp = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
const MAKS = 60

/**
 * Pemilih material dengan kategori + pencarian — pengganti <select> berisi 1.600+ baris.
 * Menulis id terpilih ke input tersembunyi `name`, jadi bisa dipakai di form server action.
 */
export default function MaterialCombobox({
  items,
  name = 'material_id',
  placeholder = 'Cari material (nama, merk, kode)…',
  onSelect,
  className,
  kosongBoleh = true,
}: {
  items: MaterialOpsi[]
  name?: string
  placeholder?: string
  onSelect?: (m: MaterialOpsi | null) => void
  className?: string
  /** true = boleh tanpa material (komponen non-material / ketik manual) */
  kosongBoleh?: boolean
}) {
  const [q, setQ] = useState('')
  const [buka, setBuka] = useState(false)
  const [kat, setKat] = useState<string | null>(null)
  const [pilih, setPilih] = useState<MaterialOpsi | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const luar = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setBuka(false)
    document.addEventListener('mousedown', luar)
    return () => document.removeEventListener('mousedown', luar)
  }, [])

  const kategori = useMemo(() => {
    const per = new Map<string, number>()
    for (const m of items) per.set(m.category, (per.get(m.category) ?? 0) + 1)
    return [...per].sort((a, b) => labelKategori(a[0]).localeCompare(labelKategori(b[0])))
  }, [items])

  const hasil = useMemo(() => {
    const kata = pilih ? [] : q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return items
      .filter((m) => (!kat || m.category === kat) && kata.every((k) => `${m.code ?? ''} ${m.name} ${m.brand ?? ''}`.toLowerCase().includes(k)))
      .slice(0, MAKS)
  }, [items, q, kat, pilih])

  const set = (m: MaterialOpsi | null) => {
    setPilih(m)
    setQ(m ? m.name : '')
    setBuka(false)
    onSelect?.(m)
  }

  return (
    <div ref={ref} className={`relative ${className ?? ''}`}>
      <input type="hidden" name={name} value={pilih?.id ?? ''} />
      <div className="flex items-center gap-1">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setBuka(true)
            if (pilih) {
              setPilih(null)
              onSelect?.(null)
            }
          }}
          onFocus={() => setBuka(true)}
          placeholder={placeholder}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        {pilih && kosongBoleh && (
          <button type="button" onClick={() => set(null)} className="shrink-0 rounded-md border border-slate-300 px-2 py-2 text-xs text-slate-500 hover:bg-slate-100" title="Kosongkan">
            ×
          </button>
        )}
      </div>
      {buka && (
        <div className="absolute z-30 mt-1 max-h-80 w-full min-w-[340px] overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
          <div className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-slate-100 bg-white/95 p-1.5 backdrop-blur [scrollbar-width:thin]">
            <button
              type="button"
              onClick={() => setKat(null)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${!kat ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              Semua
            </button>
            {kategori.map(([k, n]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKat(kat === k ? null : k)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${kat === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {labelKategori(k)} <span className="opacity-60">{n}</span>
              </button>
            ))}
          </div>
          {hasil.length === 0 && <div className="p-3 text-center text-sm text-slate-400">Tidak ditemukan.</div>}
          {hasil.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => set(m)}
              className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-left text-sm last:border-0 hover:bg-slate-50"
            >
              <span className="min-w-0">
                <span className="block truncate text-slate-900">{m.name}</span>
                <span className="text-[11px] text-slate-400">
                  {labelKategori(m.category)}
                  {m.brand ? ` · ${m.brand}` : ''}
                </span>
              </span>
              <span className="shrink-0 text-xs text-slate-600">
                {rp(m.price)}/{m.unit}
              </span>
            </button>
          ))}
          {hasil.length === MAKS && <div className="px-3 py-1.5 text-center text-xs text-slate-400">Menampilkan {MAKS} teratas — pilih kategori atau perhalus pencarian.</div>}
        </div>
      )}
    </div>
  )
}
