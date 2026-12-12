import IdentitasProyek from '@/components/proyek/IdentitasProyek'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Project, RabItem } from '@/types/database'
import AiAssist from '@/components/AiAssist'
import EstimatorTabs from '@/components/EstimatorTabs'
import ProjectSettings from '@/components/ProjectSettings'
import AddRabItemForm from '@/components/AddRabItemForm'
import RabItemsTable from '@/components/RabItemsTable'
import type { AhspOption } from '@/components/AhspCombobox'
import { fetchAllRows } from '@/lib/supabase-paginate'
import { deleteProject } from '../actions'
import { ArrowUpRight, Calculator } from 'lucide-react'
import { muatDataHarga } from '@/lib/mesin-harga-data'
import { hitungHarga } from '@/lib/mesin-harga'

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const { data: project } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single<Project>()

  if (!project) notFound()

  const { data: items } = await supabase
    .from('rab_items')
    .select('*')
    .eq('project_id', id)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
    .returns<RabItem[]>()

  type AhspItemRaw = { id: string; code: string | null; name: string; unit: string; unit_price: number; tkdn_percent: number; ahsp_categories: { name: string } | null }
  const ahspItemsRaw = await fetchAllRows<AhspItemRaw>((from, to) =>
    supabase
      .from('ahsp_items')
      .select('id, code, name, unit, unit_price, tkdn_percent, ahsp_categories(name)')
      .order('name', { ascending: true })
      .range(from, to)
      .returns<AhspItemRaw[]>(),
  )

  const ahspItems: AhspOption[] = ahspItemsRaw.map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    unit: a.unit,
    unit_price: a.unit_price,
    tkdn_percent: a.tkdn_percent,
    category_name: a.ahsp_categories?.name ?? null,
  }))

  const rabItems = items ?? []

  const dataHarga = await muatDataHarga(supabase, id)
  const harga = dataHarga ? hitungHarga(dataHarga.baris, dataHarga.extras, dataHarga.set) : null
  const rp = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Math.round(n))
  const statusHarga = harga
    ? {
        aman: { t: 'Margin aman', c: 'bg-emerald-50 text-emerald-700' },
        di_bawah_target: { t: 'Di bawah target', c: 'bg-amber-50 text-amber-700' },
        di_bawah_batas: { t: 'Di bawah batas bawah', c: 'bg-red-50 text-red-700' },
      }[harga.status]
    : null

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <IdentitasProyek id={project.id} name={project.name} client={project.client_name} location={project.location} />
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              project.status === 'active'
                ? 'bg-emerald-50 text-emerald-700'
                : project.status === 'done'
                  ? 'bg-slate-900 text-white'
                  : 'bg-amber-50 text-amber-700'
            }`}
          >
            {{ draft: 'Estimasi', active: 'Produksi', done: 'Selesai', archived: 'Diarsipkan' }[project.status] ?? project.status}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          {[
            {
              judul: '1 · Estimasi & harga',
              links: [
                { href: `/projects/${project.id}/takeoff`, t: 'Take-off Visual 2D/3D', utama: true },
                { href: `/projects/${project.id}/borongan`, t: 'Borongan Tukang' },
                { href: `/projects/${project.id}/volume`, t: 'Backup Volume' },
                { href: `/projects/${project.id}/from-template`, t: 'Template' },
                { href: `/projects/${project.id}/harga`, t: 'Harga & Margin', utama: true },
                { href: `/projects/${project.id}/rks`, t: 'RKS (Syarat & Spesifikasi)' },
                { href: `/projects/${project.id}/quotation`, t: 'Surat Penawaran' },
                { href: `/projects/${project.id}/spk`, t: 'SPK Kontrak' },
              ],
            },
            {
              judul: '2 · Eksekusi',
              links: [
                { href: `/projects/${project.id}/produksi`, t: 'Produksi & Kontrol', utama: true },
                { href: `/projects/${project.id}/manpower/spk`, t: 'SPK Tukang & Bonus' },
                { href: `/projects/${project.id}/tambah-kurang`, t: 'Tambah Kurang' },
                { href: `/projects/${project.id}/bast`, t: 'BAST Serah Terima' },
                { href: `/projects/${project.id}/laporan-harian`, t: 'Laporan Harian' },
                { href: `/projects/${project.id}/purchasing`, t: 'Purchasing' },
                { href: `/projects/${project.id}/warehouse`, t: 'Gudang' },
              ],
            },
          ].map((g) => (
            <div key={g.judul} className="glass rounded-[24px] p-3">
              <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{g.judul}</p>
              <div className="flex flex-wrap gap-1.5">
                {g.links.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className={`rounded-full px-3.5 py-2 text-sm font-medium transition ${
                      l.utama ? 'bg-slate-900 text-white hover:bg-slate-800' : 'bg-white/80 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {l.t}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/projects/${project.id}/manpower`} className="text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline">
            Rencana Tenaga Kerja
          </Link>
          <span className="text-slate-300">·</span>
          <a href={`/api/projects/${project.id}/export`} className="text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline">
            Export Excel
          </a>
          <span className="text-slate-300">·</span>
          <form action={deleteProject}>
            <input type="hidden" name="id" value={project.id} />
            <button className="text-red-500 underline-offset-4 hover:underline">Hapus Proyek</button>
          </form>
        </div>
      </div>

      {harga && statusHarga && (
        <Link
          href={`/projects/${project.id}/harga`}
          className="group flex flex-wrap items-center gap-x-8 gap-y-3 rounded-[28px] bg-slate-900 p-5 text-white shadow-[0_24px_50px_-28px_rgba(20,20,18,0.8)] transition hover:-translate-y-0.5"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-500 shadow-[var(--shadow-glow)]">
            <Calculator size={19} />
          </span>
          <div>
            <p className="text-xs text-white/60">Harga jual sebelum PPN</p>
            <p className="text-xl font-semibold">{rp(harga.harga_jual)}</p>
          </div>
          <div>
            <p className="text-xs text-white/60">HPP + overhead</p>
            <p className="text-xl font-semibold">{rp(harga.total_biaya)}</p>
          </div>
          <div>
            <p className="text-xs text-white/60">Margin bersih</p>
            <p className="text-xl font-semibold">
              {harga.margin_pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusHarga.c}`}>{statusHarga.t}</span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900">
            Atur Harga &amp; Margin <ArrowUpRight size={15} />
          </span>
        </Link>
      )}

      <ProjectSettings
        projectId={project.id}
        ppnPercent={project.ppn_percent}
        overheadPercent={project.overhead_percent}
        tahunAnggaran={project.tahun_anggaran}
      />

      <EstimatorTabs projectId={project.id} ahspItems={ahspItems} />

      <AiAssist />

      <AddRabItemForm projectId={project.id} ahspItems={ahspItems} />

      <RabItemsTable projectId={project.id} items={rabItems} ppnPercent={project.ppn_percent} />
    </div>
  )
}
