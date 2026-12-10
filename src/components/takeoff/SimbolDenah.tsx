'use client'

/**
 * Simbol denah per preset — bentuknya yang membedakan, bukan cuma warnanya.
 * Mengikuti simbol gambar kerja yang lazim (lampu = lingkaran silang, stop kontak
 * = setengah lingkaran berkaki, pintu = daun + busur bukaan, dst.) supaya estimator
 * langsung tahu titik apa yang ada di gambar. Ukuran tetap di layar (dibagi skala).
 */
import { useState, type ReactNode } from 'react'
import { PRESET_BY_KEY, dasarPreset, paramEfektif, type MarkPustaka } from '@/lib/takeoff-pustaka'
import { ukuranBukaan } from '@/lib/takeoff-bukaan'

/** Lebar nyata (m) pintu/jendela/bouvenlight dari parameternya. */
export function lebarBukaan(m: { preset?: string | null }) {
  const pr = m.preset ? PRESET_BY_KEY.get(m.preset) : undefined
  if (!pr) return null
  return ukuranBukaan(m.preset!, paramEfektif(m as MarkPustaka, pr))?.lebar ?? null
}

type Props = { preset: string | null | undefined; x: number; y: number; s: number; warna: string; aktif?: boolean; sudut?: number; lebarPx?: number }

export function SimbolTitik({ preset: presetAsli, x, y, s, warna, aktif, sudut = 0, lebarPx }: Props) {
  const preset = dasarPreset(presetAsli)
  const k = 1 / s
  const st = { stroke: warna, strokeWidth: aktif ? 2.6 : 1.8, vectorEffect: 'non-scaling-stroke' as const, fill: 'none' }
  const isi = { fill: warna, stroke: 'none' }
  const latar = <circle r={13} fill="#fff" fillOpacity={0.92} stroke={aktif ? '#fd6701' : warna} strokeWidth={aktif ? 2.5 : 1} vectorEffect="non-scaling-stroke" />

  if (preset === 'tangga_putar' && lebarPx && lebarPx > 6) {
    const r = lebarPx / 2
    return (
      <g transform={`translate(${x} ${y})`}>
        <circle r={r} fill="#fff" fillOpacity={0.85} stroke={warna} strokeWidth={aktif ? 2.6 : 1.6} vectorEffect="non-scaling-stroke" />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2
          return <line key={i} x1={Math.cos(a) * r * 0.12} y1={Math.sin(a) * r * 0.12} x2={Math.cos(a) * r} y2={Math.sin(a) * r} stroke={warna} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        })}
        <circle r={r * 0.12} fill={warna} />
        <path d={`M ${r * 0.55} 0 A ${r * 0.55} ${r * 0.55} 0 1 1 0 ${-r * 0.55}`} fill="none" stroke={warna} strokeWidth={1.8} vectorEffect="non-scaling-stroke" markerEnd="" />
      </g>
    )
  }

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
    case 'railing':
      return { dash: '2 3', lebar: 4 }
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

/**
 * Simbol tangga di denah: badan tangga selebar ukurannya, garis anak tangga
 * tegak lurus arah naik, dan panah "naik" di ujung atas — seperti gambar kerja.
 */
export function GarisTangga({ points, lebarPx, n, warna, aktif, s }: { points: { x: number; y: number }[]; lebarPx: number; n: number; warna: string; aktif?: boolean; s: number }) {
  if (points.length < 2 || lebarPx <= 0) return null
  const seg = points.slice(1).map((q, i) => ({ a: points[i], b: q, L: Math.hypot(q.x - points[i].x, q.y - points[i].y) }))
  const total = seg.reduce((t, x) => t + x.L, 0)
  if (total <= 0) return null
  const w = lebarPx / 2
  const garis: string[] = []
  const tepi: string[] = []
  for (const sg of seg) {
    const ux = (sg.b.x - sg.a.x) / (sg.L || 1)
    const uy = (sg.b.y - sg.a.y) / (sg.L || 1)
    const nx = -uy * w
    const ny = ux * w
    tepi.push(`M ${sg.a.x + nx} ${sg.a.y + ny} L ${sg.b.x + nx} ${sg.b.y + ny} M ${sg.a.x - nx} ${sg.a.y - ny} L ${sg.b.x - nx} ${sg.b.y - ny}`)
  }
  const a = total / Math.max(1, n)
  for (let i = 0; i <= n; i++) {
    let d = i * a
    for (const sg of seg) {
      if (d <= sg.L + 1e-6) {
        const t = sg.L ? d / sg.L : 0
        const x = sg.a.x + (sg.b.x - sg.a.x) * t
        const y = sg.a.y + (sg.b.y - sg.a.y) * t
        const nx = (-(sg.b.y - sg.a.y) / (sg.L || 1)) * w
        const ny = ((sg.b.x - sg.a.x) / (sg.L || 1)) * w
        garis.push(`M ${x + nx} ${y + ny} L ${x - nx} ${y - ny}`)
        break
      }
      d -= sg.L
    }
  }
  const last = seg[seg.length - 1]
  const ux = (last.b.x - last.a.x) / (last.L || 1)
  const uy = (last.b.y - last.a.y) / (last.L || 1)
  const k = 14 / s
  return (
    <g>
      <path d={tepi.join(' ')} stroke={warna} strokeWidth={aktif ? 3 : 2} vectorEffect="non-scaling-stroke" fill="none" />
      <path d={garis.join(' ')} stroke={warna} strokeOpacity={0.75} strokeWidth={1} vectorEffect="non-scaling-stroke" fill="none" />
      <polyline points={points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={warna} strokeWidth={1.4} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      <path
        d={`M ${last.b.x} ${last.b.y} L ${last.b.x - ux * k - uy * k * 0.6} ${last.b.y - uy * k + ux * k * 0.6} L ${last.b.x - ux * k + uy * k * 0.6} ${last.b.y - uy * k - ux * k * 0.6} Z`}
        fill={warna}
      />
      <text x={points[0].x} y={points[0].y} dy={-6 / s} fontSize={10 / s} fontWeight={700} fill={warna} stroke="#fff" strokeWidth={3 / s} paintOrder="stroke" textAnchor="middle">
        naik
      </text>
    </g>
  )
}

/** Lebar badan tangga (px) & jumlah anak tangga untuk simbol denah. */
export function ukuranTangga2d(m: { preset?: string | null; params?: Record<string, number> | null }, ppm: number | null) {
  if (!ppm || (m.preset !== 'tangga_beton' && m.preset !== 'tangga_besi')) return null
  const pr = PRESET_BY_KEY.get(m.preset)
  if (!pr) return null
  const p = paramEfektif(m as MarkPustaka, pr)
  return { lebarPx: (p.lebar || 1) * ppm, n: Math.max(2, Math.ceil((p.tinggi_naik || 3.5) / Math.max(0.1, p.optrede || 0.17))) }
}

/** Diameter tangga putar (px). */
export function diameterTanggaPutar(m: { preset?: string | null; params?: Record<string, number> | null }, ppm: number | null) {
  if (!ppm || m.preset !== 'tangga_putar') return undefined
  const pr = PRESET_BY_KEY.get('tangga_putar')!
  return (paramEfektif(m as MarkPustaka, pr).diameter || 1.6) * ppm
}
