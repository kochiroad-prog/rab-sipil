'use client'

import { useState, useTransition } from 'react'
import { Check, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { CompanyProfile } from '@/types/database'
import { updateCompanyProfile } from '@/app/(dashboard)/settings/company/actions'
import { kopDari } from '@/lib/kop'
import KopSurat from './KopSurat'

type Isi = Record<
  | 'company_name' | 'address' | 'phone' | 'email' | 'logo_url' | 'website' | 'npwp' | 'kota'
  | 'penandatangan' | 'jabatan_penandatangan' | 'bank_nama' | 'bank_rekening' | 'bank_atas_nama' | 'catatan_kaki',
  string
>

export default function KopSuratForm({ userId, profil }: { userId: string; profil: CompanyProfile | null }) {
  const [f, setF] = useState<Isi>({
    company_name: profil?.company_name ?? '',
    address: profil?.address ?? '',
    phone: profil?.phone ?? '',
    email: profil?.email ?? '',
    logo_url: profil?.logo_url ?? '',
    website: profil?.website ?? '',
    npwp: profil?.npwp ?? '',
    kota: profil?.kota ?? '',
    penandatangan: profil?.penandatangan ?? '',
    jabatan_penandatangan: profil?.jabatan_penandatangan ?? '',
    bank_nama: profil?.bank_nama ?? '',
    bank_rekening: profil?.bank_rekening ?? '',
    bank_atas_nama: profil?.bank_atas_nama ?? '',
    catatan_kaki: profil?.catatan_kaki ?? '',
  })
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null)
  const [unggah, setUnggah] = useState(false)
  const [pending, mulai] = useTransition()
  const ubah = (k: keyof Isi) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  async function pilihLogo(file: File) {
    if (!file.type.startsWith('image/')) return setPesan({ ok: false, t: 'Logo harus berupa gambar (PNG/JPG).' })
    if (file.size > 2 * 1024 * 1024) return setPesan({ ok: false, t: 'Ukuran logo maksimal 2 MB.' })
    setUnggah(true)
    setPesan(null)
    const supabase = createClient()
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
    const path = `${userId}/logo-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('kop-surat').upload(path, file, { upsert: true, contentType: file.type })
    setUnggah(false)
    if (error) return setPesan({ ok: false, t: `Gagal mengunggah logo: ${error.message}` })
    const url = supabase.storage.from('kop-surat').getPublicUrl(path).data.publicUrl
    setF((x) => ({ ...x, logo_url: url }))
    setPesan({ ok: true, t: 'Logo terunggah — tekan Simpan supaya dipakai di dokumen.' })
  }

  const simpan = () =>
    mulai(async () => {
      const fd = new FormData()
      for (const [k, v] of Object.entries(f)) fd.set(k, v)
      const r = await updateCompanyProfile(fd)
      setPesan(r.ok ? { ok: true, t: 'Tersimpan. Kop baru dipakai di semua dokumen.' } : { ok: false, t: r.error ?? 'Gagal menyimpan' })
    })

  const input = 'mt-1 w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm'
  // fungsi biasa, BUKAN komponen: komponen yang didefinisikan di dalam render dipasang ulang
  // tiap ketikan dan kursor lepas dari kolomnya.
  const lbl = (t: string, k: keyof Isi, ph?: string, area?: boolean) => (
    <label key={k} className="block">
      <span className="text-xs font-medium text-slate-600">{t}</span>
      {area ? (
        <textarea value={f[k]} onChange={ubah(k)} placeholder={ph} rows={2} className={input} />
      ) : (
        <input value={f[k]} onChange={ubah(k)} placeholder={ph} className={input} />
      )}
    </label>
  )

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-5 rounded-[24px] bg-white/80 p-6 shadow-sm">
        <section>
          <p className="text-sm font-semibold text-slate-900">Logo</p>
          <div className="mt-2 flex items-center gap-4">
            <div className="flex h-20 w-44 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50">
              {f.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.logo_url} alt="Logo" className="max-h-16 max-w-[160px] object-contain" />
              ) : (
                <span className="text-xs text-slate-400">Belum ada logo</span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
                {unggah ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {f.logo_url ? 'Ganti logo' : 'Unggah logo'}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && pilihLogo(e.target.files[0])} />
              </label>
              {f.logo_url && (
                <button onClick={() => setF({ ...f, logo_url: '' })} className="inline-flex items-center gap-1.5 text-xs text-red-600 hover:underline">
                  <Trash2 size={13} /> Hapus logo
                </button>
              )}
              <span className="text-[11px] text-slate-400">PNG/JPG maks 2 MB. Latar transparan paling rapi.</span>
            </div>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">{lbl('Nama perusahaan', 'company_name', 'PT / CV Anda')}</div>
          <div className="sm:col-span-2">{lbl('Alamat', 'address', undefined, true)}</div>
          {lbl('Kota (untuk tanggal surat)', 'kota', 'Malang')}
          {lbl('Telepon / WA', 'phone')}
          {lbl('Email', 'email')}
          {lbl('Website', 'website', 'www.perusahaan.co.id')}
          {lbl('NPWP', 'npwp')}
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <p className="text-sm font-semibold text-slate-900 sm:col-span-2">Penanda tangan dokumen</p>
          {lbl('Nama', 'penandatangan', 'mis. Aditiyas')}
          {lbl('Jabatan', 'jabatan_penandatangan', 'Direktur')}
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          <p className="text-sm font-semibold text-slate-900 sm:col-span-3">Rekening pembayaran (tercetak di penawaran)</p>
          {lbl('Bank', 'bank_nama', 'BCA')}
          {lbl('No. rekening', 'bank_rekening')}
          {lbl('Atas nama', 'bank_atas_nama')}
          <div className="sm:col-span-3">{lbl('Catatan kaki halaman (opsional)', 'catatan_kaki', 'Kosongkan = rekening di atas')}</div>
        </section>

        <div className="flex items-center gap-3">
          <button disabled={pending || unggah} onClick={simpan} className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {pending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Simpan
          </button>
          {pesan && <span className={`text-sm ${pesan.ok ? 'text-emerald-700' : 'text-red-600'}`}>{pesan.t}</span>}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Pratinjau kop</p>
        <div className="rounded-[24px] bg-white p-8 shadow-sm">
          <KopSurat p={kopDari(f as unknown as CompanyProfile)} kanan={`${f.kota || 'Kota'}, tanggal surat`} />
          <div className="mt-6 space-y-2">
            <div className="h-3 w-2/3 rounded bg-slate-100" />
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-3 w-5/6 rounded bg-slate-100" />
          </div>
          <div className="mt-10 flex justify-end text-center text-sm">
            <div>
              <p>Hormat kami,</p>
              <div className="mt-12 border-t border-slate-400 px-6 pt-1 font-medium">{f.penandatangan || f.company_name || 'Nama Perusahaan'}</div>
              {f.penandatangan && <p className="text-xs text-slate-500">{[f.jabatan_penandatangan, f.company_name].filter(Boolean).join(', ')}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
