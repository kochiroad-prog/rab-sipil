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
