/**
 * RKS (Rencana Kerja dan Syarat-syarat) — dokumen tertulis aturan main pelaksanaan:
 * ketentuan umum, syarat administrasi, spesifikasi teknis per pekerjaan, dan standar mutu bahan.
 * Pegangan bersama gambar kerja (DED) supaya hasil sesuai standar, bukan sekadar hitungan rupiah.
 * (Berbeda dengan "Cek HPP oleh PM" di Harga & Margin.)
 */
export type BabRks = 'umum' | 'administrasi' | 'teknis' | 'bahan'
export const BAB_RKS: { kunci: BabRks; judul: string; ket: string }[] = [
  { kunci: 'umum', judul: 'Bab I — Ketentuan Umum', ket: 'Lingkup, lokasi, dokumen acuan, para pihak, jam kerja, K3' },
  { kunci: 'administrasi', judul: 'Bab II — Syarat Administrasi', ket: 'Jadwal, laporan, rapat, perubahan pekerjaan, pembayaran, serah terima, pemeliharaan' },
  { kunci: 'teknis', judul: 'Bab III — Spesifikasi Teknis Pekerjaan', ket: 'Cara kerja & toleransi per jenis pekerjaan' },
  { kunci: 'bahan', judul: 'Bab IV — Standar Mutu Bahan', ket: 'Merk/setara, SNI, uji mutu, persetujuan contoh bahan' },
]
export type PasalRks = { bab: BabRks; judul: string; isi: string }

