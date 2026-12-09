'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  BellRing,
  CheckCircle2,
  CircleAlert,
  Contact,
  Loader2,
  LogOut,
  Plug,
  QrCode,
  RefreshCw,
  RotateCw,
  Save,
  Send,
  Server,
  Trash2,
  Users,
} from 'lucide-react'
import {
  aksiInstance,
  ambilGrup,
  buatInstanceBaru,
  cekStatus,
  hapusKontak,
  kirimAntrean,
  kirimUlangLog,
  mintaQr,
  simpanEvent,
  simpanKontak,
  simpanKoneksi,
  tesKirim,
} from '@/app/(dashboard)/settings/whatsapp/actions'
import { WA_EVENTS } from '@/lib/wa-notify-events'
import type { StatusInstance, WaGroup } from '@/lib/wa'
import { inputDasar, tombolGelap, tombolTerang } from '@/components/harga/ui'

type Settings = {
  api_url: string
  api_key: string
  instance: string
  api_version: string
  enabled: boolean
  target_number: string
  grup: WaGroup[]
}
type Log = { id: string; event_key: string; target: string | null; message: string | null; status: string; response: string | null; created_at: string }
type Kontak = { id: string; nama: string; nomor: string; peran: string | null }

const TAB = [
  { k: 'koneksi', l: 'Koneksi & Instance', i: Plug },
  { k: 'notifikasi', l: 'Notifikasi', i: BellRing },
  { k: 'kontak', l: 'Grup & Kontak', i: Users },
  { k: 'log', l: 'Log & Antrean', i: Server },
] as const

