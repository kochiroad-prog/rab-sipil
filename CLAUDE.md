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

## Kontrak: SPK Kontrak, Tambah Kurang, BAST, RKS (12 Des 2026)
- Satu sumber nilai kontrak: `muatKontrak()` di `src/lib/kontrak-data.ts` (SPK kontrak aktif → penawaran
  terakhir/diterima → harga jual RAB), rekap CCO di `rekapKontrak()` (`src/lib/kontrak.ts`). Hanya CCO
  berstatus `disetujui` yang mengubah nilai kontrak akhir; BAST memakai nilai akhir itu.
- Tambah kurang (`project_cco` + `project_cco_items`): item kontrak = harga satuan kontrak (setelah diskon penawaran),
  item baru = harga nego. CCO disetujui terkunci; ubah = kembalikan ke draf. TIDAK mengubah RAB/HPP.
- BAST (`project_bast`): tahap (progres kumulatif) / PHO (100%, mulai pemeliharaan) / FHO (cairkan retensi, proyek → `done`).
  Tagihan dihitung server di `hitungBast()`; checklist wajib lengkap sebelum "ditandatangani".
- SPK Kontrak (`project_spk_kontrak`) = SPK klien → GoStruc (beda dengan `manpower_spk` = SPK tukang). Sinkron OMNISALES
  lewat `src/lib/omnisales.ts` ⇄ `OMNISALES/app/api/integrasi/gostruc/spk` dengan header `x-gostruc-secret`
  (env `GOSTRUC_INTEGRATION_SECRET` sama di kedua Vercel). Penaut di OMNISALES: baris `[GoStruc:<project_id>]` di `catatan`.
- RKS dokumen (`project_rks`, `project_rks_pasal`, `project_rks_log`) = syarat & spesifikasi teknis. Setiap ubah/hapus/tambah
  WAJIB lewat aksi di `rks/actions.ts` (mencatat log; bila sudah disetujui → kembali draf, versi naik saat disetujui ulang).
  "Cek HPP oleh PM" di Harga & Margin (kolom lama `projects.rks_*`) BUKAN RKS — labelnya sudah diganti.
- AI Claude lewat OpenRouter: `tanyaClaude()` di `src/lib/ai-claude.ts`, model env `OPENROUTER_CLAUDE_MODEL`
  (bawaan `anthropic/claude-sonnet-5.5`, otomatis turun ke cadangan bila nama model ditolak). Dipakai baca foto borongan
  (`/api/ai/borongan-foto`) dan RKS (`/api/ai/rks`). Foto borongan diperkecil di browser (`kompresGambar`) & tersimpan otomatis.

## Navigasi proyek (12 Des 2026)
- Status langkah kerja satu proyek dihitung SATU tempat: `muatAlurProyek()` di `src/lib/alur-proyek.ts` (4 fase:
  Perencanaan, Kontrak, Pelaksanaan, Serah terima). Dipakai sidebar (`ProyekNav`), bilah fase (`FaseProyek`) dan kartu
  "Perlu tindakan" di Ringkasan. Menambah langkah/menu proyek = tambah di sini, jangan menghitung status di tempat lain.
- Sidebar: menu global tetap tampil (pola Rabtor). Proyek aktif disimpan `ProyekAktifProvider` (localStorage); di dalam
  proyek menu fase terbuka, di menu global terlipat jadi satu baris "Kembali ke proyek".
- "Ukur volume" = tab bersama (`TabUkur`) di atas Take-off, Borongan, Backup Volume/Template, dan `/ukur?tab=impor|foto`.
  RAB tetap di halaman proyek (`#rab`) karena banyak aksi me-revalidate `/projects/[id]`.
- Proyek "Renovasi & Penawaran Hogwart Lantai 2" dan "Renovasi & Perawatan Rumah Hogwart — Borongan Tukang" adalah proyek
  BETULAN milik pemilik — datanya jangan diubah untuk uji. Uji pakai proyek "Demo Rumah 2 Lantai".

## Survei toko & kenaikan harga (12 Des 2026)
- PDF "Permohonan Penawaran Harga" (`src/lib/pdf-permohonan-harga.ts`, tombol di Rincian material) — isian data toko
  SAMA urutannya dengan form Supplier. Hasil isian difoto → `/api/ai/survei-toko` (Claude) → `SurveiTokoModal` di /suppliers
  → `simpanHasilSurvei()` (`suppliers/survei-actions.ts`): supplier baru/perbarui yang serupa, harga masuk
  `material_suppliers` (+merk, satuan_jual, berlaku_sampai) & `material_price_history`; harga utama material hanya
  diganti bila dicentang. Foto & ketentuan disimpan di `supplier_surveys`.
- Kenaikan harga per supplier (`naikkanHargaSupplier`): semua/beberapa material, persen (boleh negatif), harga utama ikut
  hanya bila supplier itu supplier utamanya & opsi dicentang. Tercatat di `supplier_kenaikan_harga` + riwayat harga.
  Harga utama material SELALU lewat jalur owner/`material_overrides` (material bawaan tidak boleh disunting langsung).
