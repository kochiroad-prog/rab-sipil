import Link from 'next/link'
import {
  ArrowUpRight,
  BrickWall,
  Building2,
  Calculator,
  CircleCheck,
  FileClock,
  HardHat,
  MapPin,
  Package,
  Plus,
  ScanLine,
  Sparkles,
  TrendingUp,
  Truck,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import type { Project } from '@/types/database'
import BuildingScene from '@/components/three/BuildingScene'
import Gauge from '@/components/ui/Gauge'
import MulaiDariSini from '@/components/proyek/MulaiDariSini'

const STATUS_LABEL: Record<Project['status'], string> = {
  draft: 'Draft',
  active: 'Berjalan',
  done: 'Selesai',
  archived: 'Diarsipkan',
}

const STATUS_BADGE: Record<Project['status'], string> = {
  draft: 'bg-amber-50 text-amber-700 ring-amber-200/60',
  active: 'bg-brand-50 text-brand-700 ring-brand-200/60',
  done: 'bg-emerald-50 text-emerald-700 ring-emerald-200/60',
  archived: 'bg-slate-100 text-slate-500 ring-slate-200/60',
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function pct(n: number, total: number) {
  return total > 0 ? Math.round((n / total) * 1000) / 10 : 0
}

function fmtDate(iso: string) {
  const d = new Date(iso)
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`
}

export default async function DashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const head = { count: 'exact' as const, head: true }
  const [
    { data: projects },
    { data: allProjects },
    { count: totalProjects },
    { count: activeProjects },
    { count: draftProjects },
    { count: doneProjects },
    { count: ahspCount },
    { count: materialCount },
    { count: supplierCount },
    { count: labourCount },
  ] = await Promise.all([
    supabase.from('projects').select('*').order('created_at', { ascending: false }).limit(6).returns<Project[]>(),
    supabase.from('projects').select('created_at').returns<Pick<Project, 'created_at'>[]>(),
    supabase.from('projects').select('*', head),
    supabase.from('projects').select('*', head).eq('status', 'active'),
    supabase.from('projects').select('*', head).eq('status', 'draft'),
    supabase.from('projects').select('*', head).eq('status', 'done'),
    supabase.from('ahsp_items').select('*', head),
    supabase.from('materials').select('*', head),
    supabase.from('suppliers').select('*', head),
    supabase.from('labours').select('*', head),
  ])

  // langkah persiapan akun — dibaca dari data, kartu hilang sendiri setelah semua beres
  const [{ data: profil }, { count: nSupplier }, { count: nTukang }, { count: nMatSendiri }, { count: nPenyesuaian }] = await Promise.all([
    supabase.from('company_profile').select('company_name').eq('owner_id', user?.id ?? '').maybeSingle(),
    supabase.from('suppliers').select('id', head),
    supabase.from('labours').select('id', head),
    supabase.from('materials').select('id', head).eq('owner_id', user?.id ?? ''),
    supabase.from('material_overrides').select('material_id', head),
  ])
  const langkahSiap = [
    { judul: 'Profil & kop perusahaan', ket: 'nama, alamat, telepon — kop semua PDF', href: '/settings/company', beres: !!profil?.company_name },
    { judul: 'Harga material', ket: 'sesuaikan harga & merk dengan toko langganan', href: '/materials', beres: (nMatSendiri ?? 0) + (nPenyesuaian ?? 0) > 0 },
    { judul: 'Supplier', ket: 'toko + rekening untuk PO & pembayaran', href: '/suppliers', beres: (nSupplier ?? 0) > 0 },
    { judul: 'Tenaga kerja', ket: 'tukang, mandor, kenek + upah harian', href: '/labours', beres: (nTukang ?? 0) > 0 },
    { judul: 'Proyek pertama', ket: 'unggah denah → take-off → RAB', href: '/projects/new', beres: (totalProjects ?? 0) > 0 },
  ]

  const total = totalProjects ?? 0
  const active = activeProjects ?? 0
  const draft = draftProjects ?? 0
  const done = doneProjects ?? 0

  // Aktivitas: jumlah proyek dibuat per bulan, 12 bulan terakhir
  const now = new Date()
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: BULAN[d.getMonth()], count: 0 }
  })
  for (const p of allProjects ?? []) {
    const d = new Date(p.created_at)
    const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`)
    if (m) m.count++
  }
  const maxMonth = Math.max(1, ...months.map((m) => m.count))
  const last3 = months.slice(-3).reduce((s, m) => s + m.count, 0)
  const prev3 = months.slice(-6, -3).reduce((s, m) => s + m.count, 0)
  const trend = prev3 > 0 ? Math.round(((last3 - prev3) / prev3) * 1000) / 10 : last3 > 0 ? 100 : 0

  const featured = projects?.find((p) => p.status === 'active') ?? projects?.[0]
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email?.split('@')[0] ?? ''

  const gauges = [
    { label: 'Proyek Berjalan', value: active, p: pct(active, total), color: '#fd6701', icon: Building2, highlight: true },
    { label: 'Masih Draft', value: draft, p: pct(draft, total), color: '#e5484d', icon: FileClock },
    { label: 'Selesai', value: done, p: pct(done, total), color: '#12a594', icon: CircleCheck },
  ]

  const dbStats = [
    { href: '/ahsp', label: 'Item AHSP', value: ahspCount ?? 0, icon: Calculator },
    { href: '/materials', label: 'Material', value: materialCount ?? 0, icon: BrickWall },
    { href: '/suppliers', label: 'Supplier', value: supplierCount ?? 0, icon: Truck },
    { href: '/labours', label: 'Tenaga Kerja', value: labourCount ?? 0, icon: HardHat },
  ]

  return (
    <div className="space-y-6">
      <MulaiDariSini langkah={langkahSiap} />

      {/* ================= HERO ================= */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="relative min-h-[780px] overflow-hidden rounded-[36px] md:min-h-[560px]">
          {/* 3D */}
          <BuildingScene
            className="absolute inset-x-0 bottom-0 h-[380px] md:inset-0 md:h-auto"
            shiftX={0.26}
            shiftY={0.02}
            zoomOut={1.12}
          />
          <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[55%] bg-gradient-to-r from-[#f1f2ee] via-[#f1f2ee]/70 to-transparent md:block" />

          {/* Copy */}
          <div className="relative z-10 flex h-full max-w-[460px] flex-col p-6 md:p-10">
            <span className="glass inline-flex w-fit animate-rise items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-slate-700">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500 shadow-[0_0_0_4px_rgba(253,103,1,0.18)]" />
              Halo, {name}
            </span>
            <h1 className="mt-6 animate-rise text-[44px] font-medium leading-[0.98] tracking-[-0.045em] text-slate-900 [animation-delay:80ms] md:text-[68px]">
              Smart
              <br />
              <span className="text-gradient-brand">Estimation</span>
            </h1>
            <p className="mt-5 max-w-[340px] animate-rise text-[15px] leading-relaxed text-slate-600 [animation-delay:160ms]">
              Hitung RAB, AHSP, dan kebutuhan material proyek konstruksi lebih cepat — dibantu AI dan
              take-off volume otomatis.
            </p>
            <div className="mt-7 flex animate-rise flex-wrap gap-2.5 [animation-delay:240ms]">
              <Link
                href="/projects/new"
                className="inline-flex items-center gap-2 rounded-full bg-slate-900 py-3 pl-4 pr-5 text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(20,20,18,0.7)] transition hover:bg-slate-800"
              >
                <Plus size={17} /> Proyek Baru
              </Link>
              <Link
                href="/estimator"
                className="glass inline-flex items-center gap-2 rounded-full py-3 pl-4 pr-5 text-sm font-semibold text-slate-800 transition hover:bg-white"
              >
                <Sparkles size={17} className="text-brand-500" /> AI Estimator
              </Link>
            </div>

            <div className="mt-auto hidden items-center gap-2 pt-10 text-xs text-slate-500 md:flex">
              <ScanLine size={15} className="text-brand-500" />
              AI take-off volume · AHSP 2026 · Purchasing otomatis
            </div>
          </div>

          {/* Kartu proyek melayang */}
          {featured && (
            <Link
              href={`/projects/${featured.id}`}
              className="glass-dark group absolute bottom-6 right-6 z-10 w-[min(300px,calc(100%-3rem))] animate-rise rounded-[26px] p-5 shadow-[0_30px_60px_-25px_rgba(0,0,0,0.55)] transition hover:-translate-y-0.5 [animation-delay:500ms] md:bottom-10 md:right-10"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold">{featured.name}</p>
                  <p className="mt-0.5 text-xs text-white/60">Dibuat {fmtDate(featured.created_at)}</p>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 transition group-hover:bg-white group-hover:text-slate-900">
                  <ArrowUpRight size={16} />
                </span>
              </div>
              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="min-w-0 text-xs text-white/70">
                  {featured.client_name && <p className="truncate">{featured.client_name}</p>}
                  {featured.location && (
                    <p className="mt-1 flex items-center gap-1 truncate">
                      <MapPin size={12} /> {featured.location}
                    </p>
                  )}
                </div>
                <span className="shrink-0 rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white">
                  {STATUS_LABEL[featured.status]}
                </span>
              </div>
            </Link>
          )}
        </div>

        {/* Gauge cards */}
        <div className="glass flex flex-col gap-3 rounded-[32px] p-3 sm:grid sm:grid-cols-3 xl:flex">
          {gauges.map((g, i) => (
            <div
              key={g.label}
              className={`relative flex animate-rise items-center justify-between overflow-hidden rounded-[26px] bg-white/80 p-5 [animation-delay:calc(var(--i)*90ms)] ${
                g.highlight ? 'ring-2 ring-brand-400/70 shadow-[0_18px_40px_-24px_rgba(253,103,1,0.8)]' : ''
              }`}
              style={{ ['--i' as string]: i + 1 }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-700">
                    <g.icon size={17} />
                  </span>
                  <span className="text-[15px] font-medium text-slate-800">{g.label}</span>
                </div>
                <p className="mt-4 text-xs text-slate-500">
                  {g.value} dari {total} proyek
                </p>
                <p className="num-display mt-0.5 text-[40px] leading-none text-slate-900">
                  {g.p}
                  <span className="text-2xl">%</span>
                </p>
              </div>
              <div className="-mr-2">
                <Gauge value={g.p} color={g.color} size={112} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ================= BAWAH ================= */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {/* Aktivitas */}
          <div className="glass rounded-[32px] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[15px] font-medium text-slate-800">Aktivitas Proyek</p>
                <p className="mt-0.5 text-xs text-slate-500">Proyek baru per bulan · 12 bulan terakhir</p>
              </div>
              <Link
                href="/laporan"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-900/10 text-slate-600 transition hover:bg-slate-900 hover:text-white"
                title="Laporan"
              >
                <ArrowUpRight size={16} />
              </Link>
            </div>
            <div className="mt-3 flex items-end gap-2">
              <span className="num-display text-5xl text-slate-900">{total}</span>
              <span className="mb-1.5 flex items-center gap-1 text-sm text-slate-600">
                <TrendingUp size={15} className={trend >= 0 ? 'text-emerald-600' : 'rotate-180 text-red-500'} />
                {trend >= 0 ? '+' : ''}
                {trend}% <span className="text-slate-400">vs 3 bln sebelumnya</span>
              </span>
            </div>

            <div className="mt-6 flex h-44 items-end gap-1.5 sm:gap-3">
              {months.map((m, i) => {
                const h = (m.count / maxMonth) * 100
                const recent = i >= 6
                return (
                  <div key={m.key} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-[11px] font-medium text-slate-700 opacity-0 transition group-hover:opacity-100">
                      {m.count}
                    </span>
                    <div className="relative flex w-full flex-1 items-end justify-center">
                      <div className="absolute inset-x-0 bottom-0 top-0 rounded-[12px] bg-slate-900/[0.035]" />
                      <div
                        className={`relative w-full rounded-[12px] transition-all duration-500 group-hover:brightness-110 ${
                          recent
                            ? 'bg-gradient-to-t from-brand-200 via-brand-400 to-brand-500'
                            : 'bg-gradient-to-t from-slate-200 to-slate-300'
                        }`}
                        style={{ height: `${Math.max(h, m.count ? 8 : 3)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">{m.label}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Proyek terbaru */}
          <div className="glass overflow-hidden rounded-[32px]">
            <div className="flex items-center justify-between px-6 pt-6">
              <div>
                <p className="text-[15px] font-medium text-slate-800">Proyek Terbaru</p>
                <p className="mt-0.5 text-xs text-slate-500">Lanjutkan pekerjaan RAB terakhir</p>
              </div>
              <Link
                href="/projects"
                className="rounded-full bg-slate-900/[0.05] px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-900 hover:text-white"
              >
                Lihat semua
              </Link>
            </div>
            {!projects || projects.length === 0 ? (
              <div className="flex flex-col items-center gap-3 p-10 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-500">
                  <Package size={24} />
                </span>
                <p className="text-sm text-slate-500">Belum ada proyek. Yuk buat yang pertama.</p>
                <Link
                  href="/projects/new"
                  className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Buat proyek baru
                </Link>
              </div>
            ) : (
              <ul className="mt-3 p-2">
                {projects.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/projects/${p.id}`}
                      className="group flex items-center gap-4 rounded-[22px] px-4 py-3 transition hover:bg-white"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900/[0.05] text-slate-600 transition group-hover:bg-slate-900 group-hover:text-white">
                        <Building2 size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-900">{p.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {[p.client_name, p.location].filter(Boolean).join(' · ') || fmtDate(p.created_at)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${STATUS_BADGE[p.status]}`}
                      >
                        {STATUS_LABEL[p.status]}
                      </span>
                      <ArrowUpRight
                        size={16}
                        className="hidden shrink-0 text-slate-400 transition group-hover:text-slate-900 sm:block"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Sisi kanan */}
        <div className="space-y-6">
          <Link
            href="/estimator"
            className="group relative block overflow-hidden rounded-[32px] bg-slate-900 p-6 text-white shadow-[0_30px_60px_-30px_rgba(20,20,18,0.8)]"
          >
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-500/40 blur-3xl transition group-hover:bg-brand-500/60" />
            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:28px_28px]" />
            <div className="relative">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-500 shadow-[var(--shadow-glow)]">
                <Sparkles size={19} />
              </span>
              <p className="mt-5 text-2xl font-medium leading-tight tracking-tight">
                AI Estimator
                <br />
                dari gambar kerja
              </p>
              <p className="mt-2 text-sm text-white/60">
                Unggah PDF, DXF, atau SketchUp — biarkan AI menghitung volume & item RAB.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900">
                Mulai estimasi <ArrowUpRight size={15} />
              </span>
            </div>
          </Link>

          <div className="glass rounded-[32px] p-5">
            <p className="px-1 text-[15px] font-medium text-slate-800">Database</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {dbStats.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="group rounded-[22px] bg-white/80 p-4 transition hover:bg-white hover:shadow-[var(--shadow-soft)]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-600 transition group-hover:bg-brand-500 group-hover:text-white">
                    <s.icon size={17} />
                  </span>
                  <p className="num-display mt-3 text-2xl text-slate-900">{s.value.toLocaleString('id-ID')}</p>
                  <p className="text-xs text-slate-500">{s.label}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
