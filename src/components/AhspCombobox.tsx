'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

export type AhspOption = {
  id: string
  code: string | null
  name: string
  unit: string
  unit_price: number
  tkdn_percent: number
  category_name: string | null
}

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

const MAX_RESULTS = 50

export default function AhspCombobox({
  items,
  name = 'ahsp_item_id',
  placeholder = 'Cari kode atau nama pekerjaan AHSP...',
  onSelect,
  className,
  defaultSelected = null,
}: {
  items: AhspOption[]
  name?: string
  placeholder?: string
  onSelect?: (item: AhspOption | null) => void
  className?: string
  defaultSelected?: AhspOption | null
}) {
  const [query, setQuery] = useState(defaultSelected?.name ?? '')
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<AhspOption | null>(defaultSelected)
  const [kat, setKat] = useState<string | null>(null)
  // kategori AHSP dengan jumlah item — urut terbanyak, supaya bab yang sering dipakai di depan
  const kategori = useMemo(() => {
    const per = new Map<string, number>()
    for (const it of items) if (it.category_name) per.set(it.category_name, (per.get(it.category_name) ?? 0) + 1)
    return [...per].sort((a, b) => b[1] - a[1])
  }, [items])
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    const dasar = kat ? items.filter((it) => it.category_name === kat) : items
    if (!q || selected) return dasar.slice(0, MAX_RESULTS)
    const tokens = q.split(/\s+/)
    const filtered = dasar.filter((it) => {
      const haystack = `${it.code ?? ''} ${it.name} ${it.category_name ?? ''}`.toLowerCase()
      return tokens.every((t) => haystack.includes(t))
    })
    return filtered.slice(0, MAX_RESULTS)
  }, [items, query, kat, selected])

  function handleSelect(item: AhspOption) {
    setSelected(item)
    setQuery(item.name)
    setOpen(false)
    onSelect?.(item)
  }

  function handleClear() {
    setSelected(null)
    setQuery('')
    onSelect?.(null)
  }

  return (
    <div ref={wrapRef} className={`relative ${className ?? ''}`}>
      <input type="hidden" name={name} value={selected?.id ?? ''} />
      <div className="flex items-center gap-1">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            if (selected) {
              setSelected(null)
              onSelect?.(null)
            }
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        {selected && (
          <button
            type="button"
            onClick={handleClear}
            title="Hapus referensi"
            className="shrink-0 rounded-md border border-slate-300 px-2 py-2 text-xs text-slate-500 hover:bg-slate-100"
          >
            ×
          </button>
        )}
      </div>
      {open && (results.length > 0 || kat) && (
        <div className="absolute z-20 mt-1 max-h-80 w-full min-w-[320px] overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
          {kategori.length > 1 && (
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
                  {k} <span className="opacity-60">{n}</span>
                </button>
              ))}
            </div>
          )}
          {results.length === 0 && <div className="p-3 text-center text-sm text-slate-400">Tidak ada di kategori ini.</div>}
          {results.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => handleSelect(it)}
              className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm last:border-b-0 hover:bg-slate-50"
            >
              <div className="flex items-center gap-2 text-xs text-slate-400">
                {it.code && <span>{it.code}</span>}
                {it.category_name && <span className="rounded bg-slate-100 px-1.5 py-0.5">{it.category_name}</span>}
              </div>
              <div className="text-slate-900">{it.name}</div>
              <div className="text-xs text-slate-500">
                {it.unit} · {formatRupiah(it.unit_price)}
                {it.tkdn_percent > 0 && <span className="ml-1 text-emerald-600">TKDN {it.tkdn_percent}%</span>}
              </div>
            </button>
          ))}
          {results.length === MAX_RESULTS && (
            <div className="px-3 py-1.5 text-center text-xs text-slate-400">
              Menampilkan {MAX_RESULTS} hasil teratas — perhalus pencarian untuk hasil lebih spesifik.
            </div>
          )}
        </div>
      )}
      {open && query && results.length === 0 && (
        <div className="absolute z-20 mt-1 w-full min-w-[320px] rounded-md border border-slate-200 bg-white p-3 text-center text-sm text-slate-400 shadow-lg">
          Tidak ditemukan.
        </div>
      )}
    </div>
  )
}
