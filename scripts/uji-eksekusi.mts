/**
 * Uji aturan eksekusi GoStruc (SPK tiga tahap, termin berurutan, bonus, pilar produksi).
 * Jalankan: node --experimental-strip-types scripts/uji-eksekusi.mts
 */
import {
  syaratNilaiFinal,
  penahanTermin,
  polaTermin,
  hitungBonus,
  saranBonus,
  nilaiTetap,
  bolehUbahNilai,
  spkBolehDibayar,
} from '../src/lib/tahap-spk.ts'
import { bacaPilar, siapProduksi, statusKontrol } from '../src/lib/kesiapan.ts'

let gagal = 0
const cek = (n: string, ok: boolean, info?: unknown) => {
  if (ok) console.log('  ✓', n)
  else {
    gagal++
    console.log('  ✗', n, info ?? '')
  }
}
const T = (id: string, amount: number, status: string, sort: number, extra: object = {}) => ({
  id, amount, status, sort, created_at: `2026-12-0${sort + 1}`, ...extra,
})

console.log('\n1. Syarat Nilai Final')
{
  const dasar = { grand_total: 10_000_000, porsi_tetap_pct: 80, worker_name: 'Pak Ali', worker_phone: '0812', jumlahItem: 2 }
  cek('termin = 80% → lolos', syaratNilaiFinal({ ...dasar, termins: [T('a', 4_000_000, 'pending', 0), T('b', 4_000_000, 'pending', 1)] }).length === 0)
  const s = syaratNilaiFinal({ ...dasar, termins: [T('a', 10_000_000, 'pending', 0)] })
  cek('termin = 100% ditolak (bonus harus terpisah)', s.some((x) => x.includes('upah tetap')), s)
  cek('tanpa HP ditolak', syaratNilaiFinal({ ...dasar, worker_phone: '', termins: [T('a', 8_000_000, 'pending', 0)] }).length === 1)
  cek('termin bonus tidak dihitung ke upah tetap', syaratNilaiFinal({ ...dasar, termins: [T('a', 8_000_000, 'pending', 0), T('x', 2_000_000, 'pending', 9, { is_bonus: true })] }).length === 0)
  cek('hanya draft yang boleh diubah', bolehUbahNilai('draft') && !bolehUbahNilai('final') && !bolehUbahNilai('agreed'))
  cek('final belum boleh dibayar, agreed boleh', !spkBolehDibayar('final') && spkBolehDibayar('agreed'))
}

console.log('\n2. Termin berurutan')
{
  const ts = [T('t1', 1, 'paid', 0), T('t2', 1, 'pending', 1), T('t3', 1, 'pending', 2), T('r', 1, 'pending', 0, { is_retensi: true }), T('b', 1, 'pending', 0, { is_bonus: true })]
  cek('termin 2 boleh (termin 1 lunas)', penahanTermin(ts, 't2') === null)
  cek('termin 3 ditahan termin 2', penahanTermin(ts, 't3')?.id === 't2')
  cek('retensi menunggu semua termin biasa', penahanTermin(ts, 'r')?.id === 't2')
  cek('bonus paling akhir', penahanTermin(ts, 'b')?.id === 't2')
  cek('cancelled tidak menahan', penahanTermin([T('a', 1, 'cancelled', 0), T('b', 1, 'pending', 1)], 'b') === null)
  const p = polaTermin(8_000_001, [30, 40, 30])
  cek('pola termin menjumlah tepat', p.reduce((a, b) => a + b, 0) === 8_000_001, p)
}

console.log('\n3. Bonus 7-2-1 / 8-2 / 9-1')
{
  const m = hitungBonus(10_000_000, 70, 'mandor', { jadwal_biaya: 100, selesai_qc: 0 })
  cek('mandor: pool 30% = 3 jt', m.pool === 3_000_000)
  cek('mandor: jadwal&biaya penuh = 2 jt, QC gagal = 0', m.dicapai === 2_000_000 && m.hangus === 1_000_000, m)
  const t = hitungBonus(10_000_000, 80, 'tukang', { volume_standar: 75 })
  cek('tukang: 75% volume lolos → 1,5 jt dari 2 jt', t.dicapai === 1_500_000)
  const k = hitungBonus(10_000_000, 90, 'kenek', { tanggung_jawab: 100, disiplin: 100 })
  cek('kenek: 2 dari 3 kriteria → 2/3 dari 1 jt', Math.abs(k.dicapai - 666_666) <= 1 && !k.lengkap, k)
  cek('tetap + pool = nilai SPK', nilaiTetap(10_000_001, 80) + hitungBonus(10_000_001, 80, 'tukang', {}).pool === 10_000_001)
  const s = saranBonus({ peran: 'tukang', volumeTarget: 100, volumeLolos: 82, hariLaporan: 0, hariHadir: 0, biayaTerkendali: null, tepatWaktu: null, proyekSelesai: false, adaGagalQc: false })
  cek('saran tukang dari volume lolos QC = 82%', s.volume_standar === 82)
  const sk = saranBonus({ peran: 'kenek', volumeTarget: 0, volumeLolos: 0, hariLaporan: 20, hariHadir: 18, biayaTerkendali: null, tepatWaktu: null, proyekSelesai: false, adaGagalQc: false })
  cek('saran kenek: disiplin 90%, tanggung jawab manual', sk.disiplin === 90 && sk.tanggung_jawab === null)
}

console.log('\n4. Pilar produksi')
{
  const f = { jumlahBarisRab: 5, hargaJual: 100, marginPct: 20, marginFloorPct: 15, penawaranDiterima: 1, spk: [{ status: 'final' }, { status: 'cancelled' }], totalUangMasuk: 1 }
  cek('semua fakta ada → siap', siapProduksi(bacaPilar(f, 'p')))
  cek('SPK draft menahan', !siapProduksi(bacaPilar({ ...f, spk: [{ status: 'draft' }] }, 'p')))
  cek('tanpa SPK menahan', !siapProduksi(bacaPilar({ ...f, spk: [{ status: 'cancelled' }] }, 'p')))
  cek('tanpa DP menahan', !siapProduksi(bacaPilar({ ...f, totalUangMasuk: 0 }, 'p')))
  cek('margin di bawah batas menahan', !siapProduksi(bacaPilar({ ...f, marginPct: 14.9 }, 'p')))
  cek('kontrol: 95% = waspada, 101% = lewat', statusKontrol({ key: 'a', label: '', anggaran: 100, komitmen: 95, realisasi: 0 }) === 'waspada' && statusKontrol({ key: 'a', label: '', anggaran: 100, komitmen: 101, realisasi: 0 }) === 'lewat')
}

console.log(gagal ? `\n${gagal} UJI GAGAL` : '\nSemua uji eksekusi lolos.')
process.exit(gagal ? 1 : 0)
