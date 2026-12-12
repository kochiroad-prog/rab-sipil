import IdentitasProyek from '@/components/proyek/IdentitasProyek'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Project, RabItem } from '@/types/database'
import AiAssist from '@/components/AiAssist'
import { muatKontrak } from '@/lib/kontrak-data'
import { LABEL_STATUS_PROYEK, langkahBerikutnya, muatAlurProyek } from '@/lib/alur-proyek'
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
  const hargaHitung = dataHarga ? hitungHarga(dataHarga.baris, dataHarga.extras, dataHarga.set) : null
  // Proyek tanpa pekerjaan belum punya margin — jangan tampil "0% di bawah batas".
  const harga = hargaHitung && hargaHitung.harga_jual > 0 ? hargaHitung : null
  const rp = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Math.round(n))
  const statusHarga = harga
    ? {
        aman: { t: 'Margin aman', c: 'bg-emerald-50 text-emerald-700' },
        di_bawah_target: { t: 'Di bawah target', c: 'bg-amber-50 text-amber-700' },
        di_bawah_batas: { t: 'Di bawah batas bawah', c: 'bg-red-50 text-red-700' },
      }[harga.status]
    : null

  // Ringkasan: angka kontrak & tindakan yang menunggu — dari sumber yang sama dengan menu masing-masing.
  const [kontrak, alur, { data: bastRows }] = await Promise.all([
    muatKontrak(supabase, id),
    muatAlurProyek(supabase, id),
    supabase.from('project_bast').select('progres_pct, nilai_tagihan, status, jenis').eq('project_id', id).neq('status', 'batal'),
  ])
  const progres = Math.max(0, ...(bastRows ?? []).filter((x) => x.jenis !== 'fho').map((x) => Number(x.progres_pct)))
  const ditagih = (bastRows ?? []).filter((x) => x.status === 'ditandatangani').reduce((t, x) => t + Number(x.nilai_tagihan), 0)
  const tindakan = alur ? alur.fase.flatMap((f) => f.langkah).filter((l) => l.status === 'perlu') : []
  const berikut = alur ? langkahBerikutnya(alur) : null
  const perBagian = new Map<string, number>()
  for (const b of harga?.baris ?? []) perBagian.set(b.section, (perBagian.get(b.section) ?? 0) + b.jumlah)
  const st = LABEL_STATUS_PROYEK[project.status] ?? LABEL_STATUS_PROYEK.draft

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <IdentitasProyek id={project.id} name={project.name} client={project.client_name} location={project.location} />
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${st.c}`}>{st.t}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href={`/projects/${id}/${kontrak.sumber === 'spk' ? 'spk' : 'quotation'}`} className="rounded-[22px] bg-slate-900 p-4 text-white transition hover:-translate-y-0.5">
          <p className="text-xs text-white/60">Nilai kontrak</p>
          <p className="num-display mt-1 text-xl">{rp(kontrak.rekap.akhir)}</p>
          <p className="mt-1 text-[11px] text-white/50">{kontrak.sumber === 'spk' ? 'dari SPK kontrak' : kontrak.sumber === 'penawaran' ? 'dari penawaran' : 'dari harga jual RAB'}{kontrak.rekap.tambah - kontrak.rekap.kurang ? ' · termasuk tambah kurang' : ''}</p>
        </Link>
        <Link href={`/projects/${id}/harga`} className="glass rounded-[22px] p-4 transition hover:-translate-y-0.5">
          <p className="text-xs text-slate-500">Margin bersih</p>
          <p className={`num-display mt-1 text-xl ${harga?.status === 'aman' ? 'text-emerald-700' : harga?.status === 'di_bawah_target' ? 'text-amber-700' : 'text-red-600'}`}>
            {harga ? `${harga.margin_pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">{statusHarga?.t ?? 'belum ada RAB'}</p>
        </Link>
        <Link href={`/projects/${id}/bast`} className="glass rounded-[22px] p-4 transition hover:-translate-y-0.5">
          <p className="text-xs text-slate-500">Progres diserahkan</p>
          <p className="num-display mt-1 text-xl text-slate-900">{progres}%</p>
          <p className="mt-1 text-[11px] text-slate-400">menurut BAST</p>
        </Link>
        <Link href={`/projects/${id}/bast`} className="glass rounded-[22px] p-4 transition hover:-translate-y-0.5">
          <p className="text-xs text-slate-500">Sudah ditagih</p>
          <p className="num-display mt-1 text-xl text-slate-900">{rp(ditagih)}</p>
          <p className="mt-1 text-[11px] text-slate-400">BAST ditandatangani</p>
        </Link>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="glass rounded-[24px] p-4">
          <p className="text-sm font-semibold text-slate-900">Perlu tindakan</p>
          {tindakan.length === 0 && !berikut && <p className="mt-2 text-sm text-slate-500">Tidak ada yang menunggu.</p>}
          <div className="mt-2 space-y-1.5">
            {tindakan.map((l) => (
              <Link key={l.kunci} href={l.href} className="flex items-center gap-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm hover:bg-amber-100/70">
                <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                <span className="min-w-0 flex-1"><span className="font-medium text-amber-950">{l.judul}</span> <span className="text-amber-800/80">— {l.ket}</span></span>
                <ArrowUpRight size={15} className="shrink-0 text-amber-700" />
              </Link>
            ))}
            {berikut && berikut.status === 'siap' && (
              <Link href={berikut.href} className="flex items-center gap-3 rounded-2xl bg-brand-50 px-3 py-2 text-sm hover:bg-brand-100/70">
                <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                <span className="min-w-0 flex-1"><span className="font-medium text-brand-900">Berikutnya: {berikut.judul}</span> <span className="text-brand-800/70">— {berikut.ket}</span></span>
                <ArrowUpRight size={15} className="shrink-0 text-brand-700" />
              </Link>
            )}
          </div>
        </div>
        <div className="glass rounded-[24px] p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-900">Nilai per bagian pekerjaan</p>
            <a href="#rab" className="text-xs font-semibold text-brand-600 hover:underline">Ke tabel RAB ↓</a>
          </div>
          {perBagian.size === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Belum ada pekerjaan. Mulai dari <Link href={`/projects/${id}/takeoff`} className="font-semibold text-brand-600">Ukur volume</Link>.</p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {[...perBagian.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([s, n]) => (
                <div key={s} className="text-sm">
                  <div className="flex justify-between gap-2"><span className="truncate text-slate-700">{s}</span><span className="shrink-0 font-medium text-slate-900">{rp(n)}</span></div>
                  <div className="mt-1 h-1 rounded-full bg-slate-900/[0.06]"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(n / Math.max(...perBagian.values())) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <Link href={`/projects/${project.id}/manpower`} className="text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline">Rencana Tenaga Kerja</Link>
        <span className="text-slate-300">·</span>
        <a href={`/api/projects/${project.id}/export`} className="text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline">Export Excel</a>
        <span className="text-slate-300">·</span>
        <form action={deleteProject}>
          <input type="hidden" name="id" value={project.id} />
          <button className="text-red-500 underline-offset-4 hover:underline">Hapus Proyek</button>
        </form>
      </div>

      <div id="rab" className="scroll-mt-24 space-y-6 pt-2">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">RAB &amp; AHSP</h2>
          <p className="text-sm text-slate-500">Daftar pekerjaan, volume, dan harga satuan AHSP.</p>
        </div>
      </div>

      <ProjectSettings
        projectId={project.id}
        ppnPercent={project.ppn_percent}
        overheadPercent={project.overhead_percent}
        tahunAnggaran={project.tahun_anggaran}
      />

      <AiAssist />

      <AddRabItemForm projectId={project.id} ahspItems={ahspItems} />

      <RabItemsTable projectId={project.id} items={rabItems} ppnPercent={project.ppn_percent} />
      </div>
    </div>
  )
}
