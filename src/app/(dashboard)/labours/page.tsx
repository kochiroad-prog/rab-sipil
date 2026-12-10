import AlurMenu from '@/components/proyek/AlurMenu'
import { createClient } from '@/lib/supabase/server'
import type { Labour, WorkActivity } from '@/types/database'
import TenagaKerjaClient, { type RekamJejak } from '@/components/TenagaKerjaClient'
import { aktivitasEfektif } from '@/lib/tenaga-kerja'

export const metadata = { title: 'Tenaga Kerja' }

export default async function LaboursPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [{ data: labours }, { data: activities }, { data: spk }, { data: borongan }] = await Promise.all([
    supabase.from('labours').select('*').order('name').returns<Labour[]>(),
    supabase.from('work_activities').select('*').order('kategori_pekerjaan').order('activity_name').returns<WorkActivity[]>(),
    supabase.from('manpower_spk').select('labour_id, grand_total, status, created_at, projects(name)').not('labour_id', 'is', null),
    supabase.from('borongan_sheets').select('labour_id').not('labour_id', 'is', null),
  ])

  // Rekam jejak hanya disodorkan — jumlah SPK, nilai kontrak, proyek terakhir. Tidak menghakimi.
  const jejak: Record<string, RekamJejak> = {}
  for (const s of spk ?? []) {
    if (!s.labour_id || s.status === 'cancelled') continue
    const j = (jejak[s.labour_id] ??= { spk: 0, nilai: 0, borongan: 0, proyekTerakhir: null, terakhir: null })
    j.spk++
    j.nilai += Number(s.grand_total ?? 0)
    if (!j.terakhir || s.created_at > j.terakhir) {
      j.terakhir = s.created_at
      const p = s.projects as unknown as { name: string } | null
      j.proyekTerakhir = p?.name ?? null
    }
  }
  for (const b of borongan ?? []) {
    if (!b.labour_id) continue
    const j = (jejak[b.labour_id] ??= { spk: 0, nilai: 0, borongan: 0, proyekTerakhir: null, terakhir: null })
    j.borongan++
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Tenaga Kerja</h1>
        <AlurMenu langkah={[{ t: 'Tukang & upah', ini: true }, { t: 'Borongan / AI Manpower', href: '/projects' }, { t: 'SPK & termin', href: '/upah-kerja' }, { t: 'Bayar upah', href: '/keuangan' }]} />
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Data tukang, mandor, dan kenek untuk SPK, borongan, dan pembayaran upah — plus tabel produktivitas yang dipakai AI
          Manpower menyusun tim per proyek.
        </p>
      </div>
      <TenagaKerjaClient labours={labours ?? []} aktivitas={aktivitasEfektif(activities ?? [])} jejak={jejak} userId={user?.id} />
    </div>
  )
}
