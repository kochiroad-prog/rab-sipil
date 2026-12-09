'use client'

import { useState } from 'react'
import { FileDown, Loader2 } from 'lucide-react'
import { buatPdf, type DokumenPdf } from '@/lib/pdf-gostruc'

export default function UnduhPdf({ dokumen, label = 'Unduh PDF', disabled }: { dokumen: DokumenPdf; label?: string; disabled?: boolean }) {
  const [sibuk, setSibuk] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={sibuk || disabled}
        onClick={async () => {
          setSibuk(true)
          setGalat(null)
          try {
            await buatPdf(dokumen)
          } catch (e) {
            setGalat(e instanceof Error ? e.message : 'PDF gagal dibuat')
          } finally {
            setSibuk(false)
          }
        }}
        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
      >
        {sibuk ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
        {label}
      </button>
      {galat && <span className="mt-1 text-xs text-red-600">{galat}</span>}
    </span>
  )
}
