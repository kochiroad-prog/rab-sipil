# Menyambungkan GoStruc ke Google Drive

## Kapan ini perlu

Sekarang belum wajib. Semua berkas (foto laporan harian, bukti transfer, invoice,
denah take-off) masih disimpan di Supabase Storage, dan kuota gratisnya 1 GB.
Rabtor sempat hampir memenuhi kuota itu (±5 MB/hari dari foto). Begitu GoStruc
dipakai harian di beberapa proyek, pindahkan berkas besar ke Google Drive. Polanya
sama dengan Rabtor:

> browser unggah ke Supabase (transit) → server memindahkan berkas ke Drive →
> berkas transit dihapus → database hanya menyimpan ID/tautan Drive.

## Langkah demi langkah (± 15 menit)

### 1. Buat project Google Cloud
1. Buka https://console.cloud.google.com, lalu masuk dengan akun Google perusahaan.
2. Klik pemilih project di kiri atas → **New Project** → beri nama `gostruc` → **Create**.

### 2. Aktifkan Google Drive API
1. Buka menu **APIs & Services → Library**.
2. Cari **Google Drive API** → **Enable**.

### 3. Buat Service Account (akun robot yang menulis ke Drive)
1. Buka **APIs & Services → Credentials → Create credentials → Service account**.
2. Nama: `gostruc-drive` → **Create and continue** → lewati pemberian role → **Done**.
3. Klik service account itu → tab **Keys** → **Add key → Create new key → JSON**.
   Satu berkas `.json` akan terunduh. **Simpan baik-baik dan jangan dikirim lewat chat atau WhatsApp.**
4. Catat alamat emailnya (bentuknya `gostruc-drive@gostruc-xxxx.iam.gserviceaccount.com`).

### 4. Siapkan folder di Drive
Cara yang dianjurkan adalah **Shared Drive**, karena service account tidak punya
kuota penyimpanan di My Drive.
1. Di https://drive.google.com, buka **Shared drives → New** → beri nama `GoStruc`.
2. **Manage members** → tambahkan email service account dari langkah 3.4 sebagai **Content manager**.
3. Buka Shared Drive itu, lalu salin ID-nya dari alamat browser:
   `https://drive.google.com/drive/folders/`**`0AbCdEf...`** → bagian tebal adalah ID-nya.

(Kalau akun Anda Google Workspace tanpa Shared Drive, pakai folder biasa yang
dibagikan ke email service account sebagai Editor. Berkas akan memakai kuota
pemilik folder.)

### 5. Simpan rahasia di Vercel
Buka Vercel → project **gostruc / rab-sipil** → **Settings → Environment Variables**,
lalu tambahkan untuk Production + Preview:

| Nama | Isi |
|---|---|
| `GOOGLE_DRIVE_CLIENT_EMAIL` | email service account (langkah 3.4) |
| `GOOGLE_DRIVE_PRIVATE_KEY` | nilai `private_key` dari berkas JSON, termasuk `-----BEGIN PRIVATE KEY-----` … `-----END PRIVATE KEY-----` |
| `GOOGLE_DRIVE_ROOT_ID` | ID Shared Drive/folder (langkah 4.3) |

### 6. Kabari Claude
Cukup tulis: "Drive sudah siap, env sudah diisi". Claude lalu akan:
- membuat `src/lib/google-drive.ts` (unggah, buat subfolder per proyek, hapus),
- memindahkan unggahan foto laporan harian, bukti bayar, invoice, dan denah ke Drive,
- membuat cron pembersih folder transit (seperti `bersih-staging` di Rabtor),
- menyusun folder otomatis: `GoStruc / <Nama Proyek> / {Laporan Harian, Bukti Bayar, Invoice, Denah}`.

## Yang TIDAK dipindah ke Drive
Logo, tanda tangan SPK, dan gambar kecil lain tetap di Supabase. Ukurannya kecil
dan sering dibaca, sedangkan Drive lebih lambat untuk tampil di halaman.
