'use client'

/**
 * Simbol denah per preset — bentuknya yang membedakan, bukan cuma warnanya.
 * Mengikuti simbol gambar kerja yang lazim (lampu = lingkaran silang, stop kontak
 * = setengah lingkaran berkaki, pintu = daun + busur bukaan, dst.) supaya estimator
 * langsung tahu titik apa yang ada di gambar. Ukuran tetap di layar (dibagi skala).
 */
import { useState, type ReactNode } from 'react'
import { PRESET_BY_KEY, paramEfektif, type MarkPustaka } from '@/lib/takeoff-pustaka'
import { ukuranBukaan } from '@/lib/takeoff-bukaan'

/** Lebar nyata (m) pintu/jendela/bouvenlight dari parameternya. */
export function lebarBukaan(m: { preset?: string | null }) {
  const pr = m.preset ? PRESET_BY_KEY.get(m.preset) : undefined
  if (!pr) return null
  return ukuranBukaan(m.preset!, paramEfektif(m as MarkPustaka, pr))?.lebar ?? null
}

type Props = { preset: string | null | undefined; x: number; y: number; s: number; warna: string; aktif?: boolean; sudut?: number; lebarPx?: number }

export function SimbolTitik({ preset, x, y, s, warna, aktif, sudut = 0, lebarPx }: Props) {
  const k = 1 / s
  const st = { stroke: warna, strokeWidth: aktif ? 2.6 : 1.8, vectorEffect: 'non-scaling-stroke' as const, fill: 'none' }
  const isi = { fill: warna, stroke: 'none' }
  const latar = <circle r={13} fill="#fff" fillOpacity={0.92} stroke={aktif ? '#fd6701' : warna} strokeWidth={aktif ? 2.5 : 1} vectorEffect="non-scaling-stroke" />

  // Pintu & jendela digambar selebar ukuran nyatanya bila skala diketahui.
  if ((preset === 'pintu' || preset === 'jendela' || preset === 'boven') && lebarPx && lebarPx > 4) {
    const w = lebarPx
    return (
      <g transform={`translate(${x} ${y}) rotate(${(sudut * 180) / Math.PI})`}>
        <rect x={-w / 2} y={-4 * k} width={w} height={8 * k} fill="#fff" stroke={warna} strokeWidth={aktif ? 2.6 : 1.6} vectorEffect="non-scaling-stroke" />
        {preset === 'pintu' ? (
          <>
            <line x1={-w / 2} y1={0} x2={-w / 2} y2={-w} stroke={warna} strokeWidth={aktif ? 3 : 2.2} vectorEffect="non-scaling-stroke" />
            <path d={`M ${-w / 2} ${-w} A ${w} ${w} 0 0 1 ${w / 2} 0`} {...st} strokeDasharray="5 4" />
          </>
        ) : preset === 'jendela' ? (
          <>
            <line x1={-w / 2} y1={0} x2={w / 2} y2={0} stroke={warna} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
            <line x1={0} y1={-4 * k} x2={0} y2={4 * k} stroke={warna} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
          </>
        ) : (
          [-0.25, 0, 0.25].map((f) => <line key={f} x1={w * f - 3 * k} y1={-4 * k} x2={w * f + 3 * k} y2={4 * k} stroke={warna} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />)
        )}
      </g>
    )
  }

  let ikon: ReactNode
  switch (preset) {
    case 'titik_lampu':
      ikon = (
        <>
          <circle r={8} {...st} />
          <path d="M -5.6 -5.6 L 5.6 5.6 M 5.6 -5.6 L -5.6 5.6" {...st} />
        </>
      )
      break
    case 'stop_kontak':
      ikon = (
        <>
          <path d="M -8 3 A 8 8 0 0 1 8 3 Z" {...isi} />
          <path d="M -8 3 L 8 3 M -4 3 L -4 9 M 4 3 L 4 9" {...st} />
        </>
      )
      break
    case 'saklar':
      ikon = (
        <>
          <circle r={4} {...isi} />
          <path d="M 3 -3 L 9 -9 L 12 -6" {...st} />
        </>
      )
      break
    case 'panel_listrik':
      ikon = (
        <>
          <rect x={-9} y={-6} width={18} height={12} {...st} />
          <path d="M -9 6 L 9 -6 L 9 6 Z" {...isi} />
        </>
      )
      break
    case 'titik_air':
      ikon = (
        <>
          <path d="M 0 -9 C 5 -2 6 1 6 3 A 6 6 0 0 1 -6 3 C -6 1 -5 -2 0 -9 Z" {...isi} />
        </>
      )
      break
    case 'sanitair':
      ikon = (
        <>
          <rect x={-7} y={-10} width={14} height={5} rx={1} {...st} />
          <ellipse cx={0} cy={3} rx={6} ry={7} {...st} />
        </>
      )
      break
    case 'septictank':
      ikon = (
        <>
          <rect x={-9} y={-7} width={18} height={14} {...st} />
          <circle r={3.5} {...isi} />
        </>
      )
      break
    case 'ac_split':
      ikon = (
        <>
          <rect x={-10} y={-5} width={20} height={10} rx={2} {...st} />
          <text y={3.5} textAnchor="middle" fontSize={8} fontWeight={700} fill={warna}>
            AC
          </text>
        </>
      )
      break
    case 'exhaust':
      ikon = (
        <>
          <circle r={8} {...st} />
          <path d="M 0 0 C 0 -6 5 -6 5 -3 Z M 0 0 C 6 0 6 5 3 5 Z M 0 0 C 0 6 -5 6 -5 3 Z M 0 0 C -6 0 -6 -5 -3 -5 Z" {...isi} />
        </>
      )
      break
    case 'pompa':
      ikon = (
        <>
          <circle r={8.5} {...st} />
          <text y={3.5} textAnchor="middle" fontSize={10} fontWeight={800} fill={warna}>
            P
          </text>
        </>
      )
      break
    case 'kolom':
      ikon = (
        <>
          <rect x={-7} y={-7} width={14} height={14} {...isi} />
          <path d="M -7 7 L 7 -7" stroke="#fff" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
        </>
      )
      break
    case 'kolom_pagar':
      ikon = (
        <>
          <rect x={-7} y={-7} width={14} height={14} {...st} />
          <path d="M -7 -7 L 7 7 M -7 7 L 7 -7" {...st} />
        </>
      )
      break
    case 'pintu_pagar':
      ikon = (
        <>
          <path d="M -10 6 L -10 -6 M 10 6 L 10 -6" {...st} />
          <path d="M -10 -2 L -1 -8 M 10 -2 L 1 -8" {...st} />
          <path d="M -10 6 L 10 6" {...st} strokeDasharray="2 2" />
        </>
      )
      break
    case 'pohon':
      ikon = (
        <>
          <path d="M 0 -9 A 4 4 0 0 1 7 -4 A 4 4 0 0 1 7 4 A 4 4 0 0 1 0 9 A 4 4 0 0 1 -7 4 A 4 4 0 0 1 -7 -4 A 4 4 0 0 1 0 -9 Z" {...st} />
          <circle r={2} {...isi} />
        </>
      )
      break
    case 'lampu_taman':
      ikon = (
        <>
          <circle r={4} {...isi} />
          <path d="M 0 -10 L 0 -7 M 0 7 L 0 10 M -10 0 L -7 0 M 7 0 L 10 0 M -7 -7 L -5 -5 M 5 5 L 7 7 M -7 7 L -5 5 M 5 -5 L 7 -7" {...st} />
        </>
      )
      break
    case 'footplat':
      ikon = (
        <>
          <rect x={-9} y={-9} width={18} height={18} {...st} strokeDasharray="3 2" />
          <rect x={-4} y={-4} width={8} height={8} {...isi} />
        </>
      )
      break
    case 'pintu':
      ikon = (
        <>
          <path d="M -8 8 L -8 -8" {...st} />
          <path d="M -8 -8 A 16 16 0 0 1 8 8" {...st} strokeDasharray="3 2" />
          <path d="M -9 8 L 9 8" {...st} />
        </>
      )
      break
    case 'jendela':
    case 'boven':
      ikon = (
        <>
          <rect x={-10} y={-4} width={20} height={8} {...st} />
          <path d="M -10 0 L 10 0" {...st} />
        </>
      )
      break
    default:
      ikon = <circle r={6} {...isi} />
  }
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      {latar}
      {ikon}
    </g>
  )
}