export function templatRks(p: { nama: string; lokasi: string; klien: string; bagian: string[] }): PasalRks[] {
  const lok = p.lokasi || '(lokasi proyek)'
  const out: PasalRks[] = [
    { bab: 'umum', judul: 'Lingkup Pekerjaan', isi: `Pekerjaan yang dimaksud adalah ${p.nama} di ${lok}, meliputi:\n${p.bagian.map((b, i) => `${i + 1}. Pekerjaan ${b}`).join('\n') || '1. (uraikan lingkup pekerjaan)'}\nPelaksana wajib menyediakan tenaga kerja, bahan, peralatan, dan pengawasan sampai pekerjaan selesai sempurna.` },
    { bab: 'umum', judul: 'Dokumen Acuan & Urutan Prioritas', isi: 'Dokumen yang menjadi acuan: (1) SPK/kontrak, (2) Berita acara tambah kurang yang disetujui, (3) RKS ini, (4) Gambar kerja (DED), (5) RAB/penawaran. Bila terdapat perbedaan, berlaku urutan di atas. Perbedaan antara gambar dan RKS wajib ditanyakan kepada pemilik sebelum dikerjakan.' },
    { bab: 'umum', judul: 'Peraturan & Standar', isi: 'Pekerjaan mengikuti SNI yang berlaku (antara lain SNI 2847 beton struktural, SNI 2052 baja tulangan, SNI 15-2049 semen Portland, PUIL 2011 instalasi listrik, SNI 8153 plambing), peraturan bangunan setempat, dan petunjuk pabrik bahan.' },
    { bab: 'umum', judul: 'Keselamatan & Kesehatan Kerja (K3)', isi: 'Pelaksana wajib menyediakan APD (helm, sepatu, sarung tangan, sabuk pengaman untuk pekerjaan di ketinggian), P3K, rambu, dan menjaga kebersihan lokasi. Kecelakaan kerja menjadi tanggung jawab pelaksana.' },
    { bab: 'umum', judul: 'Jam Kerja & Lokasi', isi: 'Jam kerja normal 08.00–17.00. Kerja lembur/malam dengan izin pemilik. Pelaksana menjaga keamanan bahan & alat di lokasi serta tidak mengganggu lingkungan sekitar.' },
    { bab: 'administrasi', judul: 'Jadwal Pelaksanaan', isi: 'Pelaksana menyerahkan jadwal (kurva S) paling lambat 7 hari setelah SPK. Keterlambatan karena pelaksana dikenakan denda sesuai SPK.' },
    { bab: 'administrasi', judul: 'Laporan & Dokumentasi', isi: 'Laporan harian (tenaga, bahan masuk, cuaca, progres) dan foto dokumentasi 0%–50%–100% setiap item pekerjaan. Opname progres dilakukan bersama sebagai dasar BAST bertahap.' },
    { bab: 'administrasi', judul: 'Perubahan Pekerjaan (Tambah Kurang)', isi: 'Setiap perubahan pekerjaan wajib dituangkan dalam Berita Acara Pekerjaan Tambah Kurang yang disetujui pemilik sebelum dikerjakan. Item yang ada di kontrak memakai harga satuan kontrak; item baru memakai harga satuan yang disepakati.' },
    { bab: 'administrasi', judul: 'Persetujuan Bahan', isi: 'Contoh bahan (sample) dan brosur diajukan untuk disetujui pemilik sebelum dipesan. Bahan yang ditolak wajib dikeluarkan dari lokasi dalam 2×24 jam.' },
    { bab: 'administrasi', judul: 'Serah Terima & Pemeliharaan', isi: 'Serah terima pertama (PHO) setelah pekerjaan 100% dan lulus pemeriksaan bersama. Masa pemeliharaan sesuai SPK; cacat selama masa tersebut diperbaiki pelaksana atas biaya sendiri. Serah terima akhir (FHO) setelah masa pemeliharaan, retensi dibayarkan.' },
    { bab: 'teknis', judul: 'Pekerjaan Persiapan', isi: 'Pembersihan lokasi, pengukuran & pemasangan bouwplank dengan waterpass/theodolit, direksi keet & gudang bahan, air kerja dan listrik kerja.' },
    { bab: 'teknis', judul: 'Pekerjaan Tanah & Pondasi', isi: 'Galian sesuai gambar sampai tanah keras; dasar galian dipadatkan dan diberi pasir urug t=5–10 cm. Urugan kembali dipadatkan lapis per lapis maks. 20 cm. Pasangan batu kali campuran 1PC:4PP, celah terisi penuh adukan.' },
    { bab: 'teknis', judul: 'Pekerjaan Beton', isi: 'Mutu beton sesuai gambar (struktur utama minimal fc\' 20 MPa / K-250, praktis K-175). Bekisting kokoh, rapat, dan lurus. Tulangan bebas karat dan minyak, selimut beton minimal 2,5 cm (pelat) dan 4 cm (balok/kolom). Pengecoran dipadatkan dengan vibrator, perawatan (curing) dibasahi minimal 7 hari. Pembongkaran bekisting: sisi 3 hari, bawah pelat/balok 21 hari.' },
    { bab: 'teknis', judul: 'Pekerjaan Dinding & Plester', isi: 'Pasangan bata/hebel tegak lurus, siar rata maks. 1,5 cm, dibasahi sebelum dipasang (bata merah). Setiap luasan 12 m² diberi kolom/balok praktis. Plester t=15 mm campuran 1PC:4PP, area basah 1PC:3PP, diaci setelah plester kering. Toleransi kerataan 3 mm per 2 m.' },
    { bab: 'teknis', judul: 'Pekerjaan Lantai & Keramik', isi: 'Lantai kerja dan screed rata dengan kemiringan area basah 1–2% ke floor drain. Keramik dipasang dengan adukan/semen instan, nat seragam 2–3 mm, tidak kopong (diketuk), pola sesuai gambar, potongan tidak di area terlihat.' },
    { bab: 'teknis', judul: 'Pekerjaan Atap & Plafon', isi: 'Rangka atap sesuai gambar (baja ringan bersertifikat/kayu kelas II diawetkan), sambungan dan angkur sesuai spesifikasi pabrik. Penutup atap tidak bocor, nok dan talang kedap air. Plafon rata, rangka jarak maks. 60 cm, list rapi.' },
    { bab: 'teknis', judul: 'Pekerjaan Kusen, Pintu & Jendela', isi: 'Kusen tegak lurus dan siku, diangkur ke dinding minimal 3 titik per sisi. Daun pintu/jendela membuka-menutup tanpa macet, celah seragam, perlengkapan kunci & engsel terpasang kuat.' },
    { bab: 'teknis', judul: 'Pekerjaan Pengecatan', isi: 'Bidang bersih, kering, dan diplamir. Cat dasar (alkali resistant sealer) 1 lapis, cat akhir minimal 2 lapis hingga warna merata tanpa belang. Warna sesuai persetujuan pemilik.' },
    { bab: 'teknis', judul: 'Instalasi Listrik & Plambing', isi: 'Instalasi listrik sesuai PUIL, kabel dalam pipa conduit, setiap kelompok diberi MCB, grounding < 5 ohm, diuji sebelum serah terima. Pipa air bersih PVC/PPR diuji tekan 10 bar selama 1 jam tanpa bocor; pipa air kotor kemiringan minimal 1%.' },
    { bab: 'bahan', judul: 'Ketentuan Umum Bahan', isi: 'Semua bahan baru, bermutu baik, ber-SNI bila tersedia, sesuai merk dalam RAB atau setara yang disetujui pemilik secara tertulis. Bahan disimpan terlindung dari hujan dan kelembapan.' },
    { bab: 'bahan', judul: 'Semen, Pasir, Batu & Air', isi: 'Semen Portland SNI dalam kantong utuh tidak menggumpal. Pasir pasang bersih, kadar lumpur maks. 5%. Kerikil/split keras, gradasi baik, ukuran maks. 2/3 cm untuk beton. Air kerja bersih, tidak berminyak, tidak payau.' },
    { bab: 'bahan', judul: 'Besi Tulangan', isi: 'Baja tulangan SNI 2052, BJTS 420 (ulir) / BJTP 280 (polos), diameter sesuai gambar dengan toleransi pabrik, bebas karat lepas. Bila diminta, disertai sertifikat uji pabrik.' },
  ]
  return out
}

/** Ringkas daftar pasal untuk konteks AI. */
export const teksPasal = (ps: { bab: string; judul: string; isi: string }[]) => ps.map((p) => `[${p.bab}] ${p.judul}\n${p.isi}`).join('\n\n')
