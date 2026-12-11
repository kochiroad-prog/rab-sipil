/**
 * Satu-satunya pembuat PDF GoStruc (Surat Penawaran, SPK, PO, dst.).
 *
 * Tampilannya mengikuti dashboard: kop berlogo GoStruc + identitas perusahaan,
 * garis aksen oranye, kepala tabel gelap (ink), baris grup oranye muda, kotak
 * total yang barisnya paling penting berlatar oranye, dan footer berisi nomor
 * halaman di SETIAP halaman (digambar paling akhir supaya halaman hasil
 * page-break ikut kebagian).
 *
 * Hanya dipanggil di browser (memuat logo dengan fetch). Isi dokumen dikirim
 * sebagai data biasa dari server component, jadi angkanya tetap satu sumber
 * dengan layar — PDF tidak menghitung apa pun sendiri.
 */
import type { jsPDF as JsPDF } from 'jspdf'

export type Perusahaan = {
  nama: string
  alamat?: string | null
  telepon?: string | null
  email?: string | null
  /** Logo perusahaan (kop surat). Kosong = logo GoStruc. */
  logoUrl?: string | null
  website?: string | null
  npwp?: string | null
  /** Baris kecil di kaki halaman (mis. alamat cabang, rekening). */
  catatanKaki?: string | null
}

export type KolomPdf = { judul: string; kanan?: boolean; lebar?: number }
/** Baris biasa = array sel. Baris grup = { grup: 'Judul seksi' }. */
export type BarisPdf = string[] | { grup: string }

export type TabelPdf = {
  judul?: string
  kolom: KolomPdf[]
  baris: BarisPdf[]
  kosong?: string
}

export type DokumenPdf = {
  jenis: string
  nomor?: string | null
  tanggal?: string | null
  status?: string | null
  perusahaan: Perusahaan
  /** Kotak kiri — penerima dokumen. */
  kepada?: { judul: string; baris: string[] }
  /** Kotak kanan — pasangan label/nilai ringkas. */
  info?: [string, string][]
  paragrafAwal?: string[]
  tabel: TabelPdf[]
  ringkasan?: { label: string; nilai: string; utama?: boolean }[]
  paragrafAkhir?: string[]
  ttd?: { judul: string; nama: string; jabatan?: string; gambar?: string | null }[]
  namaFile: string
  /** Gambar penuh lebar (denah take-off, tangkapan 3D). Tiap gambar boleh minta halaman sendiri. */
  gambar?: { judul?: string; data: string; keterangan?: string; halamanBaru?: boolean }[]
  format?: 'a4' | 'a3'
  landscape?: boolean
  /** true = kembalikan Blob, tidak langsung diunduh. */
  tanpaUnduh?: boolean
}

const INK: [number, number, number] = [20, 20, 18]
const BRAND: [number, number, number] = [253, 103, 1]
const BRAND_700: [number, number, number] = [197, 65, 2]
const BRAND_50: [number, number, number] = [255, 245, 237]
const ABU: [number, number, number] = [110, 110, 104]
const ABU_MUDA: [number, number, number] = [246, 245, 242]
const GARIS: [number, number, number] = [226, 224, 218]

const M = 16 // margin kiri/kanan (mm)
const FOOTER_H = 16

async function muatGambar(url: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    const data: string = await new Promise((ok, gagal) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result))
      r.onerror = gagal
      r.readAsDataURL(blob)
    })
    const ukuran: { w: number; h: number } = await new Promise((ok) => {
      const img = new Image()
      img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => ok({ w: 3, h: 1 })
      img.src = data
    })
    return { data, ...ukuran }
  } catch {
    return null
  }
}

function formatGambar(data: string) {
  return data.startsWith('data:image/png') ? 'PNG' : 'JPEG'
}

