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

## Borongan: harga tukang bawaannya SUDAH termasuk material (10 Des 2026)
- `borongan_sheets.termasuk_material` (default true). Saat terbit: harga satuan RAB = harga tukang;
  breakdown material hanya MEMBAGI harga itu (porsi material + jasa = harga tukang, material
  diskalakan turun bila perkiraannya melebihi harga), dan `rab_items.material_pemborong = true`
  sehingga Purchasing tidak membelinya. Mode "kami beli sendiri" = perilaku lama (upah + material).
- Pemicu: demo "Renovasi & Perawatan Rumah" — material estimator Rp 42,8 jt ditumpuk di atas
  borongan Rp 52,5 jt yang sudah all-in.
- Nama zona tampil sebagai `labelZona()`; mengganti nama zona ikut mengganti nama AHSP [Borongan]
  & bagian RAB. Zona selalu urut alfabet (`urutKodeZona`), terbit ke RAB urut zona.

## RAB dari take-off selalu mengikuti ukurannya (10 Des 2026)
- `sinkronRabTakeoff()` di takeoff/actions.ts: baris RAB ber-`dari_takeoff` diperbarui volumenya,
  dan DIHAPUS bila ukurannya/lembarnya dihapus atau tautan AHSP-nya dilepas. Dipanggil di
  `hapusMark`, `hapusLembar`, `simpanMark` (lewat `after()`), dan awal `kirimKeRab`.
  Baris BARU tetap hanya lewat tombol "Kirim ke RAB".
