'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, Copy, ExternalLink, Landmark, Loader2, MapPin, MessageCircle, Pencil, Plus, Search, Trash2, TrendingUp, X } from 'lucide-react'
import SurveiTokoModal from '@/components/supplier/SurveiTokoModal'
import KenaikanHargaModal from '@/components/supplier/KenaikanHargaModal'
import type { Supplier } from '@/types/database'
import { hapusSupplier, simpanSupplier } from '@/app/(dashboard)/suppliers/actions'
import { JENIS_SUPPLIER, KANAL_SUPPLIER, KATEGORI_SUPPLIER } from '@/lib/supplier-konstanta'

const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const label = 'text-xs font-medium text-slate-600'

function waLink(phone: string) {
  let d = phone.replace(/\D/g, '')
  if (d.startsWith('0')) d = '62' + d.slice(1)
  return `https://wa.me/${d}`
}

export default function SuppliersClient({ suppliers, jumlahMaterial }: { suppliers: Supplier[]; jumlahMaterial: Record<string, number> }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [kategori, setKategori] = useState<'' | 'material' | 'operasional'>('')
  const [form, setForm] = useState<Supplier | 'baru' | null>(null)
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<string | null>(null)
  const [disalin, setDisalin] = useState<string | null>(null)
  const [survei, setSurvei] = useState(false)
  const [naik, setNaik] = useState<Supplier | null>(null)

  const tampil = useMemo(() => {
    const k = q.trim().toLowerCase()
    return suppliers.filter(
      (s) =>
        (!kategori || s.category === kategori) &&
        (!k || `${s.name} ${s.city ?? ''} ${s.supplier_type ?? ''} ${s.phone ?? ''} ${s.notes ?? ''}`.toLowerCase().includes(k)),
    )
  }, [suppliers, q, kategori])

  const hapus = (s: Supplier) => {
    const n = jumlahMaterial[s.id] ?? 0
    if (!confirm(`Hapus supplier "${s.name}"?${n ? `\n${n} material yang ditag ke supplier ini akan kehilangan tag-nya.` : ''}`)) return
    start(async () => {
      const r = await hapusSupplier(s.id)
      if (!r.ok) setPesan(r.error)
      else router.refresh()
    })
  }

  const salin = (teks: string, id: string) => {
    navigator.clipboard?.writeText(teks)
    setDisalin(id)
    setTimeout(() => setDisalin(null), 1500)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative w-full max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, kota, jenis…" className={`${input} pl-8`} />
        </label>
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm">
          {(['', 'material', 'operasional'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setKategori(k)}
              className={`rounded-md px-3 py-1 ${kategori === k ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {k ? KATEGORI_SUPPLIER[k] : 'Semua'}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-400">{tampil.length} supplier</span>
        <button onClick={() => setSurvei(true)} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
          <Camera size={15} /> Impor foto survei toko
        </button>
        <button onClick={() => setForm('baru')} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
          <Plus size={15} /> Tambah Supplier
        </button>
      </div>

      {survei && <SurveiTokoModal onTutup={() => setSurvei(false)} />}
      {naik && <KenaikanHargaModal supplier={{ id: naik.id, name: naik.name }} onTutup={() => setNaik(null)} />}
      {pesan && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{pesan}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Supplier</th>
              <th className="px-4 py-3 font-medium">Kontak</th>
              <th className="px-4 py-3 font-medium">Lokasi</th>
              <th className="px-4 py-3 font-medium">Rekening</th>
              <th className="px-4 py-3 text-right font-medium">Material</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tampil.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {suppliers.length === 0 ? 'Belum ada supplier. Tekan "Tambah Supplier".' : 'Tidak ada yang cocok.'}
                </td>
              </tr>
            )}
            {tampil.map((s) => (
              <tr key={s.id} className="align-top">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{s.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
                    <span className={`rounded-full px-2 py-0.5 ${s.category === 'operasional' ? 'bg-violet-50 text-violet-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {KATEGORI_SUPPLIER[s.category] ?? s.category}
                    </span>
                    {s.supplier_type && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{s.supplier_type}</span>}
                    {s.channel && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">{s.channel === 'online' ? 'Online' : 'Offline'}</span>}
                  </div>
                  {s.notes && <p className="mt-1 max-w-xs text-xs text-slate-500">{s.notes}</p>}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {s.phone ? (
                    <a href={waLink(s.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-700 hover:underline">
                      <MessageCircle size={13} /> {s.phone}
                    </a>
                  ) : (
                    '-'
                  )}
                  {s.email && <div className="text-xs text-slate-500">{s.email}</div>}
                  {s.store_link && (
                    <a href={s.store_link} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs text-blue-700 hover:underline">
                      <ExternalLink size={11} /> Toko online
                    </a>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {s.city ?? '-'}
                  {s.address && <div className="max-w-[220px] text-xs text-slate-500">{s.address}</div>}
                  {s.maps_link && (
                    <a href={s.maps_link} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs text-blue-700 hover:underline">
                      <MapPin size={11} /> Peta
                    </a>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {s.account_number ? (
                    <div>
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Landmark size={12} /> {s.bank_name}
                      </div>
                      <button onClick={() => salin(s.account_number!, s.id)} className="inline-flex items-center gap-1 font-mono text-sm text-slate-900 hover:text-brand-700" title="Salin nomor rekening">
                        {s.account_number} <Copy size={12} />
                      </button>
                      {disalin === s.id && <span className="ml-1 text-[11px] text-emerald-600">tersalin</span>}
                      <div className="text-xs text-slate-500">a.n. {s.account_name}</div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">{jumlahMaterial[s.id] ?? 0}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setNaik(s)} className="rounded-md p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700" title="Toko mengabarkan kenaikan harga" aria-label="Kenaikan harga">
                      <TrendingUp size={15} />
                    </button>
                    <button onClick={() => setForm(s)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Edit">
                      <Pencil size={15} />
                    </button>
                    <button onClick={() => hapus(s)} disabled={pending} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Hapus">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && <FormSupplier awal={form === 'baru' ? null : form} jenisLain={suppliers.map((s) => s.supplier_type).filter(Boolean) as string[]} onTutup={() => setForm(null)} />}
    </div>
  )
}

function FormSupplier({ awal, jenisLain, onTutup }: { awal: Supplier | null; jenisLain: string[]; onTutup: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const daftarJenis = useMemo(() => [...new Set([...JENIS_SUPPLIER, ...jenisLain])], [jenisLain])
  const [jenis, setJenis] = useState(awal?.supplier_type ?? '')
  const [jenisBaru, setJenisBaru] = useState(false)
  const [kanal, setKanal] = useState(awal?.channel ?? 'offline')

  const kirim = (fd: FormData) =>
    start(async () => {
      const r = await simpanSupplier(fd)
      if (!r.ok) return setErr(r.error)
      router.refresh()
      onTutup()
    })

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onClick={onTutup}>
      <form
        action={kirim}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">{awal ? 'Edit supplier' : 'Tambah supplier'}</h3>
          <button type="button" onClick={onTutup} aria-label="Tutup" className="rounded-full p-1.5 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>
        {awal && <input type="hidden" name="id" value={awal.id} />}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className={label}>Nama supplier / toko *</span>
            <input name="name" required defaultValue={awal?.name} className={`${input} mt-1`} placeholder="mis. TB Sumber Rejeki" />
          </label>
          <label className="block">
            <span className={label}>Kategori</span>
            <select name="category" defaultValue={awal?.category ?? 'material'} className={`${input} mt-1`}>
              {Object.entries(KATEGORI_SUPPLIER).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Kanal belanja</span>
            <select name="channel" value={kanal} onChange={(e) => setKanal(e.target.value as 'online' | 'offline')} className={`${input} mt-1`}>
              {Object.entries(KANAL_SUPPLIER).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className={label}>Jenis toko</span>
            {jenisBaru ? (
              <div className="mt-1 flex gap-2">
                <input name="supplier_type" autoFocus className={input} placeholder="Ketik jenis baru" />
                <button type="button" onClick={() => setJenisBaru(false)} className="text-xs text-slate-500 underline">daftar</button>
              </div>
            ) : (
              <select
                name="supplier_type"
                value={jenis}
                onChange={(e) => (e.target.value === '__baru' ? setJenisBaru(true) : setJenis(e.target.value))}
                className={`${input} mt-1`}
              >
                <option value="">— pilih —</option>
                {daftarJenis.map((j) => (
                  <option key={j} value={j}>{j}</option>
                ))}
                <option value="__baru">+ Jenis lain…</option>
              </select>
            )}
          </label>

          <label className="block">
            <span className={label}>No. HP / WhatsApp</span>
            <input name="phone" inputMode="tel" defaultValue={awal?.phone ?? ''} className={`${input} mt-1`} placeholder="08…" />
          </label>
          <label className="block">
            <span className={label}>Email</span>
            <input name="email" type="email" defaultValue={awal?.email ?? ''} className={`${input} mt-1`} />
          </label>
          {kanal === 'online' && (
            <label className="block sm:col-span-2">
              <span className={label}>Link toko online</span>
              <input name="store_link" type="url" defaultValue={awal?.store_link ?? ''} className={`${input} mt-1`} placeholder="https://tokopedia.com/…" />
            </label>
          )}
          {kanal !== 'online' && awal?.store_link && <input type="hidden" name="store_link" value={awal.store_link} />}

          <label className="block">
            <span className={label}>Kota</span>
            <input name="city" defaultValue={awal?.city ?? ''} className={`${input} mt-1`} />
          </label>
          <label className="block">
            <span className={label}>Link Google Maps</span>
            <input name="maps_link" defaultValue={awal?.maps_link ?? ''} className={`${input} mt-1`} placeholder="https://maps.app.goo.gl/…" />
          </label>
          <label className="block sm:col-span-2">
            <span className={label}>Alamat</span>
            <input name="address" defaultValue={awal?.address ?? ''} className={`${input} mt-1`} />
          </label>

          <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
            <p className="text-xs font-medium text-slate-700">Rekening pembayaran</p>
            <p className="text-[11px] text-slate-500">Kalau nomor diisi, bank & nama pemilik wajib ikut — supaya transfer bisa dicek sebelum dikirim.</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input name="bank_name" defaultValue={awal?.bank_name ?? ''} className={input} placeholder="Bank (BCA, BRI…)" />
              <input name="account_number" inputMode="numeric" defaultValue={awal?.account_number ?? ''} className={input} placeholder="Nomor rekening" />
              <input name="account_name" defaultValue={awal?.account_name ?? ''} className={input} placeholder="Atas nama" />
            </div>
          </div>

          <label className="block sm:col-span-2">
            <span className={label}>Catatan</span>
            <textarea name="notes" rows={2} defaultValue={awal?.notes ?? ''} className={`${input} mt-1`} placeholder="mis. bisa kirim ke lokasi, minimal order, jam buka" />
          </label>
        </div>

        {err && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onTutup} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">Batal</button>
          <button disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
            {pending && <Loader2 size={14} className="animate-spin" />} Simpan
          </button>
        </div>
      </form>
    </div>
  )
}