function kop(doc: JsPDF, d: DokumenPdf, logo: Awaited<ReturnType<typeof muatGambar>>) {
  const W = doc.internal.pageSize.getWidth()
  // Pita gelap tipis di paling atas
  doc.setFillColor(...INK)
  doc.rect(0, 0, W, 4, 'F')
  doc.setFillColor(...BRAND)
  doc.rect(0, 4, W, 1.2, 'F')

  let y = 12
  if (logo) {
    let h = 13
    let w = (logo.w / logo.h) * h
    if (w > 60) {
      w = 60
      h = (logo.h / logo.w) * w
    }
    doc.addImage(logo.data, formatGambar(logo.data), M, y, w, h)
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.setTextColor(...INK)
    doc.text('GoStruc', M, y + 9)
  }

  // Identitas perusahaan — rata kanan
  doc.setTextColor(...INK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.text(d.perusahaan.nama, W - M, y + 3.5, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...ABU)
  let yy = y + 8
  if (d.perusahaan.alamat) {
    const baris = doc.splitTextToSize(d.perusahaan.alamat, 95) as string[]
    for (const b of baris) {
      doc.text(b, W - M, yy, { align: 'right' })
      yy += 3.6
    }
  }
  const kontak = [d.perusahaan.telepon && `Telp ${d.perusahaan.telepon}`, d.perusahaan.email].filter(Boolean).join('  ·  ')
  if (kontak) {
    doc.text(kontak, W - M, yy, { align: 'right' })
    yy += 3.6
  }
  const lain = [d.perusahaan.website, d.perusahaan.npwp && `NPWP ${d.perusahaan.npwp}`].filter(Boolean).join('  ·  ')
  if (lain) {
    doc.text(lain, W - M, yy, { align: 'right' })
    yy += 3.6
  }
  y = Math.max(y + 17, yy + 2)
  doc.setDrawColor(...GARIS)
  doc.setLineWidth(0.3)
  doc.line(M, y, W - M, y)
  return y + 7
}

function judul(doc: JsPDF, d: DokumenPdf, y: number) {
  const W = doc.internal.pageSize.getWidth()
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.setTextColor(...INK)
  doc.text(d.jenis.toUpperCase(), M, y + 2)
  doc.setFillColor(...BRAND)
  doc.rect(M, y + 4.5, 18, 1.2, 'F')

  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...ABU)
  const kanan = [d.nomor && `No. ${d.nomor}`, d.tanggal].filter(Boolean) as string[]
  kanan.forEach((t, i) => doc.text(t, W - M, y - 1 + i * 4.2, { align: 'right' }))
  if (d.status) {
    const s = d.status.toUpperCase()
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    const lebar = doc.getTextWidth(s) + 6
    const yS = y - 1 + kanan.length * 4.2
    doc.setFillColor(...BRAND_50)
    doc.roundedRect(W - M - lebar, yS - 3.2, lebar, 5, 2.5, 2.5, 'F')
    doc.setTextColor(...BRAND_700)
    doc.text(s, W - M - lebar / 2, yS + 0.3, { align: 'center' })
  }
  return y + 12
}

function kartuInfo(doc: JsPDF, d: DokumenPdf, y: number) {
  if (!d.kepada && !d.info?.length) return y
  const W = doc.internal.pageSize.getWidth()
  const lebarTotal = W - 2 * M
  const gap = 5
  const lebar = d.kepada && d.info?.length ? (lebarTotal - gap) / 2 : lebarTotal

  const tinggiKepada = d.kepada ? 9 + d.kepada.baris.length * 4.2 : 0
  const tinggiInfo = d.info?.length ? 8 + d.info.length * 4.4 : 0
  const h = Math.max(tinggiKepada, tinggiInfo, 16)

  let x = M
  if (d.kepada) {
    doc.setFillColor(...ABU_MUDA)
    doc.roundedRect(x, y, lebar, h, 2.5, 2.5, 'F')
    doc.setFillColor(...BRAND)
    doc.rect(x, y + 3, 1, h - 6, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.setTextColor(...ABU)
    doc.text(d.kepada.judul.toUpperCase(), x + 5, y + 5.5)
    d.kepada.baris.forEach((b, i) => {
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal')
      doc.setFontSize(i === 0 ? 10 : 8.5)
      doc.setTextColor(...(i === 0 ? INK : ABU))
      const potong = (doc.splitTextToSize(b, lebar - 9) as string[])[0]
      doc.text(potong, x + 5, y + 10.5 + i * 4.2)
    })
    x += lebar + gap
  }
  if (d.info?.length) {
    doc.setFillColor(...ABU_MUDA)
    doc.roundedRect(x, y, lebar, h, 2.5, 2.5, 'F')
    d.info.forEach(([label, nilai], i) => {
      const yy = y + 6.5 + i * 4.4
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...ABU)
      doc.text(label, x + 5, yy)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...INK)
      const potong = (doc.splitTextToSize(nilai, lebar * 0.58) as string[])[0]
      doc.text(potong, x + lebar - 5, yy, { align: 'right' })
    })
  }
  return y + h + 7
}

