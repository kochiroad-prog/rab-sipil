import { terapkanSpekKeBelanja } from '@/lib/rincian-material'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Project, RabItem, AhspComponent, Material, PurchaseOrder } from '@/types/database'
import { aggregateMaterials } from '@/lib/takeoff-sipil'
import PurchasingTable from '@/components/PurchasingTable'
import BuatPOPanel from '@/components/BuatPOPanel'
import { fetchAllRows } from '@/lib/supabase-paginate'

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

const PO_STATUS_LABEL: Record<string, string> = {
  ordered: 'Dipesan',
  invoiced: 'Invoiced',
  paid: 'Lunas',
  cancelled: 'Dibatalkan',
}

const PO_STATUS_BADGE: Record<string, string> = {
  ordered: 'bg-slate-100 text-slate-600',
  invoiced: 'bg-blue-50 text-blue-700',
  paid: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-red-50 text-red-700',
}

export default async function PurchasingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ bagian?: string }>
}) {
  const { id } = await params
  const { bagian } = await searchParams
  const supabase = await createClient()

  const { data: project } = await supabase.from('projects').select('*').eq('id', id).single<Project>()
  if (!project) notFound()

  const { data: semuaRab } = await supabase
    .from('rab_items')
    .select('*')
    .eq('project_id', id)
    .returns<RabItem[]>()
  // Kebutuhan bisa disaring per bagian RAB (mis. "Zona A · Ruang Tamu" dari borongan, atau bab RAB)
  const daftarBagian = [...new Set((semuaRab ?? []).map((r) => r.section).filter((x): x is string => !!x))].sort()
  const rabItems = bagian ? (semuaRab ?? []).filter((r) => r.section === bagian) : (semuaRab ?? [])
  const asal = {
    takeoff: (semuaRab ?? []).filter((r) => (r as RabItem & { dari_takeoff?: boolean }).dari_takeoff).length,
    borongan: (semuaRab ?? []).filter((r) => (r.notes ?? '').startsWith('Borongan')).length,
    total: (semuaRab ?? []).length,
  }

  const ahspItemIds = Array.from(
    new Set((rabItems ?? []).map((it) => it.ahsp_item_id).filter((v): v is string => !!v))
  )

  let componentsByAhspItem = new Map<string, AhspComponent[]>()
  if (ahspItemIds.length > 0) {
    const { data: components } = await supabase
      .from('ahsp_components')
      .select('*')
      .in('ahsp_item_id', ahspItemIds)
      .eq('component_type', 'material')
      .returns<AhspComponent[]>()

    componentsByAhspItem = new Map()
    for (const c of components ?? []) {
      const arr = componentsByAhspItem.get(c.ahsp_item_id) ?? []
      arr.push(c)
      componentsByAhspItem.set(c.ahsp_item_id, arr)
    }
  }

  const materials = await fetchAllRows<Material>((from, to) =>
    supabase.from('materials_v').select('*').range(from, to).returns<Material[]>(),
  )

  const { data: daftarSupplier } = await supabase.from('suppliers').select('id, name').order('name')
  const namaSupplier = new Map((daftarSupplier ?? []).map((s) => [s.id, s.name]))
  const supplierByMaterialId: Record<string, { id: string | null; name: string }> = {}
  for (const m of materials) {
    if (m.supplier_id && namaSupplier.has(m.supplier_id))
      supplierByMaterialId[m.id] = { id: m.supplier_id, name: namaSupplier.get(m.supplier_id)! }
  }

  // Spesifikasi proyek (merk/tipe/harga) dari Harga & Margin › Rincian material.
  const { data: spekRaw } = await supabase
    .from('project_material_specs')
    .select('kunci, harga, merk, spesifikasi, material_id, supplier_id, catatan, koreksi_qty')
    .eq('project_id', id)
  const spek = (spekRaw ?? []).map((s) => ({ ...s, harga: s.harga === null ? null : Number(s.harga), koreksi_qty: Number(s.koreksi_qty) || 0 }))
  const koreksi = new Map(spek.filter((s) => s.koreksi_qty).map((s) => [s.kunci, s.koreksi_qty]))

  // Material yang dibelanjakan sendiri oleh klien (diatur di Harga & Margin) TIDAK ikut dibeli.
  const barisKlien = (rabItems ?? []).filter((r) => r.material_klien)
  const rows = terapkanSpekKeBelanja(
    aggregateMaterials((rabItems ?? []).filter((r) => !r.material_klien && !r.material_pemborong), componentsByAhspItem, materials, koreksi),
    spek,
  )
  for (const r of rows) {
    const s = spek.find((x) => x.kunci === r.kunciSpek)
    if (s?.supplier_id && r.matchedId && namaSupplier.has(s.supplier_id))
      supplierByMaterialId[r.matchedId] = { id: s.supplier_id, name: namaSupplier.get(s.supplier_id)! }
  }
  const unmatchedCount = rows.filter((r) => !r.matched).length

  const { data: posRaw } = await supabase
    .from('purchase_orders')
    .select('*')
    .eq('project_id', id)
    .order('created_at', { ascending: false })
    .returns<PurchaseOrder[]>()
  const purchaseOrders = posRaw ?? []

  const { data: warehouse } = await supabase
    .from('project_warehouses')
    .select('id')
    .eq('project_id', id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  const stockByMaterialId: Record<string, number> = {}
  if (warehouse) {
    const { data: stockRaw } = await supabase
      .from('warehouse_stock')
      .select('material_id, qty')
      .eq('warehouse_id', warehouse.id)
    for (const s of stockRaw ?? []) {
      stockByMaterialId[s.material_id] = s.qty
    }
  }

  const totalBelanja = purchaseOrders.filter((p) => p.status !== 'cancelled').reduce((s, p) => s + p.total_amount, 0)
  const totalDibayar = purchaseOrders.filter((p) => p.status === 'paid').reduce((s, p) => s + p.total_amount, 0)
  const sisaBelanja = totalBelanja - totalDibayar

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href={`/projects/${id}`} className="text-sm text-slate-500 hover:underline">
            &larr; Kembali ke {project.name}
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Rekap Kebutuhan Beli (Purchasing)</h1>
          <p className="mt-1 text-sm text-slate-500">
            Diagregasi dari komposisi AHSP bahan × volume item RAB, dibulatkan ke satuan beli utuh (sak/lembar/batang/dll).
            Item RAB tanpa referensi AHSP atau AHSP tanpa komposisi bahan tidak ikut terhitung di sini.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            href={`/projects/${id}/warehouse`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Gudang Proyek
          </Link>
          {rows.length > 0 && (
            <a
              href={`/api/projects/${id}/purchasing-export`}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
            >
              Export Excel
            </a>
          )}
        </div>
      </div>

      {/* asal data: dari mana daftar belanja ini dihitung */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <span className="font-semibold text-slate-900">Sumber daftar ini:</span>
        <Link href={`/projects/${id}/takeoff`} className="rounded-full bg-slate-100 px-2.5 py-1 hover:bg-slate-200">
          Take-off → {asal.takeoff} baris RAB
        </Link>
        <span className="text-slate-300">+</span>
        <Link href={`/projects/${id}/borongan`} className="rounded-full bg-slate-100 px-2.5 py-1 hover:bg-slate-200">
          Borongan → {asal.borongan} baris
        </Link>
        <span className="text-slate-300">+</span>
        <Link href={`/projects/${id}`} className="rounded-full bg-slate-100 px-2.5 py-1 hover:bg-slate-200">
          Input manual → {Math.max(0, asal.total - asal.takeoff - asal.borongan)} baris
        </Link>
        <span className="text-slate-400">→ RAB ({asal.total}) → komposisi bahan AHSP × volume → daftar beli di bawah</span>
        {daftarBagian.length > 1 && (
          <form className="ml-auto flex items-center gap-1.5">
            <span className="text-slate-500">Saring bagian:</span>
            <select name="bagian" defaultValue={bagian ?? ''} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">
              <option value="">Semua bagian</option>
              {daftarBagian.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <button className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">Terapkan</button>
          </form>
        )}
      </div>
      {bagian && (
        <p className="rounded-2xl bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          Menampilkan kebutuhan material untuk <b>{bagian}</b> saja ({rabItems.length} pekerjaan).{' '}
          <Link href={`/projects/${id}/purchasing`} className="font-semibold underline">Tampilkan semua</Link>
        </p>
      )}

      {project.status !== 'active' && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Proyek belum produksi — daftar kebutuhan boleh dicek, tapi PO baru bisa dibuat setelah{' '}
          <Link href={`/projects/${id}/produksi`} className="font-semibold underline">semua pilar produksi</Link> terpenuhi.
        </p>
      )}
      {barisKlien.length > 0 && (
        <p className="rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-800">
          {barisKlien.length} pekerjaan memakai <b>material dari pemilik</b> dan tidak ikut dibeli:{' '}
          {barisKlien.slice(0, 4).map((b) => b.name).join(', ')}
          {barisKlien.length > 4 ? ', …' : ''}. Atur di <Link href={`/projects/${id}/harga`} className="font-semibold underline">Harga &amp; Margin</Link>.
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Belum ada kebutuhan bahan yang bisa dihitung. Pastikan item RAB memakai referensi AHSP yang
          sudah diisi komposisi bahannya (halaman Database AHSP → detail item → Tambah Komposisi).
        </div>
      ) : (
        <>
          {unmatchedCount > 0 && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
              {unmatchedCount} bahan belum cocok / satuan komponen AHSP berbeda dari satuan Material DB — harga &amp; satuan beli perlu diisi/dikonversi manual.
              Cek kolom &quot;Kebutuhan&quot; (satuan asli AHSP) vs satuan di halaman <Link href="/materials" className="underline">Database Material</Link>, lalu samakan satuannya (mis. ubah satuan komponen di AHSP jadi sak, bukan kg).
            </p>
          )}
          <PurchasingTable rows={rows} stockByMaterialId={stockByMaterialId} />

          <BuatPOPanel projectId={id} rows={rows} supplierByMaterialId={supplierByMaterialId} suppliers={daftarSupplier ?? []} />
        </>
      )}

      {purchaseOrders.length > 0 && (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium text-slate-900">PO &amp; Invoice</h3>
            <p className="text-xs text-slate-500">
              Total Belanja {formatRupiah(totalBelanja)} · Dibayar {formatRupiah(totalDibayar)} · Sisa {formatRupiah(sisaBelanja)}
            </p>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">No. PO</th>
                  <th className="px-4 py-3 font-medium">Supplier</th>
                  <th className="px-4 py-3 text-right font-medium">Nilai</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.map((po) => (
                  <tr key={po.id}>
                    <td className="px-4 py-3 text-slate-900">
                      <Link href={`/projects/${id}/purchasing/po/${po.id}`} className="hover:underline">
                        {po.po_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{po.supplier_name ?? '-'}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{formatRupiah(po.total_amount)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs ${PO_STATUS_BADGE[po.status] ?? 'bg-slate-100 text-slate-600'}`}>
                        {PO_STATUS_LABEL[po.status] ?? po.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/projects/${id}/purchasing/po/${po.id}`} className="text-xs text-blue-700 hover:underline">
                        Detail
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
