import Image from 'next/image'
import { Calculator, ScanLine, Sparkles } from 'lucide-react'
import BuildingScene from '@/components/three/BuildingScene'

/** Kerangka halaman login/daftar: scene 3D di kiri, kartu form glass di kanan. */
export default function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="relative flex min-h-screen flex-1 overflow-hidden">
      {/* Panel 3D */}
      <div className="relative hidden flex-1 flex-col lg:flex">
        <BuildingScene
          variant="auth"
          className="absolute inset-0 [mask-image:linear-gradient(to_right,black_70%,transparent),linear-gradient(to_bottom,transparent,black_12%)] [mask-composite:intersect]" shiftX={0.16} shiftY={-0.1} zoomOut={1.18} />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[60%] bg-gradient-to-r from-[#f1f2ee] via-[#f1f2ee]/60 to-transparent" />
        <div className="relative z-10 flex h-full flex-col p-10 xl:p-14">
          <Image src="/brand/gostruc-logo.png" alt="GoStruc Construction" width={170} height={54} priority className="h-12 w-auto self-start" />
          <h1 className="mt-14 max-w-[520px] animate-rise text-[64px] font-medium leading-[0.98] tracking-[-0.045em] text-slate-900 xl:text-[76px]">
            Smart
            <br />
            <span className="text-gradient-brand">Construction</span>
          </h1>
          <p className="mt-5 max-w-[380px] animate-rise text-[15px] leading-relaxed text-slate-600 [animation-delay:120ms]">
            GoStruc membantu kontraktor menghitung RAB, AHSP, purchasing, dan tenaga kerja dalam satu
            platform — lebih cepat, akurat, dan terukur.
          </p>
          <div className="mt-auto flex flex-wrap gap-2.5">
            {[
              { icon: Sparkles, label: 'AI Estimator' },
              { icon: ScanLine, label: 'Take-off volume otomatis' },
              { icon: Calculator, label: 'AHSP 2026' },
            ].map(({ icon: Icon, label }) => (
              <span key={label} className="glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-slate-700">
                <Icon size={15} className="text-brand-500" /> {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Panel form */}
      <div className="relative z-10 flex w-full items-center justify-center p-4 sm:p-8 lg:w-[540px] lg:p-10">
        <div className="glass w-full max-w-[440px] animate-rise rounded-[36px] p-7 sm:p-10">
          <Image src="/brand/gostruc-logo.png" alt="GoStruc" width={140} height={45} className="mb-8 h-10 w-auto lg:hidden" />
          <h2 className="text-[32px] font-medium leading-tight tracking-[-0.03em] text-slate-900">{title}</h2>
          <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}

export const authInput =
  'mt-1.5 w-full rounded-2xl border border-slate-900/10 bg-white/80 px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400'
export const authLabel = 'block text-sm font-medium text-slate-700'
export const authButton =
  'group flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 py-3.5 text-[15px] font-semibold text-white shadow-[0_14px_30px_-14px_rgba(20,20,18,0.8)] transition hover:bg-slate-800'
