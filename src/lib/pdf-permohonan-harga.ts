/**
 * PDF "Permohonan Penawaran Harga Material" untuk survei ke toko.
 * Isian data toko disusun SAMA dengan formulir Supplier (/suppliers) supaya hasil survei
 * bisa langsung diketik ulang ke database Supplier + harga material.
 * Murni: hanya menyusun DokumenPdf, tidak menghitung apa pun.
 */
import type { DokumenPdf, Perusahaan } from '@/lib/pdf-gostruc'
import { tanggalPdf } from '@/lib/pdf-gostruc'
import { JENIS_SUPPLIER } from '@/lib/supplier-konstanta'

export type BarisPermohonan = { nama: string; satuan: string; qty: number; merk: string | null; spesifikasi: string | null }

const KOSONG = '\n'
const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })

export function dokumenPermohonanHarga(o: {
  kop: Perusahaan
  proyek: { nama: string; lokasi: string | null }
  baris: BarisPermohonan[]
  denganQty: boolean
  pemohon: { nama: string; kontak: string | null }
}): DokumenPdf {
  const hariIni = new Date().toISOString().slice(0, 10)
  const isianToko: string[][] = [
    ['Nama toko (lengkap, sesuai papan/nota)', KOSONG],
    ['Jenis toko', `Lingkari: ${JENIS_SUPPLIER.filter((j) => j !== 'Lainnya').slice(0, 10).join(' / ')} / Lainnya: ..........`],
    ['Kanal', 'Offline (toko fisik)  /  Online (marketplace/web)'],
    ['Kategori', 'Material  /  Operasional'],
    ['Nama kontak / sales', KOSONG],
    ['No. WhatsApp', KOSONG],
    ['Email', KOSONG],
    ['Alamat lengkap', '\n\n'],
    ['Kota', KOSONG],
    ['Link Google Maps', KOSONG],
    ['Link toko online (Tokopedia/Shopee/web)', KOSONG],
    ['Bank', KOSONG],
    ['Nama pemilik rekening', KOSONG],
    ['No. rekening', KOSONG],
  ]
  const kolomMat = o.denganQty
    ? [
        { judul: 'No', lebar: 9 },
        { judul: 'Material' },
        { judul: 'Merk / spesifikasi diminta', lebar: 46 },
        { judul: 'Kebutuhan', kanan: true, lebar: 22 },
        { judul: 'Sat', lebar: 14 },
        { judul: 'Merk tersedia', lebar: 34 },
        { judul: 'Harga satuan (Rp)', kanan: true, lebar: 34 },
        { judul: 'Satuan jual / ket.', lebar: 34 },
      ]
    : [
        { judul: 'No', lebar: 9 },
        { judul: 'Material' },
        { judul: 'Merk / spesifikasi diminta', lebar: 52 },
        { judul: 'Sat', lebar: 16 },
        { judul: 'Merk tersedia', lebar: 40 },
        { judul: 'Harga satuan (Rp)', kanan: true, lebar: 38 },
        { judul: 'Satuan jual / ket.', lebar: 38 },
      ]
  const barisMat = o.baris.map((b, i) => {
    const diminta = [b.merk ? `${b.merk} (atau setara)` : 'Setara / rekomendasi toko', b.spesifikasi].filter(Boolean).join(' — ')
    return o.denganQty
      ? [String(i + 1), b.nama, diminta, angka(b.qty), b.satuan, KOSONG, '', '']
      : [String(i + 1), b.nama, diminta, b.satuan, KOSONG, '', '']
  })

  return {
    jenis: 'Permohonan Penawaran Harga Material',
    tanggal: hariIni,
    perusahaan: o.kop,
    landscape: true,
    kepada: { judul: 'Kepada', baris: ['Yth. Pemilik / Bagian Penjualan', 'Toko: ...........................................', 'di tempat'] },
    info: [
      ['Proyek', o.proyek.nama],
      ['Lokasi proyek', o.proyek.lokasi || '-'],
      ['Jumlah item', `${o.baris.length} material`],
      ['Pemohon', [o.pemohon.nama, o.pemohon.kontak].filter(Boolean).join(' · ') || '-'],
    ],
    paragrafAwal: [
      `Dengan hormat, kami mohon kesediaan Bapak/Ibu memberikan harga satuan untuk material di bawah ini${o.proyek.lokasi ? ` (pengiriman ke ${o.proyek.lokasi})` : ''}. Bila merk yang diminta tidak tersedia, mohon tuliskan merk setara yang tersedia beserta harganya.`,
    ],
    tabel: [
      { judul: 'A. Data toko (mohon diisi lengkap — untuk database pemasok kami)', kolom: [{ judul: 'Data', lebar: 78 }, { judul: 'Isian' }], baris: isianToko },
      { judul: 'B. Daftar harga material', kolom: kolomMat, baris: barisMat, kosong: 'Tidak ada material.' },
      {
        judul: 'C. Ketentuan harga',
        kolom: [{ judul: 'Ketentuan', lebar: 78 }, { judul: 'Isian' }],
        baris: [
          ['Harga berlaku sampai tanggal', '........ / ........ / ............'],
          ['Harga sudah termasuk PPN?', 'Ya  /  Tidak'],
          ['Ongkos kirim ke lokasi proyek', 'Gratis  /  Rp ..........................  /  Tidak melayani kirim'],
          ['Minimal order / ketersediaan stok', KOSONG],
          ['Cara bayar', 'Tunai  /  Transfer  /  Tempo ........ hari'],
          ['Tanggal survei', `${tanggalPdf(hariIni)}`],
        ],
      },
    ],
    paragrafAkhir: ['Atas bantuan dan kerja samanya kami ucapkan terima kasih.'],
    ttd: [
      { judul: 'Toko (nama, tanda tangan & stempel),', nama: '(................................)' },
      { judul: 'Pemohon,', nama: o.pemohon.nama || o.kop.nama, jabatan: o.kop.nama },
    ],
    namaFile: `Permohonan Harga - ${o.proyek.nama.replace(/[^\w\s-]+/g, '').slice(0, 60)}.pdf`,
  }
}
