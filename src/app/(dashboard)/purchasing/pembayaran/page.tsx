import Link from 'next/link'
import { Lock, Smartphone } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import type { PurchaseOrder, PurchasePayment } from '@/types/database'
import PaymentForm from '@/components/PaymentForm'
import TerminPayForm from '@/components/TerminPayForm'
import { muatAntreanBayar } from '@/lib/antrean-bayar'

export const metadata = { title: 'Pembayaran' }

const rp = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Math.round(n))

export default async function PembayaranPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: tq } = await searchParams
  const tab = tq === 'upah' || tq === 'riwayat' ? tq : 'material'
  const supabase = await createClient()
  const antrean = await muatAntreanBayar(supabase)

  const poSiapId = new Set(antrean.item.filter((i) => i.jenis === 'po' && !i.kunci).map((i) => i.id))
  const { data: invoicedRaw } = await supabase.from('purchase_orders').select('*').eq('status', 'invoiced').order('invoice_date', { ascending: true }).returns<PurchaseOrder[]>()
  const groups = new Map<string, PurchaseOrder[]>()
  for (const po of (invoicedRaw ?? []).filter((p) => poSiapId.has(p.id))) {
    const key = po.supplier_name || 'Tanpa Nama Supplier'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(po)
  }
  const poKunci = antrean.item.filter((i) => i.jenis === 'po' && i.kunci)
  const termin = antrean.item.filter((i) => i.jenis === 'termin')

  const [{ data: payments }, { data: terminLunas }] = await Promise.all([
    supabase.from('purchase_payments').select('*').order('paid_at', { ascending: false }).limit(60).returns<PurchasePayment[]>(),
    supabase.from('labour_termins').select('id, worker_name, description, amount, paid_at, proof_url, is_bonus').eq('status', 'paid').order('paid_at', { ascending: false }).limit(60),
  ])
  const riwayat = [
    ...(payments ?? []).map((p) => ({ id: p.id, at: p.paid_at, jenis: 'Material', judul: p.supplier_name ?? '-', ket: `${p.po_ids.length} PO`, amount: Number(p.total_amount), bukti: p.proof_url })),
    ...(terminLunas ?? []).map((t) => ({ id: t.id, at: t.paid_at as string, jenis: t.is_bonus ? 'Bonus' : 'Upah', judul: t.worker_name ?? '-', ket: t.description ?? '', amount: Number(t.amount), bukti: t.proof_url })),
  ]
    .filter((r) => r.at)
    .sort((a, b) => b.at.localeCompare(a.at))

  const TABS = [
    { k: 'material', l: `Material (PO)`, n: antrean.item.filter((i) => i.jenis === 'po' && !i.kunci).length },
    { k: 'upah', l: 'Upah tenaga kerja', n: termin.filter((i) => !i.kunci).length },
    { k: 'riwayat', l: 'Riwayat', n: null },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight text-slate-900">Pembayaran</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Satu antrean untuk material dan upah. Hanya proyek yang sudah produksi yang bisa dibayar; termin dibayar berurutan.
          </p>
        </div>
        <Link href="/keuangan" className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
          <Smartphone size={15} /> Versi HP finance
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { l: 'Siap dibayar', v: rp(antrean.ringkas.siap), s: `${antrean.ringkas.siapN} tagihan`, gelap: true },
          { l: 'Terkunci', v: rp(antrean.ringkas.terkunci), s: `${antrean.ringkas.terkunciN} tagihan` },
          { l: 'Material siap', v: rp(antrean.item.filter((i) => i.jenis === 'po' && !i.kunci).reduce((a, i) => a + i.amount, 0)), s: 'PO berinvoice' },
          { l: 'Upah siap', v: rp(termin.filter((i) => !i.kunci).reduce((a, i) => a + i.amount, 0)), s: 'termin & bonus' },
        ].map((k) => (
          <div key={k.l} className={`rounded-[24px] p-4 ${k.gelap ? 'bg-slate-900 text-white' : 'glass'}`}>
            <p className={`text-xs ${k.gelap ? 'text-white/60' : 'text-slate-500'}`}>{k.l}</p>
            <p className="mt-1 text-lg font-semibold">{k.v}</p>
            <p className={`text-[11px] ${k.gelap ? 'text-white/50' : 'text-slate-400'}`}>{k.s}</p>
          </div>
        ))}
      </div>

      <div className="glass inline-flex flex-wrap gap-1 rounded-full p-1.5">
        {TABS.map((t) => (
          <Link key={t.k} href={`/purchasing/pembayaran?tab=${t.k}`} className={`rounded-full px-4 py-2 text-sm font-medium ${tab === t.k ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}>
            {t.l}
            {t.n !== null && <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${tab === t.k ? 'bg-white/15' : 'bg-slate-900/5'}`}>{t.n}</span>}
          </Link>
        ))}
      </div>

      {tab === 'material' && (
        <div className="space-y-4">
          {groups.size === 0 ? (
            <div className="glass rounded-[24px] p-6 text-sm text-slate-500">Tidak ada invoice yang siap dibayar. Catat invoice dari halaman PO &amp; Invoice.</div>
          ) : (
            Array.from(groups.entries()).map(([s, pos]) => <PaymentForm key={s} supplierName={s} pos={pos} />)
          )}
          {poKunci.length > 0 && (
            <div className="glass rounded-[24px] p-5">
              <p className="text-sm font-semibold text-slate-800">Terkunci ({poKunci.length})</p>
              <ul className="mt-2 divide-y divide-slate-900/5 text-sm">
                {poKunci.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span>
                      <b className="text-slate-800">{i.judul}</b> <span className="text-slate-500">· {i.sub} · {i.proyek}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="text-slate-600">{rp(i.amount)}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
                        <Lock size={12} /> {i.kunci}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === 'upah' && (
        <div className="glass overflow-hidden rounded-[24px]">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Penerima</th>
                <th className="px-5 py-3 font-medium">SPK · Termin</th>
                <th className="px-5 py-3 font-medium">Proyek</th>
                <th className="px-5 py-3 text-right font-medium">Jumlah</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/5">
              {termin.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-500">Tidak ada termin menunggu.</td>
                </tr>
              )}
              {termin.map((t) => (
                <tr key={t.id}>
                  <td className="px-5 py-3">
                    <b className="text-slate-800">{t.judul}</b>
                    {t.bonus && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">bonus</span>}
                    {t.rekening && <span className="block text-[11px] text-slate-500">{t.rekening}</span>}
                  </td>
                  <td className="px-5 py-3 text-slate-600">{t.sub}</td>
                  <td className="px-5 py-3 text-slate-600">{t.proyek}</td>
                  <td className="px-5 py-3 text-right font-semibold text-slate-800">{rp(t.amount)}</td>
                  <td className="px-5 py-3 text-right">
                    {t.kunci ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
                        <Lock size={12} /> {t.kunci}
                      </span>
                    ) : (
                      <TerminPayForm terminId={t.id} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'riwayat' && (
        <div className="glass overflow-hidden rounded-[24px]">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Tanggal</th>
                <th className="px-5 py-3 font-medium">Jenis</th>
                <th className="px-5 py-3 font-medium">Penerima</th>
                <th className="px-5 py-3 font-medium">Keterangan</th>
                <th className="px-5 py-3 text-right font-medium">Jumlah</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/5">
              {riwayat.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-slate-500">Belum ada riwayat.</td>
                </tr>
              )}
              {riwayat.map((r) => (
                <tr key={`${r.jenis}-${r.id}`}>
                  <td className="px-5 py-3 text-slate-500">{new Date(r.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })}</td>
                  <td className="px-5 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.jenis === 'Material' ? 'bg-sky-50 text-sky-700' : r.jenis === 'Bonus' ? 'bg-amber-50 text-amber-700' : 'bg-brand-50 text-brand-700'}`}>{r.jenis}</span>
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-800">{r.judul}</td>
                  <td className="px-5 py-3 text-slate-600">{r.ket}</td>
                  <td className="px-5 py-3 text-right font-semibold text-slate-800">{rp(r.amount)}</td>
                  <td className="px-5 py-3 text-right">
                    {r.bukti ? (
                      <a href={r.bukti} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-600 hover:underline">
                        Bukti
                      </a>
                    ) : (
                      <span className="text-xs text-slate-300">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
