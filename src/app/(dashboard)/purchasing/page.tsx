import Link from 'next/link'
import { ArrowUpRight, Lock, ShoppingCart } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

export const metadata = { title: 'Belanja Proyek' }

const rp = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Math.round(n))

export default async function BelanjaPage() {
  const supabase = await createClient()
  const [{ data: projects }, { data: pos }] = await Promise.all([
    supabase.from('projects').select('id, name, client_name, status').in('status', ['draft', 'active']).order('created_at', { ascending: false }),
    supabase.from('purchase_orders').select('project_id, status, total_amount, invoice_amount'),
  ])
  const per = new Map<string, { po: number; nilai: number; lunas: number; menunggu: number }>()
  for (const p of pos ?? []) {
    if (p.status === 'cancelled') continue
    const r = per.get(p.project_id) ?? { po: 0, nilai: 0, lunas: 0, menunggu: 0 }
    const v = Number(p.invoice_amount ?? p.total_amount)
    r.po++
    r.nilai += v
    if (p.status === 'paid') r.lunas += v
    else r.menunggu += v
    per.set(p.project_id, r)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight text-slate-900">Belanja Proyek</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Kebutuhan material dihitung dari RAB (material yang dibeli klien tidak ikut). Buat PO per supplier dari halaman
            purchasing tiap proyek — hanya untuk proyek yang sudah produksi.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/purchasing/po" className="rounded-full bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-white">PO &amp; Invoice</Link>
          <Link href="/purchasing/pembayaran" className="rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Pembayaran</Link>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {(projects ?? []).length === 0 && <p className="glass rounded-[24px] p-6 text-sm text-slate-500">Belum ada proyek aktif.</p>}
        {(projects ?? []).map((p) => {
          const r = per.get(p.id) ?? { po: 0, nilai: 0, lunas: 0, menunggu: 0 }
          const produksi = p.status === 'active'
          return (
            <Link key={p.id} href={`/projects/${p.id}/purchasing`} className="glass group rounded-[24px] p-5 transition hover:bg-white">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-700 group-hover:bg-slate-900 group-hover:text-white">
                  <ShoppingCart size={18} />
                </span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${produksi ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {!produksi && <Lock size={11} />} {produksi ? 'Produksi' : 'Belum produksi'}
                </span>
              </div>
              <p className="mt-3 truncate font-semibold text-slate-900">{p.name}</p>
              <p className="truncate text-xs text-slate-500">{p.client_name ?? '—'}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <p className="text-slate-400">PO</p>
                  <p className="font-semibold text-slate-800">{r.po}</p>
                </div>
                <div>
                  <p className="text-slate-400">Lunas</p>
                  <p className="font-semibold text-emerald-700">{rp(r.lunas)}</p>
                </div>
                <div>
                  <p className="text-slate-400">Belum dibayar</p>
                  <p className="font-semibold text-slate-800">{rp(r.menunggu)}</p>
                </div>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-600">
                Buka daftar belanja <ArrowUpRight size={13} />
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
