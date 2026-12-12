'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import ProyekNav from './proyek/ProyekNav'
import { useProyekAktif } from './proyek/ProyekAktif'
import { NAV, isActivePath } from './nav-items'

const LIPAT_KEY = 'gostruc:sidebar-lipat'

type SidebarProps = {
  pathname: string
  collapsed?: boolean
  onToggleCollapse?: () => void
  onNavigate?: () => void
  logoutAction: () => void
}

/** Panel navigasi samping GoStruc — glass panel melayang, bisa diciutkan jadi icon rail. */
export default function Sidebar({
  pathname,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  logoutAction,
}: SidebarProps) {
  // Grup menu global bisa dilipat (diingat per perangkat). Saat berada di dalam proyek,
  // grup yang tidak berisi halaman aktif terlipat secara bawaan supaya menu proyek lega.
  const { alur } = useProyekAktif()
  const diProyek = !!alur && pathname.startsWith(`/projects/${alur.id}`)
  const [lipat, setLipat] = useState<Record<string, boolean>>({})
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLipat(JSON.parse(localStorage.getItem(LIPAT_KEY) ?? '{}'))
    } catch {}
  }, [])
  const ubahLipat = (g: string, nilai: boolean) =>
    setLipat((x) => {
      const n = { ...x, [g]: nilai }
      try {
        localStorage.setItem(LIPAT_KEY, JSON.stringify(n))
      } catch {}
      return n
    })
  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-[28px]">
      {/* Brand */}
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className={`flex h-[76px] shrink-0 items-center ${collapsed ? 'justify-center px-0' : 'px-6'}`}
        aria-label="GoStruc — ke Dashboard"
      >
        {collapsed ? (
          <Image src="/brand/gostruc-mark.png" alt="GoStruc" width={32} height={42} priority className="h-9 w-auto" />
        ) : (
          <Image src="/brand/gostruc-logo.png" alt="GoStruc Construction" width={160} height={51} priority className="h-10 w-auto" />
        )}
      </Link>

      <nav className={`flex flex-1 flex-col gap-4 overflow-y-auto pb-4 ${collapsed ? 'px-3' : 'px-3.5'}`}>
        <ProyekNav pathname={pathname} collapsed={collapsed} onNavigate={onNavigate} />
        {NAV.map((g, gi) => {
          const berisiAktif = g.items.some((it) => isActivePath(pathname, it.href, it.exact))
          const terlipat = !collapsed && !berisiAktif && (lipat[g.group] ?? (diProyek && g.group !== 'Utama'))
          return (
          <div key={g.group}>
            {collapsed ? (
              gi > 0 && <div className="mx-auto mb-3 h-px w-8 bg-slate-900/10" />
            ) : (
              <button
                type="button"
                onClick={() => ubahLipat(g.group, !terlipat)}
                className="flex w-full items-center justify-between px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 hover:text-slate-600"
              >
                {g.group}
                <ChevronDown size={13} className={`transition ${terlipat ? '-rotate-90' : ''}`} />
              </button>
            )}
            {!terlipat && (
            <div className="flex flex-col gap-1">
              {g.items.map(({ href, label, icon: Icon, exact }) => {
                const active = isActivePath(pathname, href, exact)
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    title={collapsed ? label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`group relative flex items-center gap-3 rounded-full p-1 text-[14px] transition-all duration-200 ${
                      collapsed ? 'justify-center' : 'pr-3'
                    } ${
                      active
                        ? 'bg-white font-semibold text-slate-900 shadow-[0_6px_20px_-10px_rgba(20,20,18,0.35)]'
                        : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-900/[0.05] text-slate-600 group-hover:bg-slate-900/[0.08] group-hover:text-slate-900'
                      }`}
                    >
                      <Icon size={17} />
                    </span>
                    {!collapsed && <span className="truncate">{label}</span>}
                    {!collapsed && active && (
                      <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-500 shadow-[0_0_0_4px_rgba(253,103,1,0.15)]" />
                    )}
                    {collapsed && (
                      <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                        {label}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
            )}
          </div>
          )
        })}
      </nav>

      <div className={`flex shrink-0 gap-1.5 border-t border-slate-900/[0.06] p-3 ${collapsed ? 'flex-col items-center' : 'items-center'}`}>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Perlebar menu' : 'Ciutkan menu'}
            aria-label={collapsed ? 'Perlebar menu' : 'Ciutkan menu'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-600 transition hover:bg-slate-900/10 hover:text-slate-900"
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        )}
        <form action={logoutAction} className={collapsed ? '' : 'flex-1'}>
          <button
            title="Keluar"
            className={`flex h-10 items-center gap-2 rounded-full text-sm text-slate-600 transition hover:bg-red-50 hover:text-red-600 ${
              collapsed ? 'w-10 justify-center bg-slate-900/[0.05]' : 'w-full px-3'
            }`}
          >
            <LogOut size={17} />
            {!collapsed && 'Keluar'}
          </button>
        </form>
      </div>
    </div>
  )
}
