/** Gauge busur (arc) ala referensi — server-safe, murni SVG. */
export default function Gauge({
  value,
  color = '#fd6701',
  track = 'rgba(20,20,18,0.07)',
  size = 132,
}: {
  value: number // 0..100
  color?: string
  track?: string
  size?: number
}) {
  const v = Math.max(0, Math.min(100, value))
  const r = 52
  const cx = 64
  const cy = 64
  const start = 225
  const sweep = 270
  const polar = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  }
  const arc = (from: number, to: number) => {
    const [x1, y1] = polar(from)
    const [x2, y2] = polar(to)
    const large = to - from > 180 ? 1 : 0
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`
  }
  const end = start + (sweep * v) / 100
  const [kx, ky] = polar(end)
  const id = `g${Math.round(v * 10)}${color.replace(/[^a-z0-9]/gi, '')}`

  return (
    <svg width={size} height={size} viewBox="0 0 128 128" className="shrink-0">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={color} stopOpacity="0.55" />
          <stop offset="100%" stopColor={color} />
        </linearGradient>
      </defs>
      <path d={arc(start, start + sweep)} fill="none" stroke={track} strokeWidth="11" strokeLinecap="round" />
      {v > 0 && (
        <path d={arc(start, end)} fill="none" stroke={`url(#${id})`} strokeWidth="11" strokeLinecap="round" />
      )}
      {v > 0 && <circle cx={kx} cy={ky} r="7.5" fill="white" stroke={color} strokeWidth="3.5" />}
    </svg>
  )
}
