/** Bentuk hasil baca foto kertas borongan oleh AI + pembersihnya (murni, tanpa DB). */
export type ItemFoto = {
  uraian: string
  volume: number
  satuan: string
  harga_upah: number | null
  total_tulisan: number | null
  dicoret: boolean
  catatan: string | null
}
export type ZonaFoto = { kode: string; nama: string | null; lantai: string | null; total_tulisan: number | null; items: ItemFoto[] }
export type HasilFotoBorongan = {
  worker_name: string | null
  tanggal: string | null
  total_tulisan: number | null
  catatan: string
  zona: ZonaFoto[]
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  let s = String(v).trim().toLowerCase().replace(/rp\.?/g, '').replace(/\s/g, '')
  let kali = 1
  if (/(rb|k)$/.test(s)) { kali = 1000; s = s.replace(/(rb|k)$/, '') }
  else if (/jt$/.test(s)) { kali = 1_000_000; s = s.replace(/jt$/, '') }
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  const n = Number(s) * kali
  return Number.isFinite(n) ? n : null
}

const SATUAN: Record<string, string> = { "m'": 'm1', 'm’': 'm1', ml: 'm1', 'm²': 'm2', 'm³': 'm3', buah: 'bh', pcs: 'bh', titik: 'titik', ttk: 'titik' }

export function normalisasiHasilFoto(raw: Partial<HasilFotoBorongan> | null | undefined): HasilFotoBorongan {
  const r = raw ?? {}
  const zonaRaw = Array.isArray(r.zona) ? r.zona : []
  const kodePakai = new Set<string>()
  const zona: ZonaFoto[] = []
  zonaRaw.forEach((z, zi) => {
    const items = (Array.isArray(z?.items) ? z.items : [])
      .map((it): ItemFoto | null => {
        const uraian = String(it?.uraian ?? '').trim()
        if (!uraian) return null
        const sat = String(it?.satuan ?? 'ls').trim().toLowerCase()
        return {
          uraian,
          volume: num(it?.volume) ?? 1,
          satuan: SATUAN[sat] ?? (sat || 'ls'),
          harga_upah: num(it?.harga_upah),
          total_tulisan: num(it?.total_tulisan),
          dicoret: Boolean(it?.dicoret),
          catatan: it?.catatan ? String(it.catatan) : null,
        }
      })
      .filter((x): x is ItemFoto => !!x)
    if (!items.length) return
    let kode = String(z?.kode ?? '').trim().toUpperCase().slice(0, 12) || String.fromCharCode(65 + (zi % 26))
    while (kodePakai.has(kode)) kode = kode + "'"
    kodePakai.add(kode)
    zona.push({ kode, nama: z?.nama ? String(z.nama).trim() : null, lantai: z?.lantai ? String(z.lantai).trim() : null, total_tulisan: num(z?.total_tulisan), items })
  })
  const tgl = typeof r.tanggal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.tanggal) ? r.tanggal : null
  return {
    worker_name: r.worker_name ? String(r.worker_name).trim() : null,
    tanggal: tgl,
    total_tulisan: num(r.total_tulisan),
    catatan: r.catatan ? String(r.catatan) : '',
    zona,
  }
}

export function ringkasHasilFoto(h: HasilFotoBorongan) {
  let baris = 0
  let hitung = 0
  for (const z of h.zona)
    for (const it of z.items) {
      if (it.dicoret) continue
      baris++
      hitung += it.harga_upah == null ? it.total_tulisan ?? 0 : Math.round(it.volume * it.harga_upah)
    }
  return { zona: h.zona.length, baris, hitung }
}
