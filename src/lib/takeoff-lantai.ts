/**
 * Take-off bertingkat. Satu proyek = beberapa lembar; tiap lembar punya lantai &
 * peran. Gedung 3D menumpuk lembar-lembar itu:
 *  - elevasi lantai n = elevasi lantai n-1 + tinggi lantai n-1 (+ tebal plat)
 *  - tinggi lantai = dinding tertinggi di SEMUA lembar lantai itu (bawaan 3,5 m)
 *  - lembar "atap" duduk di puncak lantai tertinggi
 *  - lembar "lain" (tampak, potongan, detail) tidak ikut 3D, volumenya tetap dihitung
 *  - elevasi manual pada lembar menimpa hitungan otomatis untuk lantainya
 * Beberapa lembar di lantai yang sama (denah + rencana listrik + plumbing) disejajarkan
 * lewat titik acuan masing-masing.
 */
export type LembarLantai = { id: string; lantai: number; peran: 'denah' | 'atap' | 'lain'; elevasi: number | null; px_per_m: number | null }
export type MarkTinggi = { sheet_id: string; tipe: string; tinggi: number | null; preset?: string | null }

export const TINGGI_LANTAI_BAWAAN = 3.5
export const TEBAL_PLAT = 0.12
const LAPISAN = new Set(['cat_ulang', 'keramik_dinding'])

export type PosisiLembar = { elevasi: number; tinggiLantai: number; ikut3d: boolean }

export function susunGedung(lembar: LembarLantai[], marks: MarkTinggi[]): Map<string, PosisiLembar> {
  const tinggiPer = new Map<number, number>()
  const lantaiDari = new Map(lembar.map((l) => [l.id, l.lantai]))
  for (const m of marks) {
    if (m.tipe !== 'dinding' || LAPISAN.has(m.preset ?? '')) continue
    const lt = lantaiDari.get(m.sheet_id)
    const l = lembar.find((x) => x.id === m.sheet_id)
    if (lt === undefined || l?.peran !== 'denah') continue
    tinggiPer.set(lt, Math.max(tinggiPer.get(lt) ?? 0, Number(m.tinggi) || 0))
  }
  const denah = lembar.filter((l) => l.peran === 'denah')
  const lantai = [...new Set(denah.map((l) => l.lantai))].sort((a, b) => a - b)
  const manual = new Map<number, number>()
  for (const l of denah) if (l.elevasi !== null && l.elevasi !== undefined) manual.set(l.lantai, Number(l.elevasi))

  const elev = new Map<number, number>()
  const tinggi = (lt: number) => tinggiPer.get(lt) || TINGGI_LANTAI_BAWAAN
  // lantai 1 (atau yang terendah ≥ 1) di elevasi 0; basemen di bawahnya
  const dasar = lantai.find((x) => x >= 1) ?? lantai[0]
  if (dasar !== undefined) elev.set(dasar, manual.get(dasar) ?? 0)
  for (const lt of lantai.filter((x) => x > (dasar ?? 0))) {
    const bawah = lantai.filter((x) => x < lt).pop()!
    elev.set(lt, manual.get(lt) ?? elev.get(bawah)! + tinggi(bawah) + TEBAL_PLAT)
  }
  for (const lt of lantai.filter((x) => x < (dasar ?? 0)).reverse()) {
    const atas = lantai.find((x) => x > lt)!
    elev.set(lt, manual.get(lt) ?? elev.get(atas)! - tinggi(lt) - TEBAL_PLAT)
  }
  const puncakLantai = lantai.length ? lantai[lantai.length - 1] : null
  const puncak = puncakLantai === null ? TINGGI_LANTAI_BAWAAN : elev.get(puncakLantai)! + tinggi(puncakLantai)

  const out = new Map<string, PosisiLembar>()
  for (const l of lembar) {
    if (l.peran === 'lain') out.set(l.id, { elevasi: 0, tinggiLantai: TINGGI_LANTAI_BAWAAN, ikut3d: false })
    else if (l.peran === 'atap') out.set(l.id, { elevasi: l.elevasi ?? puncak, tinggiLantai: 0, ikut3d: !!l.px_per_m })
    else out.set(l.id, { elevasi: elev.get(l.lantai) ?? 0, tinggiLantai: tinggi(l.lantai), ikut3d: !!l.px_per_m })
  }
  return out
}

export const namaLantai = (lt: number) => (lt < 1 ? `Basemen ${1 - lt}` : `Lantai ${lt}`)
export const labelLembar = (l: { lantai: number; peran: string }) =>
  l.peran === 'atap' ? 'Atap' : l.peran === 'lain' ? 'Lainnya' : `Lt ${l.lantai < 1 ? `B${1 - l.lantai}` : l.lantai}`

/** Kolom lembar yang dibaca halaman & aksi (bukan di berkas "use server": konstanta tidak boleh diekspor dari sana). */
export const KOLOM_LEMBAR = 'id, name, image_url, width, height, px_per_m, sort_order, lantai, peran, elevasi, acuan'

/** Tebakan awal dari nama berkas — "Denah Lt 2.pdf", "Rencana Atap", "Tampak Depan". Selalu bisa diubah. */
export function tebakLembar(nama: string): { lantai: number; peran: 'denah' | 'atap' | 'lain' } {
  const n = nama.toLowerCase()
  if (/tampak|potongan|detail|section|elevation/.test(n)) return { lantai: 1, peran: 'lain' }
  if (/atap|roof/.test(n)) return { lantai: 1, peran: 'atap' }
  if (/basement|basemen/.test(n)) return { lantai: 0, peran: 'denah' }
  const m = n.match(/(?:lantai|lt\.?|level|floor|lv)\s*-?\s*(\d{1,2})/)
  return { lantai: m ? Number(m[1]) : 1, peran: 'denah' }
}
