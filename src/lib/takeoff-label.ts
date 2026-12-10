/**
 * Penempatan label ukuran tanpa saling menumpuk.
 *
 * Tiap label dicoba di beberapa posisi di sekitar jangkarnya (tepat, atas, bawah,
 * kanan, kiri, lebih jauh). Posisi pertama yang tidak menabrak label lain dipakai.
 * Yang tetap tidak muat diturunkan jadi LENCANA NOMOR kecil (nomornya sama dengan
 * nomor di daftar ukuran), dan kalau lencana pun tidak muat, disembunyikan — teks
 * lengkapnya tetap terbaca di daftar & saat disorot. Semua hitungan di satuan LAYAR
 * (piksel tampilan), jadi hasilnya ikut berubah saat zoom: makin dekat, makin banyak
 * label lengkap yang muat.
 */
export type LabelMasuk = { id: string; x: number; y: number; teks: string; nomor: number; prioritas: number }
export type LabelKeluar = { id: string; x: number; y: number; mode: 'penuh' | 'nomor' | 'sembunyi'; nomor: number; teks: string }

type Kotak = { x0: number; y0: number; x1: number; y1: number }
const tabrak = (a: Kotak, b: Kotak) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

/**
 * @param s skala tampilan (piksel layar per piksel gambar)
 * @param lebarHuruf perkiraan lebar satu huruf di layar (px)
 * @param tinggi tinggi baris label di layar (px)
 * @param halangan kotak (koordinat gambar) yang tidak boleh ditutup label, mis. simbol titik
 */
export function aturLabel(
  items: LabelMasuk[],
  s: number,
  opsi: { lebarHuruf?: number; tinggi?: number; halangan?: { x: number; y: number; r: number }[] } = {},
): LabelKeluar[] {
  const lh = opsi.lebarHuruf ?? 6.6
  const th = opsi.tinggi ?? 17
  const terpakai: Kotak[] = (opsi.halangan ?? []).map((h) => ({ x0: h.x * s - h.r, y0: h.y * s - h.r, x1: h.x * s + h.r, y1: h.y * s + h.r }))
  const geser: [number, number][] = [
    [0, 0],
    [0, -th - 2],
    [0, th + 2],
    [0, -2 * th - 4],
    [0, 2 * th + 4],
    [1, 0],
    [-1, 0],
  ]
  const urut = [...items].sort((a, b) => b.prioritas - a.prioritas)
  const hasil = new Map<string, LabelKeluar>()
  for (const it of urut) {
    const w = it.teks.length * lh + 10
    const cx = it.x * s
    const cy = it.y * s
    let tempat: [number, number] | null = null
    for (const [gx, gy] of geser) {
      const dx = gx === 0 ? 0 : gx * (w / 2 + 14)
      const k = { x0: cx + dx - w / 2, y0: cy + gy - th / 2, x1: cx + dx + w / 2, y1: cy + gy + th / 2 }
      if (!terpakai.some((t) => tabrak(t, k))) {
        terpakai.push(k)
        tempat = [cx + dx, cy + gy]
        break
      }
    }
    if (tempat) {
      hasil.set(it.id, { id: it.id, x: tempat[0] / s, y: tempat[1] / s, mode: 'penuh', nomor: it.nomor, teks: it.teks })
      continue
    }
    // lencana nomor (lingkaran ~18 px)
    const r = 10
    let lencana: [number, number] | null = null
    for (const [gx, gy] of [[0, 0], [0, -22], [0, 22], [22, 0], [-22, 0], [16, -16], [-16, 16]] as [number, number][]) {
      const k = { x0: cx + gx - r, y0: cy + gy - r, x1: cx + gx + r, y1: cy + gy + r }
      if (!terpakai.some((t) => tabrak(t, k))) {
        terpakai.push(k)
        lencana = [cx + gx, cy + gy]
        break
      }
    }
    hasil.set(it.id, lencana
      ? { id: it.id, x: lencana[0] / s, y: lencana[1] / s, mode: 'nomor', nomor: it.nomor, teks: it.teks }
      : { id: it.id, x: it.x, y: it.y, mode: 'sembunyi', nomor: it.nomor, teks: it.teks })
  }
  return items.map((i) => hasil.get(i.id)!)
}
