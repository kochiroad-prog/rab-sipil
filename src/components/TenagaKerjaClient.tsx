'use client'

import InputAngka from '@/components/InputAngka'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, Loader2, MessageCircle, Pencil, Plus, Search, ShieldAlert, Star, Trash2, UserRound, X } from 'lucide-react'
import type { Labour, WorkActivity } from '@/types/database'
import {
  hapusAktivitas,
  hapusTenagaKerja,
  simpanAktivitas,
  simpanTenagaKerja,
  ubahStatusKerja,
} from '@/app/(dashboard)/labours/actions'
import { KATEGORI_TUKANG, LEVEL_TUKANG, SPESIALISASI_SIPIL, STATUS_KERJA, teksRekening } from '@/lib/tenaga-kerja'
import PhotoUploadInput from '@/components/PhotoUploadInput'

export type RekamJejak = { spk: number; nilai: number; borongan: number; proyekTerakhir: string | null; terakhir: string | null }

const rp = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const lbl = 'text-xs font-medium text-slate-600'
const waLink = (p: string) => {
  let d = p.replace(/\D/g, '')
  if (d.startsWith('0')) d = '62' + d.slice(1)
  return `https://wa.me/${d}`
}

function Bintang({ nilai }: { nilai: number | null }) {
  if (!nilai) return <span className="text-xs text-slate-300">-</span>
  return (
    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600">
      <Star size={12} className="fill-amber-400 text-amber-400" />
      {nilai.toLocaleString('id-ID', { maximumFractionDigits: 1 })}
    </span>
  )
}

