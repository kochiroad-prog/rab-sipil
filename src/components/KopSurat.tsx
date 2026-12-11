import type { Perusahaan } from '@/lib/pdf-gostruc'

/** Kop surat di pratinjau dalam aplikasi — sama dengan yang tercetak di PDF. */
export default function KopSurat({ p, kanan }: { p: Perusahaan; kanan?: React.ReactNode }) {
  return (
    <div className="border-b-2 border-slate-900 pb-4">
      <div className="flex items-start justify-between gap-6">
        <div className="flex items-center gap-4">
          {p.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logoUrl} alt="" className="max-h-16 max-w-[180px] object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/brand/gostruc-logo-pdf.png" alt="" className="max-h-12 max-w-[160px] object-contain" />
          )}
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold text-slate-900">{p.nama}</p>
          {p.alamat && <p className="whitespace-pre-line text-xs text-slate-500">{p.alamat}</p>}
          <p className="text-xs text-slate-500">{[p.telepon && `Telp ${p.telepon}`, p.email].filter(Boolean).join(' · ')}</p>
          {(p.website || p.npwp) && <p className="text-xs text-slate-500">{[p.website, p.npwp && `NPWP ${p.npwp}`].filter(Boolean).join(' · ')}</p>}
        </div>
      </div>
      {kanan && <div className="mt-2 text-right text-xs text-slate-500">{kanan}</div>}
    </div>
  )
}
