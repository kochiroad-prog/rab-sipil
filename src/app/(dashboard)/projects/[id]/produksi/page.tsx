import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, CheckCircle2, CircleDashed, ClipboardCheck, Lock, Rocket } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { muatKesiapan, muatKontrolBiaya } from '@/lib/eksekusi-data'
import { siapProduksi, statusKontrol } from '@/lib/kesiapan'
import { TombolProduksi, UangMasukPanel } from '@/components/produksi/ProduksiClient'

export const metadata = { title: 'Produksi & Kontrol Biaya' }

const rp = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Math.round(n))

const WARNA = {
  aman: 'bg-emerald-500',
  waspada: 'bg-amber-400',
  lewat: 'bg-red-500',
  belum: 'bg-slate-300',
} as const

export default async function ProduksiPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const k = await muatKesiapan(supabase, id)
  if (!k) notFound()
  const { project } = k.data
  const kontrol = await muatKontrolBiaya(supabase, id, k.harga)
  const { data: incomes } = await supabase
    .from('project_incomes')
    .select('id, tanggal, jenis, amount, note, proof_url')
    .eq('project_id', id)
    .order('tanggal', { ascending: false })

  const produksi = project.status === 'active'
  const siap = siapProduksi(k.pilar)
  const okCount = k.pilar.filter((p) => p.ok).length
  const sisaTagih = k.harga.total_dengan_ppn - kontrol.uangMasuk

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/projects/${id}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft size={15} /> {project.name}
        </Link>
        <h1 className="mt-2 text-3xl font-medium tracking-tight text-slate-900">Produksi &amp; Kontrol Biaya</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Uang tidak keluar sebelum proyek resmi produksi. Semua pilar dibaca dari data — tidak ada centang yang bisa
          diakali.
        </p>
      </div>

      {/* ---------- Gerbang ---------- */}
      <section
        className={`relative overflow-hidden rounded-[32px] p-6 md:p-8 ${
          produksi ? 'bg-emerald-950 text-white' : 'bg-slate-900 text-white'
        } shadow-[0_30px_60px_-30px_rgba(20,20,18,0.8)]`}
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
              {produksi ? <Rocket size={14} /> : <Lock size={14} />}
              {produksi ? 'Sedang produksi' : project.status === 'done' ? 'Selesai' : 'Gerbang produksi tertutup'}
            </span>
            <p className="mt-4 text-sm text-white/60">Pilar kesiapan</p>
            <p className="num-display text-5xl">
              {okCount}
              <span className="text-2xl text-white/50">/{k.pilar.length}</span>
            </p>
            {produksi && project.produksi_mulai_at && (
              <p className="mt-2 text-sm text-white/60">
                Mulai {new Date(project.produksi_mulai_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })}
              </p>
            )}
          </div>
          <TombolProduksi projectId={id} status={project.status} siap={siap} />
        </div>
        <div className="relative mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {k.pilar.map((p, i) => (
            <Link
              key={p.key}
              href={p.href}
              className={`group rounded-2xl p-4 transition ${p.ok ? 'bg-white/10 hover:bg-white/15' : 'bg-white/[0.04] ring-1 ring-white/15 hover:bg-white/10'}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-white/50">Pilar {i + 1}</span>
                {p.ok ? <CheckCircle2 size={17} className="text-emerald-400" /> : <CircleDashed size={17} className="text-amber-300" />}
              </div>
              <p className="mt-2 text-sm font-semibold">{p.label}</p>
              <p className="mt-1 text-xs text-white/60">{p.detail}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* ---------- Kontrol biaya ---------- */}
        <section className="glass rounded-[28px] p-5 md:p-6">
          <h2 className="text-[17px] font-semibold text-slate-900">Kontrol biaya</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Anggaran = HPP dari mesin harga. Komitmen = PO & SPK yang sudah terkunci. Realisasi = yang sudah dibayar.
          </p>
          <div className="mt-5 space-y-4">
            {kontrol.baris.map((b) => {
              const st = statusKontrol(b)
              const pakai = Math.max(b.komitmen ?? 0, b.realisasi ?? 0)
              const pct = b.anggaran > 0 ? (pakai / b.anggaran) * 100 : 0
              const pctReal = b.anggaran > 0 ? ((b.realisasi ?? 0) / b.anggaran) * 100 : 0
              return (
                <div key={b.key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-800">{b.label}</span>
                    <span className="text-xs text-slate-500">
                      {b.komitmen === null ? (
                        <>anggaran {rp(b.anggaran)} · belum dilacak</>
                      ) : (
                        <>
                          komitmen <b className="text-slate-800">{rp(b.komitmen)}</b> · dibayar {rp(b.realisasi ?? 0)} / anggaran {rp(b.anggaran)}
                        </>
                      )}
                    </span>
                  </div>
                  <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-slate-900/[0.06]">
                    <div className={`absolute inset-y-0 left-0 rounded-full opacity-40 ${WARNA[st]}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    <div className={`absolute inset-y-0 left-0 rounded-full ${WARNA[st]}`} style={{ width: `${Math.min(100, pctReal)}%` }} />
                  </div>
                  {st === 'lewat' && (
                    <p className="mt-1 text-xs font-medium text-red-600">Melewati anggaran {rp(pakai - b.anggaran)} — margin tergerus.</p>
                  )}
                </div>
              )
            })}
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2">
            {[
              { l: 'Uang masuk', v: kontrol.uangMasuk, c: 'text-emerald-700' },
              { l: 'Uang keluar', v: kontrol.uangKeluar, c: 'text-slate-900' },
              { l: 'Posisi kas proyek', v: kontrol.kas, c: kontrol.kas < 0 ? 'text-red-600' : 'text-slate-900' },
            ].map((x) => (
              <div key={x.l} className="rounded-2xl bg-white/70 p-3.5">
                <p className="text-[11px] text-slate-500">{x.l}</p>
                <p className={`mt-1 text-base font-semibold ${x.c}`}>{rp(x.v)}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Nilai kontrak (incl. PPN) {rp(k.harga.total_dengan_ppn)} · sisa tagihan ke klien <b className="text-slate-800">{rp(Math.max(0, sisaTagih))}</b>
          </p>
        </section>

        {/* ---------- Uang masuk ---------- */}
        <UangMasukPanel projectId={id} incomes={incomes ?? []} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { href: `/projects/${id}/manpower/spk`, t: 'SPK & Bonus Tim', d: 'Tahap SPK, termin, dan penilaian bonus 7-2-1 / 8-2 / 9-1' },
          { href: `/projects/${id}/laporan-harian`, t: 'Laporan Harian', d: 'Kehadiran, volume terpasang, dan hasil QC' },
          { href: `/projects/${id}/purchasing`, t: 'Purchasing', d: 'Daftar belanja & PO material' },
        ].map((x) => (
          <Link key={x.href} href={x.href} className="glass group flex items-start justify-between gap-3 rounded-[24px] p-5 transition hover:bg-white">
            <div>
              <p className="flex items-center gap-2 font-semibold text-slate-900">
                <ClipboardCheck size={17} className="text-brand-500" /> {x.t}
              </p>
              <p className="mt-1 text-xs text-slate-500">{x.d}</p>
            </div>
            <ArrowUpRight size={16} className="text-slate-400 group-hover:text-slate-900" />
          </Link>
        ))}
      </div>
    </div>
  )
}
