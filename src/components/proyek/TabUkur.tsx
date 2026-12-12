'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Calculator, Camera, FileCode2, Ruler, Users } from 'lucide-react'

/**
 * Tab "Ukur volume": satu pintu untuk semua cara mengukur. Muncul di atas halaman
 * Take-off, Borongan, Backup Volume, Template, dan /ukur (impor CAD/SKP & foto AI).
 */
export default function TabUkur({ projectId, jumlah }: { projectId: string; jumlah: { takeoff: number; borongan: number } }) {
  const path = usePathname()
  const qs = useSearchParams()
  const b = `/projects/${projectId}`
  const sisa = path.replace(b, '')
  const diUkur = ['/ukur', '/takeoff', '/borongan', '/volume', '/from-template'].some((c) => sisa.startsWith(c))
  if (!diUkur) return null
  const tab = qs.get('tab')
  const TABS = [
    { href: `${b}/takeoff`, t: 'Take-off denah', ikon: Ruler, aktif: sisa.startsWith('/takeoff') || (sisa.startsWith('/ukur') && !tab), n: jumlah.takeoff },
    { href: `${b}/borongan`, t: 'Borongan tukang', ikon: Users, aktif: sisa.startsWith('/borongan'), n: jumlah.borongan },
    { href: `${b}/ukur?tab=impor`, t: 'Impor CAD / SKP', ikon: FileCode2, aktif: sisa.startsWith('/ukur') && tab === 'impor' },
    { href: `${b}/ukur?tab=foto`, t: 'Foto lapangan AI', ikon: Camera, aktif: sisa.startsWith('/ukur') && tab === 'foto' },
    { href: `${b}/volume`, t: 'Hitung manual', ikon: Calculator, aktif: sisa.startsWith('/volume') || sisa.startsWith('/from-template') },
  ]
  return (
    <div className="flex flex-wrap items-center gap-1.5 print:hidden">
      <span className="mr-1 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">Ukur volume</span>
      {TABS.map((x) => (
        <Link
          key={x.t}
          href={x.href}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition ${x.aktif ? 'bg-slate-900 text-white' : 'bg-white/80 text-slate-600 hover:bg-white hover:text-slate-900'}`}
        >
          <x.ikon size={14} /> {x.t}
          {!!x.n && <span className={`rounded-full px-1.5 text-[10px] ${x.aktif ? 'bg-brand-500 text-white' : 'bg-slate-900/[0.06] text-slate-600'}`}>{x.n}</span>}
        </Link>
      ))}
    </div>
  )
}
