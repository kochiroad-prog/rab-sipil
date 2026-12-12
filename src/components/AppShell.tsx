'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, Building, ChevronDown, LogOut, Menu, Plus, X } from 'lucide-react'
import Sidebar from './Sidebar'
import { ProyekAktifProvider } from './proyek/ProyekAktif'
import { TOP_TABS, isActivePath } from './nav-items'

const COLLAPSE_KEY = 'gostruc:sidebar-collapsed'

function initials(name?: string | null) {
  if (!name) return 'GS'
  const base = name.includes('@') ? name.split('@')[0] : name
  const parts = base.split(/[\s._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || 'GS'
}

function UserMenu({
  userEmail,
  userName,
  logoutAction,
}: {
  userEmail?: string | null
  userName?: string | null
  logoutAction: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Menu akun"
        className="glass flex h-11 items-center gap-1.5 rounded-full p-1 pr-2.5 transition hover:bg-white"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-[13px] font-bold text-white shadow-[var(--shadow-glow)]">
          {initials(userName ?? userEmail)}
        </span>
        <ChevronDown size={15} className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="glass absolute right-0 top-full z-50 mt-2 w-64 animate-rise rounded-3xl p-2">
          <div className="px-3 py-2.5">
            {userName && <p className="truncate text-sm font-semibold text-slate-900">{userName}</p>}
            <p className="truncate text-xs text-slate-500">{userEmail}</p>
          </div>
          <div className="my-1 h-px bg-slate-900/[0.06]" />
          <Link
            href="/settings/company"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-sm text-slate-700 hover:bg-white"
          >
            <Building size={16} /> Profil Perusahaan
          </Link>
          <form action={logoutAction}>
            <button className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-sm text-red-600 hover:bg-red-50">
              <LogOut size={16} /> Keluar
            </button>
          </form>
        </div>
      )}
    </div>
  )
}

export default function AppShell({
  children,
  userEmail,
  userName,
  logoutAction,
}: {
  children: React.ReactNode
  userEmail?: string | null
  userName?: string | null
  logoutAction: () => void
}) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1')
    } catch {}
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false)
  }, [pathname])

  const toggleCollapse = () => {
    setCollapsed((v) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1')
      } catch {}
      return !v
    })
  }

  return (
    <ProyekAktifProvider>
    <div className="relative flex min-h-screen flex-col">
      {/* Sidebar desktop */}
      <aside
        className={`gs-chrome fixed inset-y-0 left-0 z-30 hidden p-4 pr-0 transition-[width] duration-300 ease-out md:block print:hidden ${
          collapsed ? 'w-[100px]' : 'w-[280px]'
        }`}
      >
        <Sidebar
          pathname={pathname}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          logoutAction={logoutAction}
        />
      </aside>

      {/* Drawer mobile */}
      {drawer && (
        <div className="gs-chrome fixed inset-0 z-50 md:hidden print:hidden">
          <div className="absolute inset-0 animate-fade bg-slate-900/30 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-[300px] animate-rise p-3">
            <button
              onClick={() => setDrawer(false)}
              aria-label="Tutup menu"
              className="absolute right-6 top-7 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/5 text-slate-700"
            >
              <X size={18} />
            </button>
            <Sidebar pathname={pathname} onNavigate={() => setDrawer(false)} logoutAction={logoutAction} />
          </div>
        </div>
      )}

      <div
        className={`gs-content flex min-w-0 flex-1 flex-col transition-[padding] duration-300 ease-out ${
          collapsed ? 'md:pl-[100px]' : 'md:pl-[280px]'
        }`}
      >
        {/* Topbar */}
        <header className="gs-chrome sticky top-0 z-20 px-4 pt-4 md:px-8 print:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setDrawer(true)}
              aria-label="Buka menu"
              className="glass flex h-11 w-11 items-center justify-center rounded-full text-slate-700 md:hidden"
            >
              <Menu size={19} />
            </button>
            <Link href="/dashboard" className="md:hidden" aria-label="GoStruc">
              <Image src="/brand/gostruc-logo.png" alt="GoStruc" width={110} height={35} className="h-8 w-auto" />
            </Link>

            <nav className="glass mx-auto hidden items-center gap-1 rounded-full p-1.5 lg:flex">
              {TOP_TABS.map(({ href, label, icon: Icon }) => {
                const active = isActivePath(pathname, href)
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-medium transition-all duration-200 ${
                      active
                        ? 'bg-slate-900 text-white shadow-[0_8px_20px_-8px_rgba(20,20,18,0.6)]'
                        : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                    }`}
                  >
                    {active && <Icon size={16} />}
                    {label}
                  </Link>
                )
              })}
            </nav>

            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              <Link
                href="/projects/new"
                title="Proyek baru"
                className="hidden h-11 items-center gap-2 rounded-full bg-brand-500 pl-3 pr-4 text-sm font-semibold text-white shadow-[var(--shadow-glow)] transition hover:bg-brand-600 sm:flex"
              >
                <Plus size={17} /> Proyek
              </Link>
              <Link
                href="/settings/whatsapp"
                title="Notifikasi"
                className="glass relative flex h-11 w-11 items-center justify-center rounded-full text-slate-700 transition hover:bg-white"
              >
                <Bell size={18} />
                <span className="absolute right-3 top-2.5 h-2 w-2 rounded-full bg-brand-500 ring-2 ring-white" />
              </Link>
              <UserMenu userEmail={userEmail} userName={userName} logoutAction={logoutAction} />
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1440px] px-4 pb-12 pt-6 md:px-8 print:p-0">{children}</div>
        </main>
      </div>
    </div>
    </ProyekAktifProvider>
  )
}
