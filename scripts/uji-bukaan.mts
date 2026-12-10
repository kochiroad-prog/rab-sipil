/** Bukaan dinding & atap untuk 3D take-off. npx tsx scripts/uji-bukaan.mts */
import { kotakSejajar, potongDinding, tempelKeDinding, tempelTalang, ukuranAtap, ukuranBukaan } from '../src/lib/takeoff-bukaan.ts'
let gagal = 0
const cek = (n: string, ok: boolean, i?: unknown) => { if (ok) console.log('  ✓', n); else { gagal++; console.log('  ✗', n, i ?? '') } }
const dekat = (a: number, b: number) => Math.abs(a - b) < 1e-6

const dinding = [{ id: 'D', points: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }], tinggi: 3 }]
const t = tempelKeDinding({ x: 100, y: 20 }, dinding, 60)!
cek('titik 20 px dari as menempel ke segmen 1', t?.dindingId === 'D' && t.segmen === 1 && dekat(t.t, 0.25))
cek('sudut segmen horizontal = 0', dekat(t.sudut, 0))
cek('di luar batas tidak menempel', tempelKeDinding({ x: 100, y: 100 }, dinding, 60) === null)
const t2 = tempelKeDinding({ x: 390, y: 150 }, dinding, 60)!
cek('segmen vertikal → sudut 90°', t2.segmen === 2 && dekat(t2.sudut, Math.PI / 2))

const pintu = ukuranBukaan('pintu', { lebar_pintu: 0.9, tinggi_pintu: 2.1 })!
const jendela = ukuranBukaan('jendela', { lebar_jendela: 1.2, tinggi_jendela: 1.2 })!
cek('pintu dari lantai', pintu.bawah === 0 && pintu.atas === 2.1)
cek('jendela ambang atas sejajar pintu, bawah 0,9', dekat(jendela.atas, 2.1) && dekat(jendela.bawah, 0.9))

const kotak = potongDinding(4, 3, [{ ...pintu, pusat: 1 }, { ...jendela, pusat: 3 }])
const luas = kotak.reduce((a, k) => a + (k.akhir - k.mulai) * (k.atas - k.bawah), 0)
cek('luas dinding = penuh − bukaan', dekat(luas, 12 - 0.9 * 2.1 - 1.2 * 1.2), luas)
cek('ada ambang di atas pintu & dinding di bawah jendela', kotak.some((k) => dekat(k.bawah, 2.1)) && kotak.some((k) => k.bawah === 0 && dekat(k.atas, 0.9)))
const tumpuk = potongDinding(4, 3, [{ ...pintu, pusat: 1 }, { ...pintu, pusat: 1.3 }])
const luasT = tumpuk.reduce((a, k) => a + (k.akhir - k.mulai) * (k.atas - k.bawah), 0)
cek('bukaan bertumpuk tidak membuat luas negatif', luasT > 0 && luasT < 12, luasT)
cek('bukaan di ujung dipotong ke panjang dinding', potongDinding(2, 3, [{ ...pintu, pusat: 1.9 }]).every((k) => k.akhir <= 2 + 1e-9))

const k = kotakSejajar([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }])
cek('kotak atap 10×6, pusat (5,3)', dekat(k.panjang, 10) && dekat(k.lebar, 6) && dekat(k.pusat.x, 5) && dekat(k.pusat.y, 3))
const kr = kotakSejajar([{ x: 0, y: 0 }, { x: 0, y: 12 }, { x: 5, y: 12 }, { x: 5, y: 0 }])
cek('bidang memanjang vertikal: bubungan ikut sisi terpanjang', dekat(kr.panjang, 12) && dekat(kr.lebar, 5))
// talang di cucuran atap 12×9, overstek 0,6, 30°, dinding 3,5
const atap = ukuranAtap([{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 9 }, { x: 0, y: 9 }], 3.5, 30, 0.6)
const tl = tempelTalang({ x: 6, y: 9 }, [atap])!
cek('talang di garis dinding pindah ke ujung overstek (y = 9,68)', dekat(tl.y, 9 + 0.6 + 0.08) && dekat(tl.x, 6))
cek('tinggi talang = cucuran − 0,1', dekat(tl.tinggi, 3.5 - 0.6 * Math.tan(Math.PI / 6) - 0.1))
cek('talang sisi utara ke utara', dekat(tempelTalang({ x: 3, y: 0.2 }, [atap])!.y, -0.68))
cek('talang jauh dari atap dibiarkan', tempelTalang({ x: 6, y: 20 }, [atap]) === null)
cek('ujung talang tidak melewati ujung atap', tempelTalang({ x: 13, y: 9 }, [atap])!.x <= 12.6 + 1e-9)
// varian pintu/jendela memakai bentuk induknya
cek('pintu kayu = bukaan pintu', ukuranBukaan('pintu_kayu', { lebar_pintu: 0.8, tinggi_pintu: 2.1 })?.jenis === 'pintu')
cek('pintu PVC KM lebar 0,7', dekat(ukuranBukaan('pintu_pvc_km', { lebar_pintu: 0.7, tinggi_pintu: 2 })!.lebar, 0.7))
cek('jendela nako = bukaan jendela', ukuranBukaan('jendela_nako', { lebar_jendela: 0.6, tinggi_jendela: 1.2 })?.jenis === 'jendela')
console.log(gagal ? `\n${gagal} GAGAL` : '\nSemua lolos')
process.exit(gagal ? 1 : 0)
