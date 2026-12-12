import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { muatAlurProyek } from '@/lib/alur-proyek'
import { SetProyekAktif } from '@/components/proyek/ProyekAktif'
import FaseProyek from '@/components/proyek/FaseProyek'
import TabUkur from '@/components/proyek/TabUkur'

/**
 * Semua halaman proyek: bilah 4 fase + (di halaman ukur) tab Ukur volume. Menu langkah
 * per fase ada di sidebar (ProyekNav), diisi lewat <SetProyekAktif>.
 */
export default async function ProyekLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const alur = await muatAlurProyek(supabase, id)
  if (!alur) return <>{children}</>
  const [takeoff, borongan] = await Promise.all([
    supabase.from('takeoff_marks').select('id', { count: 'exact', head: true }).eq('project_id', id),
    supabase.from('borongan_sheets').select('id', { count: 'exact', head: true }).eq('project_id', id),
  ])

  return (
    <div className="space-y-4">
      <SetProyekAktif alur={alur} />
      <FaseProyek alur={alur} />
      <Suspense>
        <TabUkur projectId={id} jumlah={{ takeoff: takeoff.count ?? 0, borongan: borongan.count ?? 0 }} />
      </Suspense>
      {children}
    </div>
  )
}