/** Gaya garis per preset untuk ukuran panjang & dinding. */
export function gayaGaris(preset: string | null | undefined): { dash?: string; lebar: number; ganda?: boolean } {
  switch (preset) {
    case 'pipa_air_bersih':
      return { dash: '10 4', lebar: 3 }
    case 'pipa_air_kotor':
      return { dash: '16 5 3 5', lebar: 4 }
    case 'jalur_kabel':
      return { dash: '2 5', lebar: 3 }
    case 'talang':
      return { dash: '12 3', lebar: 4 }
    case 'pagar_sementara':
      return { dash: '6 3 1 3', lebar: 3 }
    case 'pagar_tembok':
    case 'planter':
      return { lebar: 6, ganda: true }
    case 'pagar_besi':
      return { dash: '8 3 2 3', lebar: 4 }
    case 'pagar_brc':
      return { dash: '4 3', lebar: 4 }
    case 'kanstin':
      return { lebar: 3 }
    case 'saluran':
      return { dash: '14 4', lebar: 5, ganda: true }
    case 'sloof':
    case 'balok':
    case 'pondasi_batu_kali':
      return { lebar: 6, ganda: true }
    case 'dinding_bata':
    case 'dinding_hebel':
      return { lebar: 6, ganda: true }
    case 'partisi_gypsum':
      return { lebar: 4, ganda: true }
    default:
      return { lebar: 3 }
  }
}

/** Legenda kecil simbol yang dipakai di lembar ini. */
export function LegendaSimbol({ items }: { items: { preset: string; label: string; warna: string }[] }) {
  const [buka, setBuka] = useState(false)
  if (!items.length) return null
  if (!buka)
    return (
      <button onClick={() => setBuka(true)} className="flex items-center gap-1 rounded-full bg-white/92 px-3 py-1.5 text-[11px] font-semibold text-slate-600 shadow-lg">
        {items.slice(0, 4).map((it) => (
          <svg key={it.preset} width={18} height={18} viewBox="-13 -13 26 26">
            <SimbolTitik preset={it.preset} x={0} y={0} s={1} warna={it.warna} />
          </svg>
        ))}
        <span className="ml-1">Legenda</span>
      </button>
    )
  return (
    <div className="pointer-events-auto max-h-56 overflow-y-auto rounded-2xl bg-white/92 p-2.5 text-[11px] text-slate-700 shadow-lg backdrop-blur">
      <button onClick={() => setBuka(false)} className="mb-1 flex w-full justify-between font-semibold text-slate-500">
        Legenda <span aria-hidden>×</span>
      </button>
      {items.map((it) => (
        <div key={it.preset} className="flex items-center gap-2 py-0.5">
          <svg width={26} height={26} viewBox="-13 -13 26 26">
            <SimbolTitik preset={it.preset} x={0} y={0} s={1} warna={it.warna} />
          </svg>
          <span>{it.label}</span>
        </div>
      ))}
    </div>
  )
}
