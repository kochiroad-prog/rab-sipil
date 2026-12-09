/**
 * Klien Evolution WhatsApp API GoStruc — instance TERPISAH dari Rabtor.
 * - Kredensial diambil dari tabel wa_settings (per-owner), diisi lewat halaman Notifikasi WA.
 * - Mendukung v1 & v2 dengan auto-detect (coba v2, fallback v1).
 * - Semua fungsi TIDAK melempar error ke pemanggil (fire-and-forget aman).
 */

export type WaVersion = 'auto' | 'v1' | 'v2'
export type WaConfig = { apiUrl: string; apiKey: string; instance: string; version?: WaVersion }

const TIMEOUT_MS = 15000

export function buildWaConfig(partial: {
  apiUrl?: string | null
  apiKey?: string | null
  instance?: string | null
  version?: WaVersion | null
}): WaConfig | null {
  let apiUrl = (partial.apiUrl || '').trim().replace(/\/+$/, '')
  if (apiUrl && !/^https?:\/\//i.test(apiUrl)) apiUrl = 'http://' + apiUrl
  const apiKey = (partial.apiKey || '').trim()
  const instance = (partial.instance || '').trim()
  if (!apiUrl || !apiKey || !instance) return null
  return { apiUrl, apiKey, instance, version: partial.version ?? 'auto' }
}

async function req(url: string, init: RequestInit & { apiKey: string }, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', apikey: init.apiKey, ...(init.headers ?? {}) },
      signal: ctrl.signal,
      cache: 'no-store',
    })
    const text = await res.text()
    let json: unknown = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      /* biarkan text */
    }
    return { ok: res.ok, status: res.status, json, text }
  } catch (e) {
    return { ok: false, status: 0, json: null, text: e instanceof Error ? e.message : 'network error' }
  } finally {
    clearTimeout(t)
  }
}

/** Ubah nomor apa pun (08xx / +62xx / 62xx) menjadi JID WhatsApp. */
export function toJid(phone: string): string | null {
  const d = (phone || '').replace(/[^\d]/g, '')
  if (!d) return null
  let n = d
  if (n.startsWith('0')) n = '62' + n.slice(1)
  else if (n.startsWith('620')) n = '62' + n.slice(3)
  else if (!n.startsWith('62')) n = '62' + n
  if (n.length < 9) return null
  return `${n}@s.whatsapp.net`
}

