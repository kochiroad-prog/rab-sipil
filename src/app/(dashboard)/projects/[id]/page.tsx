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
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{project.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {project.client_name ?? 'Tanpa klien'} · {project.location ?? 'Tanpa lokasi'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/projects/${project.id}/volume`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Backup Volume
          </Link>
          <Link
            href={`/projects/${project.id}/from-template`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Terapkan Template
          </Link>
          <Link
            href={`/projects/${project.id}/manpower`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Rencana Tenaga Kerja
          </Link>
          <Link
            href={`/projects/${project.id}/purchasing`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Purchasing
          </Link>
          <Link
            href={`/projects/${project.id}/quotation`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Surat Penawaran
          </Link>
          <Link
            href={`/projects/${project.id}/warehouse`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Gudang Proyek
          </Link>
          <a
            href={`/api/projects/${project.id}/export`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Export Excel
          </a>
          <form action={deleteProject}>
            <input type="hidden" name="id" value={project.id} />
            <button className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50">
              Hapus Proyek
            </button>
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