export default function TenagaKerjaClient({
  labours,
  aktivitas,
  jejak,
  userId,
}: {
  labours: Labour[]
  aktivitas: WorkActivity[]
  jejak: Record<string, RekamJejak>
  userId?: string
}) {
  const router = useRouter()
  const [tab, setTab] = useState<'orang' | 'aktivitas'>('orang')
  const [q, setQ] = useState('')
  const [kategori, setKategori] = useState('')
  const [status, setStatus] = useState('')
  const [form, setForm] = useState<Labour | 'baru' | null>(null)
  const [statusDialog, setStatusDialog] = useState<Labour | null>(null)
  const [foto, setFoto] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null)
  const [disalin, setDisalin] = useState<string | null>(null)

  const tampil = useMemo(() => {
    const k = q.trim().toLowerCase()
    return labours.filter(
      (l) =>
        (!kategori || l.kategori === kategori) &&
        (!status || l.status_kerja === status) &&
        (!k || `${l.name} ${l.phone ?? ''} ${(l.spesialisasi ?? []).join(' ')} ${l.address ?? ''}`.toLowerCase().includes(k)),
    )
  }, [labours, q, kategori, status])

  const ringkas = useMemo(() => {
    const per: Record<string, number> = {}
    for (const l of labours) per[l.kategori] = (per[l.kategori] ?? 0) + 1
    return per
  }, [labours])

  const jalankan = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => {
      const r = await fn()
      setPesan(r.ok ? { ok: true, t: ok } : { ok: false, t: r.error ?? 'Gagal' })
      if (r.ok) router.refresh()
    })

  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-slate-200 text-sm">
        {(
          [
            ['orang', `Tukang & kenek (${labours.length})`],
            ['aktivitas', `Produktivitas kerja (${aktivitas.length})`],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 ${tab === k ? 'border-brand-500 font-semibold text-slate-900' : 'border-transparent text-slate-500'}`}>
            {l}
          </button>
        ))}
      </div>

      {pesan && (
        <div className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${pesan.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {pesan.t}
          <button onClick={() => setPesan(null)} aria-label="Tutup">
            <X size={15} />
          </button>
        </div>
      )}

      {tab === 'orang' ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, HP, spesialisasi…" className={`${input} pl-8`} />
            </label>
            <select value={kategori} onChange={(e) => setKategori(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Semua kategori</option>
              {Object.entries(KATEGORI_TUKANG).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                  {ringkas[k] ? ` (${ringkas[k]})` : ''}
                </option>
              ))}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Semua status</option>
              {Object.entries(STATUS_KERJA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <button onClick={() => setForm('baru')} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
              <Plus size={15} /> Tambah Tenaga Kerja
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-3 py-3 font-medium">Nama</th>
                  <th className="px-3 py-3 font-medium">Kategori · Level</th>
                  <th className="px-3 py-3 font-medium">Kontak & Rekening</th>
                  <th className="px-3 py-3 text-right font-medium">Upah harian</th>
                  <th className="px-3 py-3 text-center font-medium">Kualitas</th>
                  <th className="px-3 py-3 text-center font-medium">Kecepatan</th>
                  <th className="px-3 py-3 font-medium">Rekam jejak</th>
                  <th className="px-3 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tampil.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      {labours.length === 0 ? 'Belum ada tenaga kerja. Tekan "Tambah Tenaga Kerja".' : 'Tidak ada yang cocok.'}
                    </td>
                  </tr>
                )}
                {tampil.map((l) => {
                  const j = jejak[l.id]
                  const st = STATUS_KERJA[l.status_kerja ?? 'aktif']
                  const milik = l.owner_id === userId
                  const rek = teksRekening(l)
                  return (
                    <tr key={l.id} className={`align-top ${l.status_kerja === 'blacklist' ? 'bg-red-50/40' : ''}`}>
                      <td className="px-3 py-2.5">
                        <div className="flex items-start gap-2.5">
                          <button
                            onClick={() => l.photo_url && setFoto(l.photo_url)}
                            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-300"
                          >
                            {l.photo_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={l.photo_url} alt={l.name} className="h-full w-full object-cover" />
                            ) : (
                              <UserRound size={18} />
                            )}
                          </button>
                          <div>
                            <button onClick={() => setForm(l)} className="text-left font-medium text-slate-900 hover:text-brand-700 hover:underline">
                              {l.name}
                            </button>
                            <div className="mt-0.5 flex flex-wrap gap-1">
                              <button
                                onClick={() => milik && setStatusDialog(l)}
                                title={l.status_alasan ?? 'Ubah status kerja'}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.cls}`}
                              >
                                {st.label}
                              </button>
                              {(l.spesialisasi ?? []).slice(0, 3).map((s) => (
                                <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                                  {s}
                                </span>
                              ))}
                              {(l.spesialisasi ?? []).length > 3 && <span className="text-[10px] text-slate-400">+{l.spesialisasi.length - 3}</span>}
                            </div>
                            {l.status_kerja !== 'aktif' && l.status_alasan && <p className="mt-0.5 max-w-xs text-[11px] text-slate-500">“{l.status_alasan}”</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        <div className="font-medium text-slate-800">{KATEGORI_TUKANG[l.kategori] ?? l.kategori}</div>
                        {LEVEL_TUKANG[l.level]}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {l.phone ? (
                          <a href={waLink(l.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-700 hover:underline">
                            <MessageCircle size={12} /> {l.phone}
                          </a>
                        ) : (
                          <span className="text-amber-600">HP belum diisi</span>
                        )}
                        {rek ? (
                          <button
                            onClick={() => {
                              navigator.clipboard?.writeText(l.account_number ?? rek)
                              setDisalin(l.id)
                              setTimeout(() => setDisalin(null), 1500)
                            }}
                            className="mt-0.5 flex items-center gap-1 text-left text-slate-600 hover:text-slate-900"
                            title="Salin nomor rekening"
                          >
                            {rek} <Copy size={11} />
                            {disalin === l.id && <span className="text-emerald-600">tersalin</span>}
                          </button>
                        ) : (
                          <div className="text-slate-400">rekening belum ada</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="font-medium text-slate-800">{rp(Number(l.daily_rate))}</div>
                        {Number(l.borongan_multiplier) !== 1 && <div className="text-[11px] text-slate-500">borongan ×{Number(l.borongan_multiplier)}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Bintang nilai={l.quality_score === null ? null : Number(l.quality_score)} />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Bintang nilai={l.speed_score === null ? null : Number(l.speed_score)} />
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {j ? (
                          <>
                            <div>
                              {j.spk} SPK{j.borongan ? ` · ${j.borongan} borongan` : ''}
                            </div>
                            {j.nilai > 0 && <div className="text-slate-500">kontrak {rp(j.nilai)}</div>}
                            {j.proyekTerakhir && <div className="max-w-[160px] truncate text-slate-400">terakhir: {j.proyekTerakhir}</div>}
                          </>
                        ) : (
                          <span className="text-slate-300">belum ada</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1">
                          {milik && (
                            <>
                              <button onClick={() => setStatusDialog(l)} className="rounded-md p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-700" title="Status kerja">
                                <ShieldAlert size={15} />
                              </button>
                              <button onClick={() => setForm(l)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Edit">
                                <Pencil size={15} />
                              </button>
                              <button
                                onClick={() => confirm(`Hapus ${l.name}?`) && jalankan(() => hapusTenagaKerja(l.id), `${l.name} dihapus.`)}
                                disabled={pending}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                aria-label="Hapus"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <TabAktivitas aktivitas={aktivitas} userId={userId} onPesan={setPesan} />
      )}

      {form && <FormTenagaKerja awal={form === 'baru' ? null : form} onTutup={() => setForm(null)} onOk={(t) => setPesan({ ok: true, t })} />}
      {statusDialog && <DialogStatus l={statusDialog} onTutup={() => setStatusDialog(null)} onOk={(t) => setPesan({ ok: true, t })} />}
      {foto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4" onClick={() => setFoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto} alt="" className="max-h-[85vh] rounded-xl object-contain" />
        </div>
      )}
    </div>
  )
}

function Skor({ name, label, awal }: { name: string; label: string; awal: number | null }) {
  const [v, setV] = useState(awal ?? 0)
  return (
    <div>
      <span className={lbl}>{label}</span>
      <input type="hidden" name={name} value={v || ''} />
      <div className="mt-1 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => setV(v === n ? 0 : n)} aria-label={`${n} bintang`}>
            <Star size={22} className={n <= v ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
          </button>
        ))}
        <span className="ml-1 text-xs text-slate-500">{v ? `${v}/5` : 'belum dinilai'}</span>
      </div>
    </div>
  )
}

function FormTenagaKerja({ awal, onTutup, onOk }: { awal: Labour | null; onTutup: () => void; onOk: (t: string) => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [spes, setSpes] = useState<string[]>(awal?.spesialisasi ?? [])
  const [spesBaru, setSpesBaru] = useState('')
  const daftar = useMemo(() => [...new Set([...SPESIALISASI_SIPIL, ...spes])], [spes])

  const kirim = (fd: FormData) =>
    start(async () => {
      fd.delete('spesialisasi')
      for (const s of spes) fd.append('spesialisasi', s)
      const r = await simpanTenagaKerja(fd)
      if (!r.ok) return setErr(r.error)
      onOk(awal ? `${fd.get('name')} diperbarui.` : `${fd.get('name')} ditambahkan.`)
      router.refresh()
      onTutup()
    })

  const rekeningLama = awal?.bank_info && !awal.account_number ? awal.bank_info : null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onClick={onTutup}>
      <form action={kirim} onClick={(e) => e.stopPropagation()} className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="text-lg font-semibold text-slate-900">{awal ? `Edit ${awal.name}` : 'Tambah tenaga kerja'}</h3>
          <button type="button" onClick={onTutup} aria-label="Tutup" className="rounded-full p-1.5 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 overflow-y-auto px-5 py-4 sm:grid-cols-6">
          {awal && <input type="hidden" name="id" value={awal.id} />}
          {rekeningLama && <input type="hidden" name="bank_info_lama" value={rekeningLama} />}

          <div className="grid grid-cols-2 gap-3 sm:col-span-6">
            <PhotoUploadInput name="photo_url" bucket="labour-photos" label="Foto profil" defaultUrl={awal?.photo_url} />
            <PhotoUploadInput name="ktp_url" bucket="labour-photos" label="KTP / identitas" defaultUrl={awal?.ktp_url} />
          </div>

          <label className="block sm:col-span-3">
            <span className={lbl}>Nama *</span>
            <input name="name" required defaultValue={awal?.name} className={`${input} mt-1`} />
          </label>
          <label className="block sm:col-span-3">
            <span className={lbl}>No. HP / WhatsApp</span>
            <input name="phone" inputMode="tel" defaultValue={awal?.phone ?? ''} placeholder="08…" className={`${input} mt-1`} />
          </label>
          <label className="block sm:col-span-3">
            <span className={lbl}>Kategori</span>
            <select name="kategori" defaultValue={awal?.kategori ?? 'tukang_batu'} className={`${input} mt-1`}>
              {Object.entries(KATEGORI_TUKANG).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-3">
            <span className={lbl}>Level</span>
            <select name="level" defaultValue={awal?.level ?? 'regular'} className={`${input} mt-1`}>
              {Object.entries(LEVEL_TUKANG).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-6">
            <span className={lbl}>Alamat</span>
            <input name="address" defaultValue={awal?.address ?? ''} className={`${input} mt-1`} />
          </label>

          <div className="sm:col-span-6">
            <span className={lbl}>Spesialisasi (boleh lebih dari satu)</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {daftar.map((s) => {
                const on = spes.includes(s)
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpes(on ? spes.filter((x) => x !== s) : [...spes, s])}
                    className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
                  >
                    {s}
                  </button>
                )
              })}
              <span className="inline-flex items-center gap-1">
                <input
                  value={spesBaru}
                  onChange={(e) => setSpesBaru(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      if (spesBaru.trim()) setSpes([...spes, spesBaru.trim()])
                      setSpesBaru('')
                    }
                  }}
                  placeholder="+ lainnya, Enter"
                  className="w-32 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs"
                />
              </span>
            </div>
          </div>

          <label className="block sm:col-span-2">
            <span className={lbl}>Upah harian (Rp)</span>
            <InputAngka name="daily_rate" defaultValue={awal ? Number(awal.daily_rate) : ''} className={`${input} mt-1`} />
          </label>
          <label className="block sm:col-span-2">
            <span className={lbl}>Upah per jam / lembur (Rp)</span>
            <InputAngka name="hourly_rate" defaultValue={awal?.hourly_rate ?? ''} className={`${input} mt-1`} />
          </label>
          <label className="block sm:col-span-2">
            <span className={lbl}>Pengali borongan</span>
            <input name="borongan_multiplier" type="number" step="0.05" defaultValue={awal ? Number(awal.borongan_multiplier) : 1} className={`${input} mt-1`} />
            <span className="mt-0.5 block text-[11px] text-slate-400">1,05 = borongan 5% di atas harian</span>
          </label>

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3 sm:col-span-6 sm:grid-cols-2">
            <Skor name="quality_score" label="Kualitas kerja" awal={awal?.quality_score === null || awal?.quality_score === undefined ? null : Number(awal.quality_score)} />
            <Skor name="speed_score" label="Kecepatan kerja" awal={awal?.speed_score === null || awal?.speed_score === undefined ? null : Number(awal.speed_score)} />
          </div>

          <div className="rounded-xl bg-slate-50 p-3 sm:col-span-6">
            <p className="text-xs font-medium text-slate-700">Rekening upah</p>
            {rekeningLama && <p className="mt-0.5 text-[11px] text-amber-700">Tercatat lama: “{rekeningLama}” — pindahkan ke kolom di bawah supaya bisa dicek.</p>}
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input name="bank_name" defaultValue={awal?.bank_name ?? ''} placeholder="Bank (BRI, BCA…)" className={input} />
              <input name="account_number" inputMode="numeric" defaultValue={awal?.account_number ?? ''} placeholder="Nomor rekening" className={input} />
              <input name="account_name" defaultValue={awal?.account_name ?? ''} placeholder="Atas nama" className={input} />
            </div>
          </div>

          <label className="block sm:col-span-6">
            <span className={lbl}>Catatan produktivitas</span>
            <textarea name="notes" rows={2} defaultValue={awal?.notes ?? ''} placeholder="mis. rapi di pasangan bata, lambat di finishing" className={`${input} mt-1`} />
          </label>
          {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-6">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button type="button" onClick={onTutup} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
            Batal
          </button>
          <button disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
            {pending && <Loader2 size={14} className="animate-spin" />} Simpan
          </button>
        </div>
      </form>
    </div>
  )
}

function DialogStatus({ l, onTutup, onOk }: { l: Labour; onTutup: () => void; onOk: (t: string) => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [s, setS] = useState<Labour['status_kerja']>(l.status_kerja ?? 'aktif')
  const [alasan, setAlasan] = useState('')
  const [err, setErr] = useState<string | null>(null)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onClick={onTutup}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl">
        <h3 className="text-lg font-semibold text-slate-900">Status kerja {l.name}</h3>
        <p className="mt-1 text-xs text-slate-500">
          Status tidak pernah berubah otomatis. Alasan wajib — juga saat mencabut — supaya siapa pun yang membuka data ini tahu sebabnya.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(Object.keys(STATUS_KERJA) as (keyof typeof STATUS_KERJA)[]).map((k) => (
            <button
              key={k}
              onClick={() => setS(k)}
              className={`rounded-lg border px-3 py-2 text-sm ${s === k ? 'border-slate-900 ring-2 ring-slate-900/10' : 'border-slate-200'} ${STATUS_KERJA[k].cls}`}
            >
              {STATUS_KERJA[k].label}
            </button>
          ))}
        </div>
        {l.status_alasan && <p className="mt-3 text-xs text-slate-500">Alasan sebelumnya: “{l.status_alasan}”</p>}
        <textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={3} placeholder="Alasan (wajib)" className={`${input} mt-3`} />
        {err && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onTutup} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
            Batal
          </button>
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await ubahStatusKerja(l.id, s, alasan)
                if (!r.ok) return setErr(r.error)
                onOk(`Status ${l.name}: ${STATUS_KERJA[s].label}.`)
                router.refresh()
                onTutup()
              })
            }
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            Simpan status
          </button>
        </div>
      </div>
    </div>
  )
}

function TabAktivitas({
  aktivitas,
  userId,
  onPesan,
}: {
  aktivitas: WorkActivity[]
  userId?: string
  onPesan: (p: { ok: boolean; t: string }) => void
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [edit, setEdit] = useState<WorkActivity | 'baru' | null>(null)
  const kelompok = useMemo(() => {
    const m = new Map<string, WorkActivity[]>()
    for (const a of aktivitas) m.set(a.kategori_pekerjaan, [...(m.get(a.kategori_pekerjaan) ?? []), a])
    return [...m]
  }, [aktivitas])

  const kirim = (fd: FormData) =>
    start(async () => {
      const r = await simpanAktivitas(fd)
      onPesan(r.ok ? { ok: true, t: 'Aktivitas tersimpan.' } : { ok: false, t: r.error })
      if (r.ok) {
        setEdit(null)
        router.refresh()
      }
    })

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">Produktivitas per tukang per hari. Aktivitas bawaan bisa disunting — tersimpan sebagai versi Anda.</p>
        <button onClick={() => setEdit('baru')} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
          <Plus size={15} /> Tambah aktivitas
        </button>
      </div>
      {edit && (
        <form action={kirim} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
          {edit !== 'baru' && <input type="hidden" name="id" value={edit.id} />}
          <input name="kategori_pekerjaan" required defaultValue={edit === 'baru' ? '' : edit.kategori_pekerjaan} placeholder="Kategori pekerjaan" className={`${input} sm:col-span-2`} />
          <input name="activity_name" required defaultValue={edit === 'baru' ? '' : edit.activity_name} placeholder="Aktivitas" className={`${input} sm:col-span-2`} />
          <select name="skill_kategori" defaultValue={edit === 'baru' ? 'tukang_batu' : edit.skill_kategori} className={`${input} sm:col-span-2`}>
            {Object.entries(KATEGORI_TUKANG).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <input name="productivity_rate" type="number" step="0.01" required defaultValue={edit === 'baru' ? '' : Number(edit.productivity_rate)} placeholder="Produktivitas" className={`${input} sm:col-span-1`} />
          <input name="unit" required defaultValue={edit === 'baru' ? '' : edit.unit} placeholder="Satuan (m²/hari)" className={`${input} sm:col-span-1`} />
          <input name="notes" defaultValue={edit === 'baru' ? '' : (edit.notes ?? '')} placeholder="Catatan" className={`${input} sm:col-span-2`} />
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" onClick={() => setEdit(null)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm">
              Batal
            </button>
            <button disabled={pending} className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white">
              Simpan
            </button>
          </div>
        </form>
      )}
      {kelompok.map(([k, rows]) => (
        <div key={k} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 text-slate-900">
                    {a.activity_name}
                    {a.owner_id === userId && a.menggantikan_id && <span className="ml-1 rounded-full bg-amber-50 px-1.5 text-[10px] text-amber-700">disesuaikan</span>}
                    {a.notes && <div className="text-xs text-slate-400">{a.notes}</div>}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{KATEGORI_TUKANG[a.skill_kategori] ?? a.skill_kategori}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">
                    {Number(a.productivity_rate).toLocaleString('id-ID')} {a.unit}
                  </td>
                  <td className="w-20 px-2 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => setEdit(a)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Edit">
                        <Pencil size={14} />
                      </button>
                      {a.owner_id === userId && (
                        <button
                          onClick={() =>
                            confirm(a.menggantikan_id ? 'Hapus versi Anda dan kembali ke bawaan?' : 'Hapus aktivitas ini?') &&
                            start(async () => {
                              const r = await hapusAktivitas(a.id)
                              onPesan(r.ok ? { ok: true, t: 'Aktivitas dihapus.' } : { ok: false, t: r.error })
                              if (r.ok) router.refresh()
                            })
                          }
                          className="rounded-md p-1.5 text-slate-400 hover:text-red-600"
                          aria-label="Hapus"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}
