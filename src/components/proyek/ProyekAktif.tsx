'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import type { AlurProyek } from '@/lib/alur-proyek'

/**
 * Proyek yang sedang/terakhir dibuka. Diisi oleh layout proyek (<SetProyekAktif>), dibaca sidebar.
 * Disimpan di localStorage supaya di menu global (Material, PO, …) sidebar tetap bisa
 * menampilkan satu baris "kembali ke proyek".
 */
const KUNCI = 'gostruc:proyek-aktif'
type Ctx = { alur: AlurProyek | null; setAlur: (a: AlurProyek | null) => void }
const ProyekCtx = createContext<Ctx>({ alur: null, setAlur: () => {} })

export function ProyekAktifProvider({ children }: { children: React.ReactNode }) {
  const [alur, setAlurState] = useState<AlurProyek | null>(null)
  useEffect(() => {
    try {
      const s = localStorage.getItem(KUNCI)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (s) setAlurState((x) => x ?? (JSON.parse(s) as AlurProyek))
    } catch {}
  }, [])
  const setAlur = (a: AlurProyek | null) => {
    setAlurState(a)
    try {
      if (a) localStorage.setItem(KUNCI, JSON.stringify(a))
      else localStorage.removeItem(KUNCI)
    } catch {}
  }
  return <ProyekCtx.Provider value={{ alur, setAlur }}>{children}</ProyekCtx.Provider>
}

export const useProyekAktif = () => useContext(ProyekCtx)

/** Dipasang layout proyek: memberi tahu sidebar proyek mana yang dibuka + status terbarunya. */
export function SetProyekAktif({ alur }: { alur: AlurProyek }) {
  const { setAlur } = useProyekAktif()
  const sidik = JSON.stringify(alur)
  useEffect(() => {
    setAlur(JSON.parse(sidik))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sidik])
  return null
}
