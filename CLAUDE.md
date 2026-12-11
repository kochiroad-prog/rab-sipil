# GoStruc — aturan tetap

## Setiap bahan WAJIB punya padanan di menu Material (10 Des 2026)
- Tidak boleh ada komponen bahan (`ahsp_components` ber-`component_type='material'`,
  `borongan_materials`) dengan `material_id` NULL. Bahan yang belum ada di Material
  **didaftarkan otomatis** sebagai material milik user, lalu ditautkan.
- Satu-satunya jalannya: `pastikanMaterial()` di `src/lib/daftar-material.ts`
  (cari nama+satuan yang sama dulu, baru daftar; kategori ditebak `tebakKategori()`).
  Sudah dipasang di: resep borongan (`terapkanSaran`), input manual borongan
  (`simpanMaterial`), tombol Daftarkan, `terbitkanKeRab` (jaring terakhir), dan
  komponen AHSP ketikan (`addAhspComponent`).
- **Penulis bahan baru (resep, importer, AI, template) WAJIB lewat helper yang sama.**
- Pemicu: "Panel plafon PVC" dari resep borongan muncul di RAB & Purchasing tapi
  tidak ada di menu Material — harganya tebakan resep, tidak bisa diatur, dan
  Purchasing tidak bisa membawa supplier/merk. 19 bahan lama sudah ditautkan ulang.

## Borongan: harga tukang = JASA SAJA secara bawaan (10 Des 2026, dikoreksi pemilik)
- Bawaan (`borongan_sheets.termasuk_material = false`): HPP = upah tukang + material estimator,
  material masuk Purchasing. Ini yang BENAR untuk demo "Renovasi & Perawatan Rumah"
  (upah Rp 52,5 jt + material Rp 42,2 jt). Jangan ubah bawaan ini tanpa konfirmasi pemilik.
- Pilihan per lembar "Pemborong — sudah termasuk material" (`true`): harga RAB = harga tukang,
  breakdown hanya membagi porsi, `rab_items.material_pemborong = true` → tidak dibeli Purchasing.
- Nama zona tampil sebagai `labelZona()`; mengganti nama zona ikut mengganti nama AHSP [Borongan]
  & bagian RAB. Zona selalu urut alfabet (`urutKodeZona`), terbit ke RAB urut zona.

## RAB dari take-off selalu mengikuti ukurannya (10 Des 2026)
- `sinkronRabTakeoff()` di takeoff/actions.ts: baris RAB ber-`dari_takeoff` diperbarui volumenya,
  dan DIHAPUS bila ukurannya/lembarnya dihapus atau tautan AHSP-nya dilepas. Dipanggil di
  `hapusMark`, `hapusLembar`, `simpanMark` (lewat `after()`), dan awal `kirimKeRab`.
  Baris BARU tetap hanya lewat tombol "Kirim ke RAB".

## Koreksi kebutuhan material & RKS (11 Des 2026)
- Koreksi ± per material di `project_material_specs.koreksi_qty` (+ alasan wajib). Satu jalur hitung:
  `rincianMaterialProyek()` → `koreksiPerBaris()` membagi biaya koreksi ke baris RAB pemakainya
  (porsi qty) di `muatDataHarga`, jadi HPP, penawaran, dan rincian selalu sama; Purchasing
  menerima `koreksi` di `aggregateMaterials()`.
- RKS: PM menyetujui di Harga & Margin; `projects.rks_potret` memotret HPP langsung + qty/harga tiap
  material + jumlah baris RAB (BUKAN markup). `statusRks()` membandingkan → 'berubah' bila beda.
  PDF/cetak penawaran dikunci selama RKS belum 'disetujui'. Semua perubahan tercatat di `project_harga_log`.
