/** Daftar event notifikasi WA — modul murni supaya bisa dipakai komponen client. */
export type WaEvent = { key: string; label: string; grup: string; contoh: string }

/** Daftar event notifikasi. Tiap event punya tujuan sendiri (grup/kontak/nomor). */
export const WA_EVENTS: WaEvent[] = [
  { key: 'produksi_mulai', label: 'Proyek masuk produksi', grup: 'Proyek', contoh: 'Proyek masuk PRODUKSI\nRenovasi Rumah …\nMargin: 24,5%' },
  { key: 'uang_masuk', label: 'Uang masuk dari klien', grup: 'Keuangan', contoh: 'Uang masuk dari klien\nJenis: DP\nJumlah: Rp 25.000.000' },
  { key: 'invoice_masuk', label: 'Invoice supplier masuk', grup: 'Purchasing', contoh: 'Invoice supplier masuk\nPO: PO-00012' },
  { key: 'po_dibuat', label: 'PO dibuat', grup: 'Purchasing', contoh: 'PO baru PO-00012 · Toko Bangunan Jaya' },
  { key: 'pembayaran_berhasil', label: 'Pembayaran material/upah', grup: 'Keuangan', contoh: 'Pembayaran upah berhasil\nTermin 2 · Rp 4.000.000' },
  { key: 'spk_disetujui', label: 'SPK disepakati', grup: 'Tenaga kerja', contoh: 'SPK disepakati\nNo: SPK-0012' },
  { key: 'bonus_siap', label: 'Bonus kinerja siap dibayar', grup: 'Tenaga kerja', contoh: 'Bonus kinerja siap dibayar\nBonus: Rp 1.500.000 dari Rp 2.500.000' },
  { key: 'laporan_harian', label: 'Laporan harian tersimpan', grup: 'Lapangan', contoh: 'Laporan harian 9 Des · 3 hadir · 1 gagal QC' },
  { key: 'alat_telat', label: 'Alat belum dikembalikan', grup: 'Gudang', contoh: 'Alat belum kembali: Molen 350L' },
  { key: 'servis_alat', label: 'Jadwal servis alat', grup: 'Gudang', contoh: 'Servis alat jatuh tempo' },
  { key: 'follow_up_penawaran', label: 'Follow-up surat penawaran', grup: 'Sales', contoh: 'Penawaran SPH-012 belum dijawab 7 hari' },
]