function paragraf(doc: JsPDF, teks: string[], y: number) {
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(50, 50, 46)
  for (const p of teks) {
    // Ditulis baris demi baris: jsPDF tidak memindah halaman sendiri.
    for (const b of doc.splitTextToSize(p, W - 2 * M) as string[]) {
      if (y > H - FOOTER_H - 10) {
        doc.addPage()
        y = 20
      }
      doc.text(b, M, y)
      y += 4.4
    }
    y += 2
  }
  return y + 1
}

export async function buatPdf(d: DokumenPdf) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: d.format ?? 'a4', orientation: d.landscape ? 'landscape' : 'portrait' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const logo = (d.perusahaan.logoUrl ? await muatGambar(d.perusahaan.logoUrl) : null) ?? (await muatGambar('/brand/gostruc-logo-pdf.png'))

  let y = kop(doc, d, logo)
  y = judul(doc, d, y)
  y = kartuInfo(doc, d, y)
  if (d.paragrafAwal?.length) y = paragraf(doc, d.paragrafAwal, y)

  for (const g of d.gambar ?? []) {
    const ukuran: { w: number; h: number } = await new Promise((ok) => {
      const img = new Image()
      img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => ok({ w: 4, h: 3 })
      img.src = g.data
    })
    const ruangJudul = (g.judul ? 6 : 0) + (g.keterangan ? 6 : 0)
    // gambar butuh ruang: kalau sisa halaman kurang dari ±60%, mulai di halaman baru supaya tetap terbaca
    if (g.halamanBaru || H - FOOTER_H - y < H * 0.6) {
      doc.addPage()
      y = 18
    }
    if (g.judul) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(...INK)
      doc.text(g.judul, M, y)
      y += 4
    }
    const maksW = W - 2 * M
    const maksH = H - FOOTER_H - y - 4 - (g.keterangan ? 6 : 0)
    const k = Math.min(maksW / ukuran.w, maksH / ukuran.h)
    const w = ukuran.w * k
    const h = ukuran.h * k
    doc.setDrawColor(...GARIS)
    doc.setLineWidth(0.3)
    doc.addImage(g.data, formatGambar(g.data), M + (maksW - w) / 2, y, w, h, undefined, 'FAST')
    doc.rect(M + (maksW - w) / 2, y, w, h)
    y += h + 3
    if (g.keterangan) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(...ABU)
      doc.text(doc.splitTextToSize(g.keterangan, maksW) as string[], M, y + 2)
      y += 6
    }
    y += ruangJudul > 0 ? 2 : 0
  }

  for (const t of d.tabel) {
    if (t.judul) {
      if (y > H - FOOTER_H - 30) {
        doc.addPage()
        y = 20
      }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(...INK)
      doc.text(t.judul, M, y)
      y += 3
    }
    const body = t.baris.length
      ? t.baris.map((b) =>
          Array.isArray(b)
            ? b
            : [
                {
                  content: b.grup,
                  colSpan: t.kolom.length,
                  styles: { fillColor: BRAND_50, textColor: BRAND_700, fontStyle: 'bold' as const },
                },
              ],
        )
      : [[{ content: t.kosong ?? 'Belum ada data.', colSpan: t.kolom.length, styles: { halign: 'center' as const, textColor: ABU } }]]
    const columnStyles: Record<number, { halign?: 'right'; cellWidth?: number }> = {}
    t.kolom.forEach((k, i) => {
      columnStyles[i] = { ...(k.kanan ? { halign: 'right' as const } : {}), ...(k.lebar ? { cellWidth: k.lebar } : {}) }
    })
    autoTable(doc, {
      startY: y,
      head: [t.kolom.map((k) => ({ content: k.judul, styles: { halign: k.kanan ? 'right' : 'left' } }))],
      body,
      margin: { left: M, right: M, bottom: FOOTER_H + 6, top: 16 },
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 8.2, cellPadding: { top: 2, bottom: 2, left: 2.2, right: 2.2 }, textColor: [40, 40, 36], lineColor: GARIS },
      headStyles: { fillColor: INK, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.8 },
      alternateRowStyles: { fillColor: [251, 250, 248] },
      bodyStyles: { lineWidth: { bottom: 0.15 } },
      columnStyles,
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7
  }

  if (d.ringkasan?.length) {
    const lebar = 82
    const tinggi = d.ringkasan.length * 6.4 + 3
    if (y + tinggi > H - FOOTER_H - 6) {
      doc.addPage()
      y = 20
    }
    const x = W - M - lebar
    doc.setFillColor(...ABU_MUDA)
    doc.roundedRect(x, y, lebar, tinggi, 2.5, 2.5, 'F')
    d.ringkasan.forEach((r, i) => {
      const yy = y + 1.5 + i * 6.4
      if (r.utama) {
        doc.setFillColor(...BRAND)
        doc.roundedRect(x, yy, lebar, 6.4, 2, 2, 'F')
      }
      doc.setFont('helvetica', r.utama ? 'bold' : 'normal')
      doc.setFontSize(r.utama ? 9.5 : 8.5)
      doc.setTextColor(...(r.utama ? ([255, 255, 255] as [number, number, number]) : ABU))
      doc.text(r.label, x + 4, yy + 4.4)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...(r.utama ? ([255, 255, 255] as [number, number, number]) : INK))
      doc.text(r.nilai, x + lebar - 4, yy + 4.4, { align: 'right' })
    })
    y += tinggi + 8
  }

  if (d.paragrafAkhir?.length) y = paragraf(doc, d.paragrafAkhir, y)

  if (d.ttd?.length) {
    // Gambar tanda tangan yang berupa URL dimuat dulu.
    const gambar = await Promise.all(
      d.ttd.map(async (t) => (t.gambar && !t.gambar.startsWith('data:') ? (await muatGambar(t.gambar))?.data ?? null : t.gambar ?? null)),
    )
    const perBaris = Math.min(4, d.ttd.length)
    const lebar = Math.min(60, (W - 2 * M) / perBaris)
    const gap = perBaris > 1 ? (W - 2 * M - lebar * perBaris) / (perBaris - 1) : 0
    const tinggi = 38
    for (let i = 0; i < d.ttd.length; i++) {
      const kol = i % perBaris
      if (kol === 0) {
        if (i > 0) y += tinggi
        if (y + tinggi > H - FOOTER_H - 4) {
          doc.addPage()
          y = 24
        }
      }
      const t = d.ttd[i]
      const x = d.ttd.length === 1 ? W - M - lebar : M + kol * (lebar + gap)
      const cx = x + lebar / 2
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      doc.setTextColor(...ABU)
      doc.text(t.judul, cx, y, { align: 'center' })
      const g = gambar[i]
      if (g) {
        try {
          doc.addImage(g, formatGambar(g), cx - 18, y + 3, 36, 18)
        } catch {
          /* gambar tanda tangan rusak — biarkan kosong */
        }
      }
      doc.setDrawColor(...INK)
      doc.setLineWidth(0.3)
      doc.line(x + 4, y + 24, x + lebar - 4, y + 24)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(...INK)
      doc.text(t.nama || '(..................)', cx, y + 28.5, { align: 'center' })
      if (t.jabatan) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(7.5)
        doc.setTextColor(...ABU)
        doc.text(t.jabatan, cx, y + 32.5, { align: 'center' })
      }
    }
  }

  // Footer di setiap halaman — paling akhir.
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.setDrawColor(...GARIS)
    doc.setLineWidth(0.3)
    doc.line(M, H - FOOTER_H + 4, W - M, H - FOOTER_H + 4)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    doc.setTextColor(...ABU)
    doc.text(`${d.perusahaan.nama}  ·  ${d.jenis}${d.nomor ? ` ${d.nomor}` : ''}`, M, H - FOOTER_H + 9)
    if (d.perusahaan.catatanKaki) {
      doc.setFontSize(6.5)
      doc.text((doc.splitTextToSize(d.perusahaan.catatanKaki, W - 2 * M) as string[])[0], M, H - FOOTER_H + 12.5)
      doc.setFontSize(7.2)
    }
    const hal = `Halaman ${p} dari ${total}`
    doc.text(hal, W - M, H - FOOTER_H + 9, { align: 'right' })
    doc.setTextColor(...BRAND_700)
    doc.text('GoStruc  ·  ', W - M - doc.getTextWidth(hal), H - FOOTER_H + 9, { align: 'right' })
    doc.setFillColor(...BRAND)
    doc.rect(0, H - 1.5, W, 1.5, 'F')
  }

  if (d.tanpaUnduh) return doc.output('blob')
  doc.save(d.namaFile.replace(/[^\w.\- ]+/g, '_'))
}

export const rupiahPdf = (n: number) =>
  'Rp ' + Math.round(n).toLocaleString('id-ID', { maximumFractionDigits: 0 })

export const tanggalPdf = (s?: string | null) =>
  s ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(s)) : ''
