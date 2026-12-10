'use client'

import InputAngka from '@/components/InputAngka'

export const rp = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(
    Math.round(Number.isFinite(n) ? n : 0),
  )

export const rpRingkas = (n: number) => {
  const a = Math.abs(n)
  if (a >= 1e9) return `Rp ${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`
  if (a >= 1e6) return `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  if (a >= 1e3) return `Rp ${(n / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`
  return rp(n)
}

export const pctFmt = (n: number, d = 1) =>
  `${(Number.isFinite(n) ? n : 0).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: 0 })}%`

export function Panel({
  title,
  subtitle,
  aksi,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  aksi?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={`glass rounded-[28px] p-5 md:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-slate-500">{subtitle}</p>}
        </div>
        {aksi}
      </div>
      {children}
    </section>
  )
}

export function AngkaInput({
  label,
  value,
  onChange,
  suffix = '%',
  step = 0.5,
  hint,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  suffix?: string
  step?: number
  hint?: string
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <div className="mt-1 flex items-center rounded-2xl border border-slate-900/10 bg-white/90 pr-3 focus-within:border-brand-400 focus-within:shadow-[0_0_0_4px_rgba(253,103,1,0.14)]">
        {/* nominal rupiah bertitik ribuan; persen tetap isian angka biasa */}
        {suffix === 'Rp' ? (
          <InputAngka
            value={Number.isFinite(value) ? value : ''}
            onNilai={(v) => onChange(v === '' ? 0 : Number(v))}
            className="w-full rounded-2xl border-0 bg-transparent px-3 py-2.5 text-sm font-medium text-slate-900 !shadow-none outline-none"
          />
        ) : (
          <input
            type="number"
            inputMode="decimal"
            step={step}
            value={Number.isFinite(value) ? value : ''}
            onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
            className="w-full rounded-2xl border-0 bg-transparent px-3 py-2.5 text-sm font-medium text-slate-900 !shadow-none outline-none"
          />
        )}
        <span className="text-xs text-slate-400">{suffix}</span>
      </div>
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  )
}

export const tombolGelap =
  'inline-flex items-center justify-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50'
export const tombolTerang =
  'inline-flex items-center justify-center gap-2 rounded-full border border-slate-900/10 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50'
export const inputDasar =
  'w-full rounded-2xl border border-slate-900/10 bg-white/90 px-3 py-2.5 text-sm text-slate-900'
