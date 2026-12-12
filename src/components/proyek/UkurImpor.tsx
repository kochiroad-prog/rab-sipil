'use client'

import { useState } from 'react'
import { Box, FileCode2 } from 'lucide-react'
import DxfImporter from '@/components/DxfImporter'
import SkpImporter from '@/components/SkpImporter'
import type { AhspOption } from '@/components/AhspCombobox'

export default function UkurImpor({ projectId, ahspItems }: { projectId: string; ahspItems: AhspOption[] }) {
  const [jenis, setJenis] = useState<'dxf' | 'skp'>('dxf')
  return (
    <div className="space-y-4">
      <div className="inline-flex gap-1 rounded-full bg-slate-900/[0.05] p-1 text-sm font-semibold">
        <button onClick={() => setJenis('dxf')} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 ${jenis === 'dxf' ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>
          <FileCode2 size={14} /> AutoCAD (DXF)
        </button>
        <button onClick={() => setJenis('skp')} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 ${jenis === 'skp' ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>
          <Box size={14} /> SketchUp (SKP) <span className="rounded-full bg-amber-100 px-1.5 text-[10px] text-amber-800">beta</span>
        </button>
      </div>
      {jenis === 'dxf' ? (
        <p className="text-xs text-slate-500">
          Belum punya file? <a href="/demo/demo-rumah-2-lantai.dxf" download className="font-semibold text-brand-600 hover:underline">Unduh contoh DXF</a> (rumah 10×8 m: layer DINDING, LANTAI, KERAMIK_KM, TERAS). Satuan file dibaca otomatis dari header ($INSUNITS).
        </p>
      ) : (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200">
          Beta: pembaca file SketchUp memakai parser pihak ketiga dan belum diuji dengan file proyek nyata. Hasilnya dikelompokkan per nama material permukaan — periksa volumenya sebelum dikirim ke RAB. Untuk hasil pasti, ekspor denah dari SketchUp ke DXF/PDF.
        </p>
      )}
      {jenis === 'dxf' ? <DxfImporter projectId={projectId} ahspItems={ahspItems} /> : <SkpImporter projectId={projectId} ahspItems={ahspItems} />}
    </div>
  )
}