export default function WhatsappClient({
  settings,
  events,
  logs,
  antrean,
  kontak,
}: {
  settings: Settings
  events: { key: string; enabled: boolean; target: string }[]
  logs: Log[]
  antrean: number
  kontak: Kontak[]
}) {
  const router = useRouter()
  const [tab, setTab] = useState<(typeof TAB)[number]['k']>(settings.instance ? 'koneksi' : 'koneksi')
  const [f, setF] = useState(settings)
  const [status, setStatus] = useState<StatusInstance | null>(null)
  const [qr, setQr] = useState<{ img: string | null; kode: string | null } | null>(null)
  const [grup, setGrup] = useState<WaGroup[]>(settings.grup)
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const lapor = (ok: boolean, t: string) => setMsg({ ok, t })

  const muatStatus = useCallback(async () => {
    const r = await cekStatus()
    if (r.ok) {
      setStatus(r.status)
      if (r.status.state === 'open') {
        setQr(null)
        if (pollRef.current) clearInterval(pollRef.current)
        pollRef.current = null
      }
    } else setStatus(null)
  }, [])

  useEffect(() => {
    if (settings.api_url && settings.instance) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      muatStatus()
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [settings.api_url, settings.instance, muatStatus])

  const simpan = () =>
    start(async () => {
      const r = await simpanKoneksi(f)
      if (!r.ok) return lapor(false, r.error)
      lapor(true, 'Pengaturan tersimpan.')
      router.refresh()
      await muatStatus()
    })

  const sambung = (buatDulu: boolean) =>
    start(async () => {
      const s = await simpanKoneksi(f)
      if (!s.ok) return lapor(false, s.error)
      if (buatDulu) {
        const b = await buatInstanceBaru()
        if (!b.ok && !/sudah ada/i.test(b.error)) return lapor(false, b.error)
        if (b.ok && b.qr) setQr({ img: b.qr, kode: null })
      }
      const q = await mintaQr()
      if (!q.ok) return lapor(false, q.error)
      if (q.qr) setQr({ img: q.qr, kode: q.kode })
      lapor(true, q.detail)
      if (pollRef.current) clearInterval(pollRef.current)
      pollRef.current = setInterval(muatStatus, 3500)
    })

  const aksi = (a: 'restart' | 'logout') =>
    (a === 'restart' || confirm('Putuskan nomor WhatsApp dari instance ini? Notifikasi berhenti sampai QR di-scan lagi.')) &&
    start(async () => {
      const r = await aksiInstance(a)
      lapor(r.ok, r.ok ? r.detail : r.error)
      await muatStatus()
    })

  const tarikGrup = () =>
    start(async () => {
      lapor(true, 'Mengambil daftar grup… (bisa sampai 1 menit)')
      const r = await ambilGrup()
      if (!r.ok) return lapor(false, r.error)
      setGrup(r.groups)
      lapor(true, r.detail)
    })

  const tujuanOpsi = useMemo(
    () => [
      ...grup.map((g) => ({ v: g.id, l: `👥 ${g.subject}` })),
      ...kontak.map((k) => ({ v: k.nomor, l: `👤 ${k.nama}${k.peran ? ` · ${k.peran}` : ''}` })),
    ],
    [grup, kontak],
  )

  const warnaStatus =
    status?.state === 'open' ? 'bg-emerald-500' : status?.state === 'connecting' ? 'bg-amber-400' : status ? 'bg-red-500' : 'bg-slate-300'

  return (
    <div className="space-y-5">
      {/* status ringkas */}
      <section className="relative overflow-hidden rounded-[28px] bg-slate-900 p-5 text-white md:p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-500/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-5">
          <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
            <span className={`absolute right-1 top-1 h-3 w-3 rounded-full ring-2 ring-slate-900 ${warnaStatus}`} />
            <Plug size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-white/60">Instance {settings.instance || '—'}</p>
            <p className="text-xl font-semibold">{status ? status.detail : settings.instance ? 'Memeriksa…' : 'Belum dikonfigurasi'}</p>
            {status?.nomor && (
              <p className="text-sm text-white/70">
                {status.nama ? `${status.nama} · ` : ''}+{status.nomor}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className={`rounded-full px-3 py-1.5 font-semibold ${settings.enabled ? 'bg-emerald-500/20 text-emerald-200' : 'bg-white/10 text-white/60'}`}>
              Notifikasi {settings.enabled ? 'aktif' : 'nonaktif'}
            </span>
            <span className="rounded-full bg-white/10 px-3 py-1.5 font-semibold text-white/80">{grup.length} grup</span>
            <span className={`rounded-full px-3 py-1.5 font-semibold ${antrean ? 'bg-amber-400/20 text-amber-200' : 'bg-white/10 text-white/60'}`}>{antrean} antrean</span>
          </div>
        </div>
      </section>

      <div className="glass flex flex-wrap gap-1 rounded-full p-1.5">
        {TAB.map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${tab === t.k ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}
          >
            <t.i size={15} /> {t.l}
          </button>
        ))}
      </div>

      {msg && (
        <p className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {msg.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <CircleAlert size={16} className="mt-0.5 shrink-0" />} {msg.t}
        </p>
      )}

      {/* ---------------- KONEKSI ---------------- */}
      {tab === 'koneksi' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="glass rounded-[28px] p-5 md:p-6">
            <h2 className="text-[17px] font-semibold text-slate-900">Server Evolution API</h2>
            <p className="mt-0.5 text-xs text-slate-500">API key yang dipakai adalah API key GLOBAL server (AUTHENTICATION_API_KEY) supaya instance bisa dibuat dari sini.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="URL server">
                <input value={f.api_url} onChange={(e) => setF({ ...f, api_url: e.target.value })} placeholder="http://43.156.178.123:8080" className={inputDasar} />
              </Field>
              <Field label="API key">
                <input type="password" value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })} placeholder="••••••••" className={inputDasar} autoComplete="off" />
              </Field>
              <Field label="Nama instance (huruf besar-kecil berpengaruh)">
                <input value={f.instance} onChange={(e) => setF({ ...f, instance: e.target.value.replace(/\s/g, '') })} placeholder="GOSTRUC" className={inputDasar} />
              </Field>
              <Field label="Versi API">
                <select value={f.api_version} onChange={(e) => setF({ ...f, api_version: e.target.value })} className={inputDasar}>
                  <option value="auto">Otomatis (v2 → v1)</option>
                  <option value="v2">v2</option>
                  <option value="v1">v1</option>
                </select>
              </Field>
              <Field label="Tujuan cadangan (bila event tidak punya tujuan sendiri)">
                <select value={f.target_number} onChange={(e) => setF({ ...f, target_number: e.target.value })} className={inputDasar}>
                  <option value="">— tidak ada —</option>
                  {tujuanOpsi.map((o) => (
                    <option key={o.v} value={o.v}>
                      {o.l}
                    </option>
                  ))}
                  {f.target_number && !tujuanOpsi.some((o) => o.v === f.target_number) && <option value={f.target_number}>{f.target_number}</option>}
                </select>
              </Field>
              <label className="flex items-center gap-3 self-end rounded-2xl bg-white/70 px-4 py-3 text-sm font-medium text-slate-700">
                <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} className="h-4 w-4" />
                Aktifkan notifikasi WhatsApp
              </label>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button className={tombolGelap} disabled={pending} onClick={simpan}>
                <Save size={15} /> Simpan
              </button>
              <button className={tombolTerang} disabled={pending} onClick={() => start(muatStatus)}>
                <RefreshCw size={15} /> Cek status
              </button>
            </div>
          </section>

          <section className="glass rounded-[28px] p-5 md:p-6">
            <h2 className="text-[17px] font-semibold text-slate-900">Sambungkan nomor</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-slate-500">
              <li>Isi server & nama instance, lalu tekan <b>Buat & sambungkan</b>.</li>
              <li>Di HP: WhatsApp → Perangkat tertaut → Tautkan perangkat → scan QR.</li>
              <li>Status berubah hijau otomatis. Lalu ambil grup di tab Grup & Kontak.</li>
            </ol>
            <div className="mt-4 flex aspect-square items-center justify-center overflow-hidden rounded-[22px] bg-white">
              {pending && !qr ? (
                <Loader2 className="animate-spin text-slate-400" />
              ) : qr?.img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr.img.startsWith('data:') ? qr.img : `data:image/png;base64,${qr.img}`} alt="QR WhatsApp" className="h-full w-full object-contain p-3" />
              ) : status?.state === 'open' ? (
                <div className="text-center text-emerald-700">
                  <CheckCircle2 size={44} className="mx-auto" />
                  <p className="mt-2 text-sm font-semibold">Tersambung</p>
                </div>
              ) : (
                <div className="text-center text-slate-400">
                  <QrCode size={44} className="mx-auto" />
                  <p className="mt-2 text-xs">QR muncul di sini</p>
                </div>
              )}
            </div>
            {qr?.kode && (
              <p className="mt-2 text-center text-sm">
                Kode pairing: <b className="tracking-widest">{qr.kode}</b>
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className={`${tombolGelap} col-span-2`} disabled={pending || status?.state === 'open'} onClick={() => sambung(!status?.ada)}>
                <QrCode size={15} /> {status?.ada ? 'Tampilkan QR' : 'Buat & sambungkan'}
              </button>
              <button className={tombolTerang} disabled={pending || !status?.ada} onClick={() => aksi('restart')}>
                <RotateCw size={15} /> Restart
              </button>
              <button className={`${tombolTerang} text-red-600`} disabled={pending || status?.state !== 'open'} onClick={() => aksi('logout')}>
                <LogOut size={15} /> Putuskan
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ---------------- NOTIFIKASI ---------------- */}
      {tab === 'notifikasi' && (
        <section className="glass rounded-[28px] p-5 md:p-6">
          <h2 className="text-[17px] font-semibold text-slate-900">Notifikasi per kejadian</h2>
          <p className="mt-0.5 text-xs text-slate-500">Tiap kejadian bisa dikirim ke grup berbeda (mis. Keuangan, Purchasing, Lapangan).</p>
          <div className="mt-4 space-y-2">
            {Object.entries(
              WA_EVENTS.reduce<Record<string, typeof WA_EVENTS>>((a, e) => ((a[e.grup] ??= []).push(e), a), {}),
            ).map(([g, list]) => (
              <div key={g}>
                <p className="px-1 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{g}</p>
                {list.map((e) => (
                  <BarisEvent key={e.key} ev={e} awal={events.find((x) => x.key === e.key)} opsi={tujuanOpsi} cadangan={settings.target_number} lapor={lapor} />
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ---------------- GRUP & KONTAK ---------------- */}
      {tab === 'kontak' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <section className="glass rounded-[28px] p-5 md:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-slate-900">Grup WhatsApp</h2>
                <p className="mt-0.5 text-xs text-slate-500">Hanya grup yang diikuti nomor instance yang bisa dikirimi.</p>
              </div>
              <button className={tombolGelap} disabled={pending} onClick={tarikGrup}>
                {pending ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Ambil grup
              </button>
            </div>
            <ul className="mt-4 max-h-[420px] space-y-1.5 overflow-auto">
              {grup.length === 0 && <li className="rounded-2xl bg-white/60 p-4 text-sm text-slate-500">Belum ada grup. Tekan Ambil grup setelah tersambung.</li>}
              {grup.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white/70 px-4 py-2.5 text-sm">
                  <span className="min-w-0 truncate font-medium text-slate-800">👥 {g.subject}</span>
                  <button className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => start(async () => { const r = await tesKirim(g.id, g.subject); lapor(r.ok, r.ok ? `Tes terkirim ke ${g.subject}.` : r.error) })}>
                    Tes
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <KontakPanel kontak={kontak} lapor={lapor} />
        </div>
      )}

      {/* ---------------- LOG ---------------- */}
      {tab === 'log' && (
        <section className="glass rounded-[28px] p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-slate-900">Log pengiriman</h2>
              <p className="mt-0.5 text-xs text-slate-500">{antrean} pesan menunggu dikirim ulang. Cron harian juga mencobanya otomatis.</p>
            </div>
            <button
              className={tombolGelap}
              disabled={pending || antrean === 0}
              onClick={() =>
                start(async () => {
                  const r = await kirimAntrean()
                  lapor(r.ok, r.ok ? `${r.terkirim} terkirim, ${r.gagal} masih gagal.` : r.error)
                  router.refresh()
                })
              }
            >
              <Send size={15} /> Kirim antrean
            </button>
          </div>
          <ul className="mt-4 space-y-1.5">
            {logs.length === 0 && <li className="text-sm text-slate-500">Belum ada log.</li>}
            {logs.map((l) => (
              <li key={l.id} className="rounded-2xl bg-white/70 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${l.status === 'sent' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                    <b className="text-slate-800">{WA_EVENTS.find((e) => e.key === l.event_key)?.label ?? l.event_key}</b>
                    <span className="text-xs text-slate-400">→ {grup.find((g) => g.id === l.target)?.subject ?? kontak.find((k) => k.nomor === l.target)?.nama ?? l.target}</span>
                  </span>
                  <span className="flex items-center gap-3 text-xs text-slate-400">
                    {new Date(l.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    {l.status !== 'sent' && (
                      <button className="font-semibold text-brand-600 hover:underline" onClick={() => start(async () => { const r = await kirimUlangLog(l.id); lapor(r.ok, r.ok ? r.detail : r.error) })}>
                        Kirim ulang
                      </button>
                    )}
                  </span>
                </div>
                {l.message && <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-slate-600">{l.message}</p>}
                {l.status !== 'sent' && l.response && <p className="mt-1 text-[11px] text-red-600">{l.response}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  )
}

function BarisEvent({
  ev,
  awal,
  opsi,
  cadangan,
  lapor,
}: {
  ev: (typeof WA_EVENTS)[number]
  awal?: { enabled: boolean; target: string }
  opsi: { v: string; l: string }[]
  cadangan: string
  lapor: (ok: boolean, t: string) => void
}) {
  const [on, setOn] = useState(awal?.enabled ?? true)
  const [target, setTarget] = useState(awal?.target ?? '')
  const [pending, start] = useTransition()
  const simpan = (o: boolean, t: string) =>
    start(async () => {
      const r = await simpanEvent(ev.key, { enabled: o, target: t })
      if (!r.ok) lapor(false, r.error)
    })
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/70 px-4 py-3">
      <button
        role="switch"
        aria-checked={on}
        onClick={() => {
          setOn(!on)
          simpan(!on, target)
        }}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
      <div className="min-w-[180px] flex-1">
        <p className="text-sm font-semibold text-slate-800">{ev.label}</p>
        <p className="truncate text-[11px] text-slate-400" title={ev.contoh}>
          {ev.contoh.split('\n')[0]}
        </p>
      </div>
      <select
        value={target}
        onChange={(e) => {
          setTarget(e.target.value)
          simpan(on, e.target.value)
        }}
        className="w-full rounded-xl border border-slate-900/10 bg-white px-3 py-2 text-sm sm:w-64"
      >
        <option value="">{cadangan ? 'Pakai tujuan cadangan' : '— pilih tujuan —'}</option>
        {opsi.map((o) => (
          <option key={o.v} value={o.v}>
            {o.l}
          </option>
        ))}
        {target && !opsi.some((o) => o.v === target) && <option value={target}>{target}</option>}
      </select>
      <button
        className="text-xs font-semibold text-brand-600 hover:underline disabled:text-slate-300"
        disabled={pending || !(target || cadangan)}
        onClick={() =>
          start(async () => {
            const r = await tesKirim(target || cadangan, ev.label)
            lapor(r.ok, r.ok ? `Tes "${ev.label}" terkirim.` : r.error)
          })
        }
      >
        Tes
      </button>
    </div>
  )
}

function KontakPanel({ kontak, lapor }: { kontak: Kontak[]; lapor: (ok: boolean, t: string) => void }) {
  const router = useRouter()
  const [f, setF] = useState({ nama: '', nomor: '', peran: '' })
  const [pending, start] = useTransition()
  return (
    <section className="glass rounded-[28px] p-5 md:p-6">
      <h2 className="flex items-center gap-2 text-[17px] font-semibold text-slate-900">
        <Contact size={18} /> Kontak pribadi
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">Untuk notifikasi japri — mis. PM, finance, atau pengawas.</p>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input placeholder="Nama" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} className={inputDasar} />
        <input placeholder="08xx" inputMode="tel" value={f.nomor} onChange={(e) => setF({ ...f, nomor: e.target.value })} className={inputDasar} />
        <input placeholder="Peran (opsional)" value={f.peran} onChange={(e) => setF({ ...f, peran: e.target.value })} className={inputDasar} />
      </div>
      <button
        className={`${tombolGelap} mt-3`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await simpanKontak(f)
            if (!r.ok) return lapor(false, r.error)
            setF({ nama: '', nomor: '', peran: '' })
            router.refresh()
          })
        }
      >
        <Save size={15} /> Tambah kontak
      </button>
      <ul className="mt-4 space-y-1.5">
        {kontak.map((k) => (
          <li key={k.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white/70 px-4 py-2.5 text-sm">
            <span className="min-w-0 truncate">
              <b className="text-slate-800">{k.nama}</b> <span className="text-slate-500">+{k.nomor}</span>
              {k.peran && <span className="ml-1 text-xs text-slate-400">· {k.peran}</span>}
            </span>
            <span className="flex items-center gap-2">
              <button className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => start(async () => { const r = await tesKirim(k.nomor, k.nama); lapor(r.ok, r.ok ? `Tes terkirim ke ${k.nama}.` : r.error) })}>
                Tes
              </button>
              <button className="text-slate-400 hover:text-red-600" onClick={() => confirm(`Hapus ${k.nama}?`) && start(async () => { await hapusKontak(k.id); router.refresh() })}>
                <Trash2 size={14} />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
