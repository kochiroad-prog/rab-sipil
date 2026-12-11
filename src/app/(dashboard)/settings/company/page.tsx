import { createClient } from '@/lib/supabase/server'
import type { CompanyProfile } from '@/types/database'
import KopSuratForm from '@/components/KopSuratForm'

export default async function CompanySettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('company_profile')
    .select('*')
    .eq('owner_id', user?.id ?? '')
    .maybeSingle<CompanyProfile>()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Profil Perusahaan &amp; Kop Surat</h1>
        <p className="mt-1 text-sm text-slate-500">
          Dipakai sebagai kop di semua dokumen: Surat Penawaran, Purchase Order, SPK, dan PDF Take-off — di layar maupun di PDF.
        </p>
      </div>
      <KopSuratForm userId={user?.id ?? ''} profil={profile} />
    </div>
  )
}
