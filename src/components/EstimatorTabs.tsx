'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Box, Camera, FileCode2, Ruler } from 'lucide-react'
import VisionEstimator from '@/components/VisionEstimator'
import DxfImporter from '@/components/DxfImporter'
import SkpImporter from '@/components/SkpImporter'
import type { AhspOption } from '@/components/AhspCombobox'

type ProjectOpt = { id: string; name: string }
type Mode = 'takeoff' | 'foto' | 'dxf' | 'skp'

const TABS: { key: Mode; label: string; ket: string; icon: React.ElementType }[] = [
  { key: 'takeoff', label: 'Take-off Visual 2D/3D', ket: 'Ukur di atas denah PDF/gambar — paling akurat', icon: Ruler },
  { key: 'dxf', label: 'File CAD (DXF)', ket: 'Baca layer & geometri dari AutoCAD', icon: FileCode2 },
  { key: 'skp', label: 'SketchUp (SKP)', ket: 'Eksperimental — baca model 3D', icon: Box },
  { key: 'foto', label: 'Foto lapangan (AI)', ket: 'Draf cepat dari foto — perlu diverifikasi', icon: Camera },
]

export default function EstimatorTabs({
  projectId,
  projects,
  ahspItems,
}: {
  projectId?: string
  projects?: ProjectOpt[]
  ahspItems: AhspOption[]
}) {
  const [mode, setMode] = useState<Mode>('takeoff')

  return (
    <div>
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setMode(t.key)}
            className={`flex items-start gap-3 rounded-[22px] p-4 text-left transition ${
              mode === t.key ? 'bg-slate-900 text-white shadow-lg' : 'glass text-slate-700 hover:bg-white'
            }`}
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${mode === t.key ? 'bg-brand-500' : 'bg-slate-900/[0.05]'}`}>
              <t.icon size={17} />
            </span>
            <span>
              <span className="block text-sm font-semibold">{t.label}</span>
              <span className={`block text-xs ${mode === t.key ? 'text-white/60' : 'text-slate-500'}`}>{t.ket}</span>
            </span>
          </button>
        ))}
      </div>

      {mode === 'takeoff' && (
        <div className="glass rounded-[28px] p-6">
          <p className="text-lg font-semibold text-slate-900">Take-off Visual dikerjakan per proyek</p>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Unggah denah (ekspor PDF/PNG dari SketchUp atau AutoCAD), kalibrasi sekali, lalu ukur dinding, lantai, plat,
            dan titik langsung di atas gambar. Hasilnya tampil sebagai 3D di samping dan dikirim ke RAB per item AHSP.
          </p>
          {projectId ? (
            <Link href={`/projects/${projectId}/takeoff`} className="mt-4 inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
              Buka Take-off Visual <ArrowUpRight size={15} />
            </Link>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(projects ?? []).map((p) => (
                <Link key={p.id} href={`/projects/${p.id}/takeoff`} className="group flex items-center justify-between rounded-2xl bg-white/70 px-4 py-3 text-sm font-medium text-slate-800 hover:bg-white">
                  <span className="truncate">{p.name}</span>
                  <ArrowUpRight size={15} className="shrink-0 text-slate-400 group-hover:text-slate-900" />
                </Link>
              ))}
              {(projects ?? []).length === 0 && <p className="text-sm text-slate-500">Buat proyek dulu.</p>}
            </div>
          )}
        </div>
      )}
      {mode === 'foto' && <VisionEstimator projectId={projectId} projects={projects} ahspItems={ahspItems} />}
      {mode === 'dxf' && <DxfImporter projectId={projectId} projects={projects} ahspItems={ahspItems} />}
      {mode === 'skp' && <SkpImporter projectId={projectId} projects={projects} ahspItems={ahspItems} />}
    </div>
  )
}
