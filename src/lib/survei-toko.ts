/** Hasil baca foto formulir survei harga toko + pencocokan nama material (murni, tanpa DB). */
export type TokoSurvei = {
  name: string
  supplier_type: string | null
  channel: 'offline' | 'online' | null
  category: 'material' | 'operasional'
  kontak_nama: string | null
  phone: string | null
  email: string | null
  address: string | null
  city: string | null
  maps_link: string | null
  store_link: string | null
  bank_name: string | null
  account_name: string | null
  account_number: string | null
}
export type ItemSurvei = { material: string; merk_diminta: string | null; merk_tersedia: string | null; harga: number | null; satuan_jual: string | null; keterangan: string | null }
export type KetentuanSurvei = { berlaku_sampai: string | null; termasuk_ppn: boolean | null; ongkir: string | null; minimal_order: string | null; cara_bayar: string | null; tanggal_survei: string | null }
export type HasilSurvei = { toko: TokoSurvei; ketentuan: KetentuanSurvei; items: ItemSurvei[]; catatan: string }

const s = (v: unknown) => (v === null || v === undefined || String(v).trim() === '' ? null : String(v).trim())
const tgl = (v: unknown) => {
  const t = s(v)
  return t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null
}
export function angkaRupiah(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null
  let t = String(v).toLowerCase().replace(/rp\.?|\s|\/.*$/g, '')
  let kali = 1
  if (/(rb|k)$/.test(t)) { kali = 1000; t = t.replace(/(rb|k)$/, '') }
  else if (/jt$/.test(t)) { kali = 1e6; t = t.replace(/jt$/, '') }
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '')
  else t = t.replace(',', '.')
  const n = Number(t) * kali
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

export function normalisasiSurvei(raw: Partial<HasilSurvei> | null | undefined): HasilSurvei {
  const r = raw ?? {}
  const t = (r.toko ?? {}) as Partial<TokoSurvei>
  const k = (r.ketentuan ?? {}) as Partial<KetentuanSurvei>
  const ch = s(t.channel)?.toLowerCase()
  return {
    toko: {
      name: s(t.name) ?? '',
      supplier_type: s(t.supplier_type),
      channel: ch === 'online' ? 'online' : ch === 'offline' ? 'offline' : null,
      category: s(t.category)?.toLowerCase() === 'operasional' ? 'operasional' : 'material',
      kontak_nama: s(t.kontak_nama),
      phone: s(t.phone),
      email: s(t.email),
      address: s(t.address),
      city: s(t.city),
      maps_link: s(t.maps_link),
      store_link: s(t.store_link),
      bank_name: s(t.bank_name),
      account_name: s(t.account_name),
      account_number: s(t.account_number)?.replace(/[^\d-]/g, '') || null,
    },
    ketentuan: {
      berlaku_sampai: tgl(k.berlaku_sampai),
      termasuk_ppn: typeof k.termasuk_ppn === 'boolean' ? k.termasuk_ppn : null,
      ongkir: s(k.ongkir),
      minimal_order: s(k.minimal_order),
      cara_bayar: s(k.cara_bayar),
      tanggal_survei: tgl(k.tanggal_survei),
    },
    items: (Array.isArray(r.items) ? r.items : [])
      .map((i) => ({
        material: s(i?.material) ?? '',
        merk_diminta: s(i?.merk_diminta),
        merk_tersedia: s(i?.merk_tersedia),
        harga: angkaRupiah(i?.harga),
        satuan_jual: s(i?.satuan_jual),
        keterangan: s(i?.keterangan),
      }))
      .filter((i) => i.material),
    catatan: s(r.catatan) ?? '',
  }
}

// ---------- pencocokan nama material ----------
const norm = (x: string) =>
  x.toLowerCase().replace(/[“”"'`]/g, '').replace(/(\d),(\d)/g, '$1.$2').replace(/[^a-z0-9./x]+/g, ' ').replace(/\s+/g, ' ').trim()
const token = (x: string) => new Set(norm(x).split(' ').filter((t) => t.length > 1 || /\d/.test(t)))

/** Skor 0–1: nama sama persis = 1; selebihnya irisan kata (angka/ukuran wajib cocok). */
export function skorNama(a: string, b: string): number {
  const na = norm(a)
  const nb = norm(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  const ta = token(a)
  const tb = token(b)
  const angkaA = [...ta].filter((t) => /\d/.test(t))
  const angkaB = new Set([...tb].filter((t) => /\d/.test(t)))
  if (angkaA.length && !angkaA.every((t) => angkaB.has(t))) return 0
  let sama = 0
  for (const t of ta) if (tb.has(t)) sama++
  const j = sama / (ta.size + tb.size - sama || 1)
  return Math.min(0.95, j + (nb.includes(na) || na.includes(nb) ? 0.2 : 0))
}