function short(s: string | null | undefined, n = 160) {
  const t = (s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}

/** Cek koneksi instance. Dipakai tombol "Test Koneksi". */
export async function checkConnection(cfg: WaConfig): Promise<{ ok: boolean; detail: string }> {
  const root = await req(`${cfg.apiUrl}/`, { method: 'GET', apiKey: cfg.apiKey }, 8000)
  if (root.status === 0) {
    return { ok: false, detail: `Server tidak bisa dihubungi (${short(root.text)}). Cek URL & jaringan.` }
  }
  const state = await req(`${cfg.apiUrl}/instance/connectionState/${cfg.instance}`, { method: 'GET', apiKey: cfg.apiKey }, 8000)
  if (state.status === 401 || state.status === 403) {
    return { ok: false, detail: `API key ditolak (${state.status}).` }
  }
  if (state.status === 404) {
    return { ok: false, detail: `Instance "${cfg.instance}" tidak ditemukan (404). Cek ejaan/huruf besar-kecil.` }
  }
  if (state.ok) {
    const st = JSON.stringify(state.json ?? '')
    if (/close|closed|disconnect/i.test(st)) {
      return { ok: true, detail: 'Terhubung ke server, tapi instance belum connect ke WhatsApp (scan QR dulu).' }
    }
    return { ok: true, detail: 'Instance terhubung.' }
  }
  return { ok: false, detail: `connectionState → ${state.status} ${short(state.text, 120)}` }
}

/** Kirim teks ke nomor. Auto-detect v2 → fallback v1. */
export async function sendWaText(cfg: WaConfig, opts: { to: string; text: string }): Promise<{ ok: boolean; detail: string }> {
  const url = `${cfg.apiUrl}/message/sendText/${cfg.instance}`

  const payloadV2: Record<string, unknown> = { number: opts.to, text: opts.text }
  const payloadV1: Record<string, unknown> = {
    number: opts.to,
    textMessage: { text: opts.text },
    options: { delay: 0, presence: 'composing' },
  }

  const order: { tag: string; body: Record<string, unknown> }[] =
    cfg.version === 'v1'
      ? [{ tag: 'v1', body: payloadV1 }]
      : cfg.version === 'v2'
        ? [{ tag: 'v2', body: payloadV2 }]
        : [{ tag: 'v2', body: payloadV2 }, { tag: 'v1', body: payloadV1 }]

  const errs: string[] = []
  for (const attempt of order) {
    const r = await req(url, { method: 'POST', apiKey: cfg.apiKey, body: JSON.stringify(attempt.body) })
    if (r.ok) return { ok: true, detail: 'terkirim' }
    errs.push(`[${attempt.tag}] ${r.status || 'no-resp'} ${short(r.text, 180)}`)
  }
  return { ok: false, detail: errs.join(' | ') || 'gagal kirim' }
}

// =====================================================================
// Tujuan, grup, media & pengelolaan instance Evolution (v1/v2)
// =====================================================================

/** Grup (…@g.us) dipakai apa adanya; nomor dinormalkan ke 62xxx. */
export function normalTujuan(t: string): string | null {
  const s = (t || '').trim()
  if (!s) return null
  if (s.endsWith('@g.us')) return s
  const jid = toJid(s)
  return jid ? jid.replace('@s.whatsapp.net', '') : null
}

export type WaGroup = { id: string; subject: string }

/** Ambil daftar grup yang DIIKUTI nomor instance. Grup yang tidak diikuti tidak bisa dikirimi. */
export async function fetchGroups(cfg: WaConfig): Promise<{ ok: boolean; groups: WaGroup[]; detail: string }> {
  const notes: string[] = []
  for (const p of [`/group/fetchAllGroups/${cfg.instance}?getParticipants=false`, `/group/fetchAllGroups/${cfg.instance}?getParticipants=true`]) {
    const r = await req(cfg.apiUrl + p, { method: 'GET', apiKey: cfg.apiKey }, 55000)
    if (!r.ok) {
      notes.push(`${r.status || 'timeout'} ${short(r.text, 100)}`)
      continue
    }
    const raw = r.json as unknown
    const arr: unknown[] = Array.isArray(raw) ? raw : Array.isArray((raw as { data?: unknown[] })?.data) ? (raw as { data: unknown[] }).data : []
    const groups = arr
      .map((g) => {
        const o = g as { id?: string; jid?: string; subject?: string; name?: string }
        const id = o.id ?? o.jid ?? ''
        return { id, subject: o.subject ?? o.name ?? id }
      })
      .filter((g) => g.id.endsWith('@g.us'))
      .sort((a, b) => a.subject.localeCompare(b.subject))
    return { ok: true, groups, detail: `${groups.length} grup ditemukan` }
  }
  return { ok: false, groups: [], detail: notes.join(' | ') || 'Gagal mengambil grup.' }
}

/** Kirim dokumen/gambar base64 (tanpa prefix data:). PDF → document, gambar → tanpa fileName supaya tampil inline. */
export async function sendWaMedia(
  cfg: WaConfig,
  opts: { to: string; media: string; fileName: string; caption?: string; mediatype?: 'document' | 'image'; mimetype?: string },
): Promise<{ ok: boolean; detail: string }> {
  const url = `${cfg.apiUrl}/message/sendMedia/${cfg.instance}`
  const mediatype = opts.mediatype ?? 'document'
  const mimetype = opts.mimetype ?? (mediatype === 'image' ? 'image/jpeg' : 'application/pdf')
  const isImage = mediatype === 'image'
  const v2 = { number: opts.to, mediatype, mimetype, media: opts.media, ...(isImage ? {} : { fileName: opts.fileName }), ...(opts.caption ? { caption: opts.caption } : {}) }
  const v1 = { number: opts.to, mediaMessage: { mediatype, ...(isImage ? {} : { fileName: opts.fileName }), caption: opts.caption ?? '', media: opts.media }, options: { delay: 0 } }
  const order = cfg.version === 'v1' ? [v1] : cfg.version === 'v2' ? [v2] : [v2, v1]
  let last = ''
  for (const body of order) {
    const r = await req(url, { method: 'POST', apiKey: cfg.apiKey, body: JSON.stringify(body) }, 60000)
    if (r.ok) return { ok: true, detail: 'terkirim' }
    last = `${r.status} ${short(r.text, 200)}`
  }
  return { ok: false, detail: last || 'gagal kirim media' }
}

export type StatusInstance = {
  ada: boolean
  state: 'open' | 'connecting' | 'close' | 'unknown'
  nomor: string | null
  nama: string | null
  detail: string
}

/** Status instance + nomor/nama profil yang tersambung. */
export async function statusInstance(cfg: WaConfig): Promise<StatusInstance> {
  const st = await req(`${cfg.apiUrl}/instance/connectionState/${cfg.instance}`, { method: 'GET', apiKey: cfg.apiKey }, 10000)
  if (st.status === 0) return { ada: false, state: 'unknown', nomor: null, nama: null, detail: `Server tidak bisa dihubungi: ${short(st.text)}` }
  if (st.status === 401 || st.status === 403) return { ada: false, state: 'unknown', nomor: null, nama: null, detail: 'API key ditolak.' }
  if (st.status === 404) return { ada: false, state: 'close', nomor: null, nama: null, detail: `Instance "${cfg.instance}" belum ada di server.` }
  const j = st.json as { instance?: { state?: string }; state?: string } | null
  const raw = (j?.instance?.state ?? j?.state ?? '').toLowerCase()
  const state: StatusInstance['state'] = raw === 'open' ? 'open' : raw === 'connecting' ? 'connecting' : raw ? 'close' : 'unknown'
  let nomor: string | null = null
  let nama: string | null = null
  const info = await req(`${cfg.apiUrl}/instance/fetchInstances?instanceName=${encodeURIComponent(cfg.instance)}`, { method: 'GET', apiKey: cfg.apiKey }, 10000)
  if (info.ok) {
    const arr = (Array.isArray(info.json) ? info.json : [info.json]) as Record<string, unknown>[]
    const o = (arr[0] ?? {}) as Record<string, unknown>
    const inner = (o.instance ?? o) as Record<string, unknown>
    const owner = String(inner.ownerJid ?? inner.owner ?? o.ownerJid ?? '')
    nomor = owner ? owner.split('@')[0] : null
    nama = (inner.profileName ?? o.profileName ?? null) as string | null
  }
  return {
    ada: true,
    state,
    nomor,
    nama,
    detail: state === 'open' ? 'Tersambung ke WhatsApp' : state === 'connecting' ? 'Menunggu scan QR' : 'Belum tersambung — scan QR',
  }
}

/** Buat instance baru di server Evolution (butuh API key GLOBAL server). */
export async function buatInstance(cfg: WaConfig): Promise<{ ok: boolean; detail: string; qr?: string | null }> {
  const bodies = [
    { instanceName: cfg.instance, integration: 'WHATSAPP-BAILEYS', qrcode: true },
    { instanceName: cfg.instance, qrcode: true },
  ]
  let last = ''
  for (const b of bodies) {
    const r = await req(`${cfg.apiUrl}/instance/create`, { method: 'POST', apiKey: cfg.apiKey, body: JSON.stringify(b) }, 30000)
    if (r.ok) {
      const j = r.json as { qrcode?: { base64?: string } } | null
      return { ok: true, detail: 'Instance dibuat.', qr: j?.qrcode?.base64 ?? null }
    }
    if (r.status === 403 || /already|exist|in use/i.test(r.text)) return { ok: false, detail: `Instance "${cfg.instance}" sudah ada — langsung sambungkan saja.` }
    last = `${r.status} ${short(r.text, 200)}`
  }
  return { ok: false, detail: last }
}

/** Minta QR (base64) / kode pairing untuk menyambungkan nomor WhatsApp. */
export async function qrInstance(cfg: WaConfig, nomor?: string): Promise<{ ok: boolean; qr: string | null; kode: string | null; detail: string }> {
  const q = nomor ? `?number=${encodeURIComponent(nomor.replace(/\D/g, ''))}` : ''
  const r = await req(`${cfg.apiUrl}/instance/connect/${cfg.instance}${q}`, { method: 'GET', apiKey: cfg.apiKey }, 30000)
  if (!r.ok) return { ok: false, qr: null, kode: null, detail: `${r.status} ${short(r.text, 200)}` }
  const j = (r.json ?? {}) as { base64?: string; code?: string; pairingCode?: string; qrcode?: { base64?: string }; instance?: { state?: string } }
  const qr = j.base64 ?? j.qrcode?.base64 ?? null
  if (!qr && /open/i.test(JSON.stringify(j))) return { ok: true, qr: null, kode: null, detail: 'Sudah tersambung.' }
  return { ok: true, qr, kode: j.pairingCode ?? null, detail: qr ? 'Scan QR dari WhatsApp > Perangkat tertaut.' : 'Server tidak mengirim QR, coba lagi.' }
}

export async function restartInstance(cfg: WaConfig): Promise<{ ok: boolean; detail: string }> {
  for (const method of ['POST', 'PUT']) {
    const r = await req(`${cfg.apiUrl}/instance/restart/${cfg.instance}`, { method, apiKey: cfg.apiKey }, 20000)
    if (r.ok) return { ok: true, detail: 'Instance dimulai ulang.' }
    if (r.status !== 404 && r.status !== 405) return { ok: false, detail: `${r.status} ${short(r.text)}` }
  }
  return { ok: false, detail: 'Server tidak mendukung restart.' }
}

export async function logoutInstance(cfg: WaConfig): Promise<{ ok: boolean; detail: string }> {
  const r = await req(`${cfg.apiUrl}/instance/logout/${cfg.instance}`, { method: 'DELETE', apiKey: cfg.apiKey }, 20000)
  return r.ok ? { ok: true, detail: 'Nomor WhatsApp diputus dari instance.' } : { ok: false, detail: `${r.status} ${short(r.text)}` }
}
