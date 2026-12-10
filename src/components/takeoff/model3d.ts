/**
 * Model 3D parametrik hasil take-off.
 *
 * Tiap ukuran berpreset digambar sebagai benda yang dimaksud, dengan ukuran dari
 * parameternya — bukan lagi balok/silinder seragam:
 *  - kolom b×h×tinggi, footplat, sloof, balok, pondasi trapesium
 *  - dinding dilubangi pintu/jendela/bouvenlight yang diklik di dekatnya
 *  - pintu (kusen + daun terbuka), jendela (kusen + kaca + mullion), bouvenlight (kisi)
 *  - atap pelana dari kemiringan & overstek, kanopi, plafon, keramik bertekstur
 *  - lampu, stop kontak, saklar, panel, kran, closet, AC, exhaust, toren, septictank
 * Mengubah parameter di kartu ukuran langsung mengubah bentuknya.
 */
import type * as THREEType from 'three'
import { PRESET_BY_KEY, dasarPreset, paramEfektif, type MarkPustaka } from '@/lib/takeoff-pustaka'
import { kotakSejajar, potongDinding, tempelKeDinding, tempelTalang, ukuranAtap, ukuranBukaan, type Bukaan, type GarisDinding } from '@/lib/takeoff-bukaan'

type T = typeof THREEType
export type Mark3D = MarkPustaka & { warna: string }

const TEBAL_DINDING: Record<string, number> = { dinding_bata: 0.15, dinding_hebel: 0.12, partisi_gypsum: 0.1 }
const LAPISAN_DINDING = new Set(['cat_ulang', 'keramik_dinding'])
const BUKAAN = new Set(['pintu', 'jendela', 'boven'])

function teksturKanvas(THREE: T, gambar: (c: CanvasRenderingContext2D, n: number) => void, n = 128) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = n
  gambar(cv.getContext('2d')!, n)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export function buatPustakaBahan(THREE: T) {
  const keramik = teksturKanvas(THREE, (c, n) => {
    c.fillStyle = '#f3efe7'
    c.fillRect(0, 0, n, n)
    c.strokeStyle = '#c9c1b4'
    c.lineWidth = 3
    c.strokeRect(1.5, 1.5, n - 3, n - 3)
  })
  const genteng = teksturKanvas(THREE, (c, n) => {
    c.fillStyle = '#a4472c'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 4; i++) {
      const g = c.createLinearGradient(0, (i * n) / 4, 0, ((i + 1) * n) / 4)
      g.addColorStop(0, '#c0583a')
      g.addColorStop(1, '#7d3220')
      c.fillStyle = g
      c.fillRect(0, (i * n) / 4, n, n / 4 - 2)
    }
    c.fillStyle = 'rgba(0,0,0,.25)'
    for (let x = 0; x < n; x += n / 4) c.fillRect(x, 0, 2, n)
  })
  const bata = teksturKanvas(THREE, (c, n) => {
    c.fillStyle = '#efe9df'
    c.fillRect(0, 0, n, n)
  })
  const kayu = teksturKanvas(THREE, (c, n) => {
    c.fillStyle = '#9a6a3f'
    c.fillRect(0, 0, n, n)
    c.strokeStyle = 'rgba(60,35,15,.35)'
    for (let x = 4; x < n; x += 9) {
      c.beginPath()
      c.moveTo(x, 0)
      c.bezierCurveTo(x + 4, n / 3, x - 4, (2 * n) / 3, x + 2, n)
      c.stroke()
    }
  })
  const rumput = teksturKanvas(THREE, (c, n) => {
    c.fillStyle = '#5f9b3c'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 900; i++) {
      c.fillStyle = Math.random() > 0.5 ? 'rgba(40,90,25,.45)' : 'rgba(150,200,90,.35)'
      c.fillRect(Math.random() * n, Math.random() * n, 1.5, 3)
    }
  })
  const paving = teksturKanvas(THREE, (c, n) => {
    c.fillStyle = '#8d8a84'
    c.fillRect(0, 0, n, n)
    c.strokeStyle = '#5f5c57'
    c.lineWidth = 2
    for (let r = 0; r < 4; r++) {
      const y = (r * n) / 4
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(n, y)
      c.stroke()
      for (let k = 0; k < 2; k++) {
        const x = ((k + (r % 2) * 0.5) * n) / 2
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x, y + n / 4)
        c.stroke()
      }
    }
  })
  const koral = teksturKanvas(THREE, (c, n) => {
    c.fillStyle = '#d8d2c6'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 260; i++) {
      const g = 120 + Math.random() * 110
      c.fillStyle = `rgb(${g},${g - 8},${g - 20})`
      c.beginPath()
      c.ellipse(Math.random() * n, Math.random() * n, 2 + Math.random() * 3, 2 + Math.random() * 2.5, Math.random() * 3, 0, Math.PI * 2)
      c.fill()
    }
  })
  const brc = teksturKanvas(THREE, (c, n) => {
    c.clearRect(0, 0, n, n)
    c.strokeStyle = '#d9dde2'
    c.lineWidth = 3
    for (let x = 0; x <= n; x += n / 4) {
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x, n)
      c.stroke()
    }
    for (let y = 0; y <= n; y += n / 2) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(n, y)
      c.stroke()
    }
  })
  const std = (o: THREEType.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o })
  return {
    tekstur: { keramik, genteng, bata, kayu, rumput, paving, koral, brc },
    beton: std({ color: '#b9b5ad', roughness: 0.95 }),
    batu: std({ color: '#857c6d', roughness: 1 }),
    dinding: std({ color: '#efe9df', map: bata }),
    hebel: std({ color: '#f4f2ee' }),
    gypsum: std({ color: '#fbfbf8' }),
    kusen: std({ color: '#ffffff', map: kayu, roughness: 0.6 }),
    daun: std({ color: '#e8d2b4', map: kayu, roughness: 0.55 }),
    kaca: new THREE.MeshStandardMaterial({ color: '#9fd3f5', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide }),
    logam: std({ color: '#c8ccd2', metalness: 0.7, roughness: 0.3 }),
    krom: std({ color: '#e6e9ee', metalness: 0.9, roughness: 0.15 }),
    putih: std({ color: '#fbfbfb', roughness: 0.35 }),
    gelap: std({ color: '#2b2f36', roughness: 0.5 }),
    keramikLantai: std({ color: '#ffffff', map: keramik, roughness: 0.3 }),
    keramikDinding: std({ color: '#ffffff', map: keramik.clone(), roughness: 0.3 }),
    genteng: std({ color: '#ffffff', map: genteng, roughness: 0.7, side: THREE.DoubleSide }),
    plafon: std({ color: '#ffffff', transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    lampu: new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffd36b', emissiveIntensity: 1.4 }),
    seng: std({ color: '#aeb6bf', metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide }),
    polikarbonat: new THREE.MeshStandardMaterial({ color: '#bfe3f2', transparent: true, opacity: 0.45, side: THREE.DoubleSide, roughness: 0.2 }),
    tanah: std({ color: '#8b6b4a', transparent: true, opacity: 0.7 }),
    pipaBersih: std({ color: '#2b8be6', roughness: 0.4 }),
    pipaKotor: std({ color: '#7f8792', roughness: 0.5 }),
    kabel: std({ color: '#e5b31b', roughness: 0.5 }),
    toren: std({ color: '#2f6fd6', roughness: 0.45 }),
    rumput: std({ color: '#ffffff', map: rumput, roughness: 1 }),
    paving: std({ color: '#ffffff', map: paving, roughness: 0.9 }),
    koral: std({ color: '#ffffff', map: koral, roughness: 1 }),
    brc: new THREE.MeshStandardMaterial({ map: brc, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.35 }),
    plesterLuar: std({ color: '#ece6da', roughness: 0.95 }),
    besiGelap: std({ color: '#2f3237', metalness: 0.6, roughness: 0.4 }),
    daunPohon: std({ color: '#3f7f34', roughness: 0.9 }),
    batang: std({ color: '#6b4a2f', roughness: 1 }),
    air: new THREE.MeshStandardMaterial({ color: '#3aa0d8', transparent: true, opacity: 0.6, roughness: 0.05, metalness: 0.1 }),
    tanahGelap: std({ color: '#3d3a36', roughness: 1 }),
  }
}
export type Bahan = ReturnType<typeof buatPustakaBahan>

export function buangBahan(b: Bahan) {
  for (const v of Object.values(b)) {
    if (v && typeof (v as { dispose?: () => void }).dispose === 'function') (v as { dispose(): void }).dispose()
  }
  for (const t of Object.values(b.tekstur)) t.dispose()
}

/** Bangun seluruh model dari daftar ukuran. Semua satuan dalam meter. */
export type OpsiModel = {
  /** Tinggi lantai dari susunan gedung (dinding tertinggi di semua lembar lantai ini). 0 untuk lembar atap. */
  tinggiLantai?: number
  /** Plat di lembar lantai ≥ 2 adalah plat lantai itu sendiri (di dasar), bukan dak di atasnya. */
  platDiDasar?: boolean
}

export function bangunModel(THREE: T, bahan: Bahan, marks: Mark3D[], pxPerM: number, sel: string | null, opsi: OpsiModel = {}) {
  const root = new THREE.Group()
  const m2 = (p: { x: number; y: number }) => ({ x: p.x / pxPerM, z: p.y / pxPerM })

  const dindingMarks = marks.filter((m) => m.tipe === 'dinding' && !LAPISAN_DINDING.has(m.preset ?? ''))
  const Hc = opsi.tinggiLantai ?? (dindingMarks.length ? Math.max(...dindingMarks.map((m) => Number(m.tinggi) || 3)) : 3)
  const adaDinding = dindingMarks.length > 0 && !opsi.platDiDasar
  const garis: GarisDinding[] = dindingMarks.map((m) => ({ id: m.id, points: m.points, tinggi: Number(m.tinggi) || 3 }))

  // ---- bukaan menempel ke dinding terdekat (≤ 60 cm) ----
  const bukaanPerSegmen = new Map<string, Bukaan[]>()
  type Penempatan = { mark: Mark3D; ukuran: NonNullable<ReturnType<typeof ukuranBukaan>>; x: number; z: number; sudut: number; tebal: number }
  const penempatan: Penempatan[] = []
  for (const m of marks) {
    if (m.tipe !== 'jumlah' || !BUKAAN.has(dasarPreset(m.preset))) continue
    const preset = PRESET_BY_KEY.get(m.preset!)!
    const uk = ukuranBukaan(m.preset!, paramEfektif(m, preset))
    if (!uk) continue
    for (const p of m.points) {
      const t = tempelKeDinding(p, garis, 0.6 * pxPerM)
      if (t) {
        const d = dindingMarks.find((x) => x.id === t.dindingId)!
        const a = d.points[t.segmen - 1]
        const b = d.points[t.segmen]
        const L = Math.hypot(b.x - a.x, b.y - a.y) / pxPerM
        const k = `${t.dindingId}:${t.segmen}`
        if (!bukaanPerSegmen.has(k)) bukaanPerSegmen.set(k, [])
        bukaanPerSegmen.get(k)!.push({ ...uk, pusat: t.t * L })
        const q = m2(t.proyeksi)
        penempatan.push({ mark: m, ukuran: uk, x: q.x, z: q.z, sudut: t.sudut, tebal: TEBAL_DINDING[d.preset ?? ''] ?? 0.15 })
      } else {
        const q = m2(p)
        penempatan.push({ mark: m, ukuran: uk, x: q.x, z: q.z, sudut: 0, tebal: 0.15 })
      }
    }
  }

  const kotakSepanjang = (
    g: THREEType.Group,
    a: { x: number; z: number },
    b: { x: number; z: number },
    lebar: number,
    bawah: number,
    atas: number,
    bahanX: THREEType.Material,
    perpanjang = 0,
  ) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    if (len < 1e-3 || atas - bawah <= 1e-3) return
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len + perpanjang, atas - bawah, lebar), bahanX)
    mesh.position.set((a.x + b.x) / 2, (atas + bawah) / 2, (a.z + b.z) / 2)
    mesh.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x)
    mesh.castShadow = mesh.receiveShadow = true
    g.add(mesh)
  }

  // Benda yang menempel di dinding: posisinya digeser ke muka dinding di sisi titik diklik.
  const diDinding = (p: { x: number; y: number }, kedalaman: number) => {
    const t = tempelKeDinding(p, garis, 0.5 * pxPerM)
    if (!t) return { ...m2(p), rotY: 0 }
    const d = dindingMarks.find((x) => x.id === t.dindingId)
    const tebal = TEBAL_DINDING[d?.preset ?? ''] ?? 0.15
    const nx = -Math.sin(t.sudut)
    const ny = Math.cos(t.sudut)
    const sisi = Math.sign((p.x - t.proyeksi.x) * nx + (p.y - t.proyeksi.y) * ny) || 1
    const q = m2(t.proyeksi)
    const geser = tebal / 2 + kedalaman / 2
    return { x: q.x + nx * sisi * geser, z: q.z + ny * sisi * geser, rotY: -t.sudut + (sisi > 0 ? 0 : Math.PI) }
  }

  // atap pelana di lembar ini — talang menempel ke cucurannya
  const daftarAtap = marks
    .filter((m) => m.tipe === 'luas' && dasarPreset(m.preset) === 'atap_genteng' && m.points.length >= 3)
    .map((m) => {
      const pa = paramEfektif(m, PRESET_BY_KEY.get('atap_genteng')!)
      return ukuranAtap(m.points.map((q) => ({ x: q.x / pxPerM, y: q.y / pxPerM })), Hc, pa.kemiringan ?? 30, pa.overstek ?? 0.6)
    })

  // garis pagar — pintu pagar berputar mengikuti garis pagar terdekat
  const garisPagar: GarisDinding[] = marks
    .filter((m) => m.tipe === 'panjang' && (m.preset ?? '').startsWith('pagar'))
    .map((m) => ({ id: m.id, points: m.points, tinggi: 2 }))
  // titik-titik berjarak tetap sepanjang polyline (tiang, kolom praktis, jeruji)
  const sepanjang = (pts: { x: number; z: number }[], jarak: number, f: (x: number, z: number, rot: number) => void) => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      const L = Math.hypot(b.x - a.x, b.z - a.z)
      const n = Math.max(1, Math.round(L / jarak))
      for (let k = i === 1 ? 0 : 1; k <= n; k++) f(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, -Math.atan2(b.z - a.z, b.x - a.x))
    }
  }

  for (const m of marks) {
    const g = new THREE.Group()
    g.userData.id = m.id
    const preset = m.preset ? PRESET_BY_KEY.get(m.preset) : undefined
    const p = preset ? paramEfektif(m, preset) : {}
    const pts = m.points.map(m2)
    const kunci = dasarPreset(m.preset)

    if (m.tipe === 'dinding') {
      const H = Number(m.tinggi) || 3
      if (LAPISAN_DINDING.has(kunci)) {
        const bhn = kunci === 'keramik_dinding' ? bahan.keramikDinding : new THREE.MeshStandardMaterial({ color: '#d9c7ee', roughness: 0.9 })
        for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], 0.19, 0, H, bhn, 0.19)
      } else {
        const tebal = TEBAL_DINDING[kunci] ?? 0.15
        const bhn = kunci === 'partisi_gypsum' ? bahan.gypsum : kunci === 'dinding_hebel' ? bahan.hebel : bahan.dinding
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1]
          const b = pts[i]
          const L = Math.hypot(b.x - a.x, b.z - a.z)
          if (L < 1e-3) continue
          const ux = (b.x - a.x) / L
          const uz = (b.z - a.z) / L
          const potong = potongDinding(L, H, bukaanPerSegmen.get(`${m.id}:${i}`) ?? [])
          for (const k of potong) {
            // perpanjang potongan di ujung segmen supaya sudut dinding tertutup
            const awal = k.mulai <= 1e-6 ? -tebal / 2 : 0
            const akhir = k.akhir >= L - 1e-6 ? tebal / 2 : 0
            kotakSepanjang(
              g,
              { x: a.x + ux * (k.mulai + awal), z: a.z + uz * (k.mulai + awal) },
              { x: a.x + ux * (k.akhir + akhir), z: a.z + uz * (k.akhir + akhir) },
              tebal,
              k.bawah,
              k.atas,
              bhn,
            )
          }
        }
      }
    } else if (m.tipe === 'plat' || m.tipe === 'luas') {
      if (pts.length < 3) continue
      const shape = new THREE.Shape(pts.map((q) => new THREE.Vector2(q.x, -q.z)))
      const lantai = (tebal: number, y: number, bhn: THREEType.Material, repeat = 0) => {
        const geo = new THREE.ExtrudeGeometry(shape, { depth: tebal, bevelEnabled: false })
        if (repeat) {
          // UV ExtrudeGeometry = koordinat dunia (meter); keramik 60×60 → ulang tiap 0,6 m
          const uv = geo.attributes.uv
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / repeat, uv.getY(i) / repeat)
        }
        const mesh = new THREE.Mesh(geo, bhn)
        mesh.rotation.x = -Math.PI / 2
        mesh.position.y = y
        mesh.receiveShadow = true
        mesh.castShadow = tebal > 0.05
        g.add(mesh)
      }
      if (m.tipe === 'plat') lantai(Math.max(0.02, Number(m.tebal) || 0.12), adaDinding ? Hc : 0, bahan.beton)
      else if (kunci === 'lantai_keramik') lantai(0.02, 0.005, bahan.keramikLantai, 0.6)
      else if (kunci === 'lantai_kerja') lantai(Math.max(0.03, p.tebal_rabat || 0.05), -0.01, bahan.beton)
      else if (kunci === 'urugan_peninggian') lantai(Math.max(0.03, p.tebal_urug || 0.2), -(p.tebal_urug || 0.2), bahan.tanah)
      else if (kunci === 'plafon_gypsum' || kunci === 'plafon_grc') lantai(0.012, Hc - 0.02, bahan.plafon)
      else if (kunci === 'waterproofing') lantai(0.01, 0.03, new THREE.MeshStandardMaterial({ color: '#3aa0d8', transparent: true, opacity: 0.55 }))
      else if (kunci === 'atap_genteng') atapPelana(THREE, g, bahan, m.points, pxPerM, Hc, p.kemiringan ?? 30, p.overstek ?? 0.6)
      else if (kunci === 'kanopi') kanopi(THREE, g, bahan, m.points, pxPerM, Hc > 0 ? Math.min(Hc, 2.8) : 0.4, p.kemiringan ?? 5)
      else if (kunci === 'bouwplank') pagarKeliling(THREE, g, bahan.kusen, pts, 0.6, 0.2)
      else if (kunci === 'rumput') lantai(0.02, 0.0, bahan.rumput, 1.2)
      else if (kunci === 'paving') lantai(0.06, -0.03, bahan.paving, 0.8)
      else if (kunci === 'batu_koral') lantai(0.03, 0.0, bahan.koral, 0.8)
      else if (kunci === 'kolam') {
        const dalam = p.dalam || 0.8
        lantai(0.02, -Math.min(0.25, dalam), bahan.air)
        const tutup = [...pts, pts[0]]
        for (let i = 1; i < tutup.length; i++) kotakSepanjang(g, tutup[i - 1], tutup[i], 0.15, -0.25, 0.15, bahan.batu, 0.15)
      }
      else
        lantai(
          0.02,
          0.01,
          new THREE.MeshStandardMaterial({ color: new THREE.Color(m.warna).lerp(new THREE.Color('#ffffff'), 0.2), transparent: true, opacity: 0.45 }),
        )
    } else if (m.tipe === 'panjang') {
      if (pts.length < 2) continue
      if (kunci === 'sloof') for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], p.b || 0.15, 0, p.h || 0.2, bahan.beton, p.b || 0.15)
      else if (kunci === 'balok') for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], p.b || 0.15, Hc - (p.h || 0.3), Hc, bahan.beton, p.b || 0.15)
      else if (kunci === 'pondasi_batu_kali')
        for (let i = 1; i < pts.length; i++) pondasiTrapesium(THREE, g, bahan.batu, pts[i - 1], pts[i], p.lebar_atas || 0.3, p.lebar_bawah || 0.6, p.tinggi_pondasi || 0.7)
      else if (kunci === 'pagar_tembok' || kunci === 'planter') {
        const H = p.tinggi || (kunci === 'planter' ? 0.5 : 1.8)
        for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], 0.15, 0, H, bahan.plesterLuar, 0.15)
        if (kunci === 'pagar_tembok') {
          for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], 0.22, H, H + 0.06, bahan.plesterLuar, 0.22)
          sepanjang(pts, Math.max(0.5, p.jarak_kolom || 3), (x, z, rot) => {
            const k = new THREE.Mesh(new THREE.BoxGeometry(0.22, H + 0.12, 0.22), bahan.plesterLuar)
            k.position.set(x, (H + 0.12) / 2, z)
            k.rotation.y = rot
            k.castShadow = true
            g.add(k)
          })
        } else {
          // tanah isi bak
          if (pts.length >= 3) {
            const tanah = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(q.x, -q.z))), { depth: 0.02, bevelEnabled: false }), bahan.rumput)
            tanah.rotation.x = -Math.PI / 2
            tanah.position.y = H - 0.08
            g.add(tanah)
          }
        }
      } else if (kunci === 'pagar_besi') {
        const Hd = p.tinggi_dinding ?? 0.6
        const Hb = p.tinggi || 1.2
        if (Hd > 0) for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], 0.15, 0, Hd, bahan.plesterLuar, 0.15)
        for (let i = 1; i < pts.length; i++) {
          kotakSepanjang(g, pts[i - 1], pts[i], 0.04, Hd + Hb - 0.04, Hd + Hb, bahan.besiGelap)
          kotakSepanjang(g, pts[i - 1], pts[i], 0.04, Hd + 0.06, Hd + 0.1, bahan.besiGelap)
        }
        sepanjang(pts, 0.15, (x, z) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.025, Hb, 0.025), bahan.besiGelap)
          b.position.set(x, Hd + Hb / 2, z)
          g.add(b)
        })
      } else if (kunci === 'pagar_brc') {
        const H = p.tinggi || 1.2
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1]
          const b = pts[i]
          const len = Math.hypot(b.x - a.x, b.z - a.z)
          if (len < 1e-3) continue
          const geo = new THREE.PlaneGeometry(len, H)
          const uv = geo.attributes.uv
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * len) / 0.8, (uv.getY(k) * H) / 0.6)
          const panel = new THREE.Mesh(geo, bahan.brc)
          panel.position.set((a.x + b.x) / 2, H / 2 + 0.05, (a.z + b.z) / 2)
          panel.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x)
          g.add(panel)
        }
        sepanjang(pts, Math.max(0.5, p.jarak_tiang || 2.4), (x, z) => tiang(THREE, g, bahan.logam, x, z, H + 0.15, 0.06))
      } else if (kunci === 'tangga_beton' || kunci === 'tangga_besi') {
        tanggaLurus(THREE, g, bahan, pts, p, kunci === 'tangga_beton')
      } else if (kunci === 'railing') {
        railing(THREE, g, bahan, pts.map((q) => ({ x: q.x, y: 0, z: q.z })), p.tinggi || 1)
      } else if (kunci === 'kanstin') {
        for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], 0.1, 0, 0.15, bahan.beton, 0.1)
      } else if (kunci === 'saluran') {
        for (let i = 1; i < pts.length; i++) {
          kotakSepanjang(g, pts[i - 1], pts[i], 0.42, -0.02, 0.012, bahan.beton, 0.42)
          kotakSepanjang(g, pts[i - 1], pts[i], 0.3, -0.01, 0.016, (p.tutup ?? 1) >= 1 ? bahan.besiGelap : bahan.tanahGelap, 0)
        }
      } else if (kunci === 'pagar_sementara') {
        for (let i = 1; i < pts.length; i++) kotakSepanjang(g, pts[i - 1], pts[i], 0.02, 0, 1.8, bahan.seng)
        for (const q of pts) tiang(THREE, g, bahan.kusen, q.x, q.z, 1.9, 0.06)
      } else {
        const gaya =
          kunci === 'pipa_air_bersih'
            ? { r: 0.025, y: 0.4, b: bahan.pipaBersih }
            : kunci === 'pipa_air_kotor'
              ? { r: 0.05, y: 0.06, b: bahan.pipaKotor }
              : kunci === 'jalur_kabel'
                ? { r: 0.015, y: Hc - 0.06, b: bahan.kabel }
                : kunci === 'talang'
                  ? { r: 0.07, y: Hc + 0.05, b: bahan.seng }
                  : { r: 0.04, y: 0.06, b: new THREE.MeshStandardMaterial({ color: m.warna }) }
        let titik3 = pts.map((q) => new THREE.Vector3(q.x, gaya.y, q.z))
        if (kunci === 'talang' && daftarAtap.length) {
          titik3 = pts.map((q) => {
            const t = tempelTalang({ x: q.x, y: q.z }, daftarAtap)
            return t ? new THREE.Vector3(t.x, t.tinggi, t.y) : new THREE.Vector3(q.x, gaya.y, q.z)
          })
          titik3 = titik3.filter((v, i) => i === 0 || v.distanceTo(titik3[i - 1]) > 0.02)
        }
        const path = new THREE.CurvePath<THREEType.Vector3>()
        for (let i = 1; i < titik3.length; i++) path.add(new THREE.LineCurve3(titik3[i - 1], titik3[i]))
        if (titik3.length < 2) continue
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(2, titik3.length * 6), gaya.r, 10, false), gaya.b)
        mesh.castShadow = true
        g.add(mesh)
      }
    } else if (m.tipe === 'jumlah') {
      if (BUKAAN.has(kunci)) {
        for (const pn of penempatan.filter((x) => x.mark.id === m.id)) {
          const daun = Math.max(1, Math.round(p.daun || 1))
          g.add(modelBukaan(THREE, bahan, pn.ukuran, pn.tebal, daun, pn.x, pn.z, -pn.sudut))
        }
      } else {
        for (const q of m.points) {
          const w = m2(q)
          const benda = new THREE.Group()
          if (kunci === 'kolom') {
            const tinggi = p.tinggi_kolom || 3.5
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.b || 0.15, tinggi, p.h || 0.15), bahan.beton)
            mesh.position.y = tinggi / 2
            mesh.castShadow = mesh.receiveShadow = true
            benda.add(mesh)
            benda.position.set(w.x, 0, w.z)
            // kolom ikut arah dinding terdekat supaya b×h tidak salah putar
            const t = tempelKeDinding(q, garis, 0.4 * pxPerM)
            if (t) benda.rotation.y = -t.sudut
          } else if (kunci === 'footplat') {
            const d = p.kedalaman || 1.2
            const tb = p.tebal_fp || 0.25
            const plat = new THREE.Mesh(new THREE.BoxGeometry(p.panjang_fp || 1, tb, p.lebar_fp || 1), bahan.beton)
            plat.position.y = -d + tb / 2
            const leher = new THREE.Mesh(new THREE.BoxGeometry(0.2, d - tb, 0.2), bahan.beton)
            leher.position.y = -(d - tb) / 2
            benda.add(plat, leher)
            benda.position.set(w.x, 0, w.z)
          } else if (kunci === 'titik_lampu') {
            const fit = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 24), bahan.putih)
            const bohlam = new THREE.Mesh(new THREE.SphereGeometry(0.065, 20, 12), bahan.lampu)
            bohlam.position.y = -0.05
            benda.add(fit, bohlam)
            benda.position.set(w.x, Hc - 0.03, w.z)
          } else if (kunci === 'stop_kontak' || kunci === 'saklar') {
            const pos = diDinding(q, 0.02)
            const plat = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.02), bahan.putih)
            benda.add(plat)
            if (kunci === 'stop_kontak') {
              for (const dx of [-0.018, 0.018]) {
                const lubang = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 8), bahan.gelap)
                lubang.rotation.x = Math.PI / 2
                lubang.position.set(dx, 0, 0.002)
                benda.add(lubang)
              }
            } else {
              const tuas = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.012), bahan.gelap)
              tuas.position.z = 0.012
              tuas.rotation.x = 0.25
              benda.add(tuas)
            }
            benda.position.set(pos.x, kunci === 'saklar' ? 1.4 : 0.3, pos.z)
            benda.rotation.y = pos.rotY
          } else if (kunci === 'panel_listrik') {
            const pos = diDinding(q, 0.12)
            const kotak = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.12), bahan.logam)
            const pintu = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.01), bahan.putih)
            pintu.position.z = 0.065
            benda.add(kotak, pintu)
            benda.position.set(pos.x, 1.6, pos.z)
            benda.rotation.y = pos.rotY
          } else if (kunci === 'titik_air') {
            const pos = diDinding(q, 0.12)
            const leher = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 12), bahan.krom)
            leher.rotation.x = Math.PI / 2
            const mulut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.07, 12), bahan.krom)
            mulut.position.set(0, -0.035, 0.055)
            const putar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), bahan.krom)
            putar.position.set(0, 0.025, 0)
            benda.add(leher, mulut, putar)
            benda.position.set(pos.x, 0.8, pos.z)
            benda.rotation.y = pos.rotY
          } else if (kunci === 'sanitair') {
            const pos = diDinding(q, 0.65)
            const mangkuk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 24), bahan.putih)
            mangkuk.scale.z = 1.35
            mangkuk.position.set(0, 0.2, 0.08)
            const dudukan = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 24), bahan.putih)
            dudukan.rotation.x = Math.PI / 2
            dudukan.scale.y = 1.35
            dudukan.position.set(0, 0.41, 0.08)
            const tangki = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.38, 0.17), bahan.putih)
            tangki.position.set(0, 0.6, -0.22)
            benda.add(mangkuk, dudukan, tangki)
            benda.position.set(pos.x, 0, pos.z)
            benda.rotation.y = pos.rotY
          } else if (kunci === 'septictank') {
            const bak = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 1.6), bahan.beton)
            bak.position.y = -0.72
            const tutup = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 24), bahan.gelap)
            tutup.position.y = 0.03
            benda.add(bak, tutup)
            benda.position.set(w.x, 0, w.z)
          } else if (kunci === 'ac_split') {
            const pos = diDinding(q, 0.22)
            const badan = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.22), bahan.putih)
            const kisi = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.04, 0.01), bahan.gelap)
            kisi.position.set(0, -0.09, 0.112)
            benda.add(badan, kisi)
            benda.position.set(pos.x, Math.min(2.5, Hc - 0.3), pos.z)
            benda.rotation.y = pos.rotY
          } else if (kunci === 'exhaust') {
            const pos = diDinding(q, 0.12)
            const bingkai = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.12), bahan.putih)
            const kipas = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 24), bahan.gelap)
            kipas.position.z = 0.065
            benda.add(bingkai, kipas)
            benda.position.set(pos.x, Math.min(2.6, Hc - 0.3), pos.z)
            benda.rotation.y = pos.rotY
          } else if (kunci === 'pompa') {
            const tangki = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.1, 28), bahan.toren)
            tangki.position.y = 1.55
            const tutup = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 20), bahan.toren)
            tutup.position.y = 2.14
            benda.add(tangki, tutup)
            for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) tiang(THREE, benda, bahan.logam, dx, dz, 1.0, 0.05)
            benda.position.set(w.x, 0, w.z)
          } else if (kunci === 'kolom_pagar') {
            const b = p.b || 0.3
            const t = p.tinggi || 2
            const badan = new THREE.Mesh(new THREE.BoxGeometry(b, t, b), bahan.plesterLuar)
            badan.position.y = t / 2
            const topi = new THREE.Mesh(new THREE.BoxGeometry(b + 0.08, 0.08, b + 0.08), bahan.plesterLuar)
            topi.position.y = t + 0.04
            benda.add(badan, topi)
            benda.position.set(w.x, 0, w.z)
          } else if (kunci === 'pintu_pagar') {
            const L = p.lebar || 3
            const t = p.tinggi || 1.8
            const rangka = (lx: number, ly: number, lz: number, x: number, y: number) => {
              const r = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), bahan.besiGelap)
              r.position.set(x, y, 0)
              benda.add(r)
            }
            rangka(L, 0.05, 0.05, 0, t)
            rangka(L, 0.05, 0.05, 0, 0.12)
            rangka(0.06, t, 0.06, -L / 2, t / 2)
            rangka(0.06, t, 0.06, L / 2, t / 2)
            rangka(0.05, t, 0.05, 0, t / 2)
            for (let x = -L / 2 + 0.14; x < L / 2 - 0.08; x += 0.14) rangka(0.022, t - 0.15, 0.022, x, t / 2 + 0.05)
            const arah = tempelKeDinding(q, garisPagar, 1.2 * pxPerM)
            const pos = arah ? m2(arah.proyeksi) : w
            benda.position.set(pos.x, 0, pos.z)
            benda.rotation.y = arah ? -arah.sudut : 0
          } else if (kunci === 'pohon') {
            const t = Math.max(0.8, p.tinggi || 2)
            const batang = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * t * 0.5, 0.08 * t * 0.5, t * 0.45, 10), bahan.batang)
            batang.position.y = t * 0.225
            benda.add(batang)
            for (const [dx, dy, dz, r] of [[0, 0.62, 0, 0.32], [0.14, 0.52, 0.08, 0.24], [-0.12, 0.55, -0.1, 0.25], [0.02, 0.8, 0.02, 0.22]]) {
              const daun = new THREE.Mesh(new THREE.IcosahedronGeometry(r * t, 1), bahan.daunPohon)
              daun.position.set(dx * t, dy * t, dz * t)
              benda.add(daun)
            }
            benda.position.set(w.x, 0, w.z)
          } else if (kunci === 'tangga_putar') {
            tanggaPutar(THREE, benda, bahan, p.diameter || 1.6, p.tinggi_naik || 3.5, p.optrede || 0.2, p.putaran || 360)
            benda.position.set(w.x, 0, w.z)
          } else if (kunci === 'lampu_taman') {
            const tiangL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 12), bahan.besiGelap)
            tiangL.position.y = 0.5
            const kap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), bahan.lampu)
            kap.position.y = 1.08
            benda.add(tiangL, kap)
            benda.position.set(w.x, 0, w.z)
          } else {
            const warna = new THREE.MeshStandardMaterial({ color: m.warna, roughness: 0.5 })
            const jarum = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 16), warna)
            jarum.rotation.x = Math.PI
            jarum.position.y = 0.18
            const kepala = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), warna)
            kepala.position.y = 0.42
            benda.add(jarum, kepala)
            benda.position.set(w.x, 0, w.z)
          }
          benda.traverse((o) => ((o as THREEType.Mesh).castShadow = true))
          g.add(benda)
        }
      }
    }

    if (m.id === sel) sorot(THREE, g)
    root.add(g)
  }
  return root
}

function sorot(THREE: T, g: THREEType.Group) {
  g.traverse((o) => {
    const mesh = o as THREEType.Mesh
    if (!mesh.isMesh) return
    const mat = (mesh.material as THREEType.MeshStandardMaterial).clone()
    mat.emissive = new THREE.Color('#fd6701')
    mat.emissiveIntensity = 0.45
    mesh.material = mat
    mesh.userData.bahanSorot = true
  })
}

function tiang(THREE: T, g: THREEType.Object3D, bhn: THREEType.Material, x: number, z: number, h: number, s: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), bhn)
  mesh.position.set(x, h / 2, z)
  mesh.castShadow = true
  g.add(mesh)
}

function pagarKeliling(THREE: T, g: THREEType.Group, bhn: THREEType.Material, pts: { x: number; z: number }[], h: number, lebarPapan: number) {
  const tutup = [...pts, pts[0]]
  for (let i = 1; i < tutup.length; i++) {
    const a = tutup[i - 1]
    const b = tutup[i]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const papan = new THREE.Mesh(new THREE.BoxGeometry(len, lebarPapan, 0.03), bhn)
    papan.position.set((a.x + b.x) / 2, h, (a.z + b.z) / 2)
    papan.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x)
    g.add(papan)
    const n = Math.max(1, Math.round(len / 2))
    for (let k = 0; k <= n; k++) tiang(THREE, g, bhn, a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, h + lebarPapan / 2, 0.05)
  }
}

function pondasiTrapesium(
  THREE: T,
  g: THREEType.Group,
  bhn: THREEType.Material,
  a: { x: number; z: number },
  b: { x: number; z: number },
  atas: number,
  bawah: number,
  tinggi: number,
) {
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  if (len < 1e-3) return
  const s = new THREE.Shape([
    new THREE.Vector2(-atas / 2, 0),
    new THREE.Vector2(atas / 2, 0),
    new THREE.Vector2(bawah / 2, -tinggi),
    new THREE.Vector2(-bawah / 2, -tinggi),
  ])
  const geo = new THREE.ExtrudeGeometry(s, { depth: len + bawah / 2, bevelEnabled: false })
  geo.translate(0, 0, -(len + bawah / 2) / 2)
  const mesh = new THREE.Mesh(geo, bhn)
  mesh.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2)
  mesh.rotation.y = Math.PI / 2 - Math.atan2(b.z - a.z, b.x - a.x)
  mesh.castShadow = true
  g.add(mesh)
}

/** Atap pelana: bubungan sejajar sisi terpanjang bidang atap, tinggi dari kemiringan. */
function atapPelana(
  THREE: T,
  g: THREEType.Group,
  bahan: Bahan,
  titik: { x: number; y: number }[],
  pxPerM: number,
  y0: number,
  kemiringan: number,
  overstek: number,
) {
  const { k, P, Lb, deg, tinggi, yb } = ukuranAtap(
    titik.map((p) => ({ x: p.x / pxPerM, y: p.y / pxPerM })),
    y0,
    kemiringan,
    overstek,
  )
  const x0 = -P / 2
  const x1 = P / 2
  const z0 = -Lb / 2
  const z1 = Lb / 2
  // dua bidang miring
  const pos = new Float32Array([
    x0, yb, z0, x1, yb, z0, x1, yb + tinggi, 0, x0, yb, z0, x1, yb + tinggi, 0, x0, yb + tinggi, 0,
    x0, yb, z1, x0, yb + tinggi, 0, x1, yb + tinggi, 0, x0, yb, z1, x1, yb + tinggi, 0, x1, yb, z1,
  ])
  const miring = Math.hypot(Lb / 2, tinggi)
  const u = P / 0.6
  const v = miring / 0.35
  const uv = new Float32Array([0, 0, u, 0, u, v, 0, 0, u, v, 0, v, 0, 0, 0, v, u, v, 0, 0, u, v, u, 0])
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const atap = new THREE.Mesh(geo, bahan.genteng)
  atap.castShadow = atap.receiveShadow = true

  // segitiga sopi-sopi (gevel) di kedua ujung, di garis dinding (tanpa overstek)
  const xg0 = -k.panjang / 2
  const xg1 = k.panjang / 2
  const zg = k.lebar / 2
  const tg = zg * Math.tan((deg * Math.PI) / 180)
  const gev = new THREE.BufferGeometry()
  gev.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([xg0, y0, -zg, xg0, y0, zg, xg0, y0 + tg, 0, xg1, y0, -zg, xg1, y0 + tg, 0, xg1, y0, zg]), 3),
  )
  gev.computeVertexNormals()
  const gevel = new THREE.Mesh(gev, new THREE.MeshStandardMaterial({ color: '#efe9df', side: THREE.DoubleSide, roughness: 0.9 }))
  gevel.castShadow = true

  // bubungan / nok
  const nok = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, P, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#7d3220', roughness: 0.7 }))
  nok.rotation.z = Math.PI / 2
  nok.position.set(0, yb + tinggi, 0)
  // lisplang
  const lis = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.6 })
  const lisA = new THREE.Mesh(new THREE.BoxGeometry(P, 0.2, 0.025), lis)
  lisA.position.set(0, yb - 0.08, z0)
  const lisB = lisA.clone()
  lisB.position.z = z1

  const grup = new THREE.Group()
  grup.add(atap, gevel, nok, lisA, lisB)
  grup.position.set(k.pusat.x, 0, k.pusat.y)
  grup.rotation.y = -k.sudut
  g.add(grup)
}

function kanopi(THREE: T, g: THREEType.Group, bahan: Bahan, titik: { x: number; y: number }[], pxPerM: number, y: number, kemiringan: number) {
  const k = kotakSejajar(titik.map((p) => ({ x: p.x / pxPerM, y: p.y / pxPerM })))
  const rad = (Math.min(Math.max(kemiringan, 0), 30) * Math.PI) / 180
  const atap = new THREE.Mesh(new THREE.BoxGeometry(k.panjang, 0.02, k.lebar / Math.cos(rad)), bahan.polikarbonat)
  atap.rotation.x = rad
  atap.position.y = y
  const grup = new THREE.Group()
  grup.add(atap)
  const rendah = y - (k.lebar / 2) * Math.tan(rad)
  for (const sx of [-1, 1]) tiang(THREE, grup, bahan.logam, (sx * k.panjang) / 2 - sx * 0.1, k.lebar / 2 - 0.1, rendah, 0.08)
  const rangka = new THREE.Mesh(new THREE.BoxGeometry(k.panjang, 0.08, 0.08), bahan.logam)
  rangka.position.set(0, rendah, k.lebar / 2 - 0.1)
  grup.add(rangka)
  grup.position.set(k.pusat.x, 0, k.pusat.y)
  grup.rotation.y = -k.sudut
  g.add(grup)
}

/** Pintu / jendela / bouvenlight lengkap dengan kusen; lokal: X sepanjang dinding, Z tegak lurus. */
function modelBukaan(
  THREE: T,
  bahan: Bahan,
  uk: { jenis: 'pintu' | 'jendela' | 'boven'; lebar: number; bawah: number; atas: number },
  tebalDinding: number,
  daun: number,
  x: number,
  z: number,
  rotY: number,
) {
  const g = new THREE.Group()
  const k = 0.06 // tebal kusen
  const d = Math.max(tebalDinding, 0.12) + 0.01
  const h = uk.atas - uk.bawah
  const tambah = (geo: THREEType.BufferGeometry, bhn: THREEType.Material, px: number, py: number, pz = 0) => {
    const mesh = new THREE.Mesh(geo, bhn)
    mesh.position.set(px, py, pz)
    mesh.castShadow = true
    g.add(mesh)
    return mesh
  }
  // kusen: kiri, kanan, atas (+ bawah untuk jendela/boven)
  tambah(new THREE.BoxGeometry(k, h, d), bahan.kusen, -uk.lebar / 2 + k / 2, uk.bawah + h / 2)
  tambah(new THREE.BoxGeometry(k, h, d), bahan.kusen, uk.lebar / 2 - k / 2, uk.bawah + h / 2)
  tambah(new THREE.BoxGeometry(uk.lebar, k, d), bahan.kusen, 0, uk.atas - k / 2)
  if (uk.jenis !== 'pintu') tambah(new THREE.BoxGeometry(uk.lebar, k, d), bahan.kusen, 0, uk.bawah + k / 2)

  const dalamL = uk.lebar - 2 * k
  const dalamH = h - (uk.jenis === 'pintu' ? k : 2 * k)
  if (uk.jenis === 'pintu') {
    const n = Math.min(2, daun)
    const lebarDaun = dalamL / n
    for (let i = 0; i < n; i++) {
      // daun berengsel di sisi luar, dibuka 28° supaya terbaca sebagai pintu
      const engsel = new THREE.Group()
      const sisi = n === 1 ? -1 : i === 0 ? -1 : 1
      engsel.position.set((sisi * dalamL) / 2, 0, d / 2 - 0.02)
      engsel.rotation.y = sisi * -0.5
      const daunMesh = new THREE.Mesh(new THREE.BoxGeometry(lebarDaun, dalamH, 0.035), bahan.daun)
      daunMesh.position.set((-sisi * lebarDaun) / 2, dalamH / 2, 0)
      daunMesh.castShadow = true
      const gagang = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), bahan.krom)
      gagang.position.set(-sisi * (lebarDaun - 0.08), 1.0, 0.03)
      engsel.add(daunMesh, gagang)
      g.add(engsel)
    }
  } else if (uk.jenis === 'jendela') {
    tambah(new THREE.BoxGeometry(dalamL, dalamH, 0.008), bahan.kaca, 0, uk.bawah + k + dalamH / 2)
    tambah(new THREE.BoxGeometry(0.04, dalamH, d * 0.6), bahan.kusen, 0, uk.bawah + k + dalamH / 2)
    // ambang bawah menonjol
    tambah(new THREE.BoxGeometry(uk.lebar + 0.1, 0.03, d + 0.08), bahan.kusen, 0, uk.bawah - 0.015)
  } else {
    const n = Math.max(2, Math.round(dalamH / 0.07))
    for (let i = 0; i < n; i++) {
      const kisi = tambah(new THREE.BoxGeometry(dalamL, 0.012, d * 0.7), bahan.kusen, 0, uk.bawah + k + ((i + 0.5) * dalamH) / n)
      kisi.rotation.x = 0.6
    }
  }
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  return g
}

/** Railing: tiang tiap ±1 m + pegangan atas + rel tengah, mengikuti titik 3D (boleh miring). */
function railing(THREE: T, g: THREEType.Group, bahan: Bahan, jalur: { x: number; y: number; z: number }[], tinggi: number) {
  for (let i = 1; i < jalur.length; i++) {
    const a = jalur[i - 1]
    const b = jalur[i]
    const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
    if (L < 1e-3) continue
    const n = Math.max(1, Math.round(L / 1))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n
      const y = a.y + ((b.y - a.y) * k) / n
      const z = a.z + ((b.z - a.z) * k) / n
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, tinggi, 8), bahan.besiGelap)
      t.position.set(x, y + tinggi / 2, z)
      g.add(t)
    }
    for (const [h, r] of [[tinggi, 0.03], [tinggi * 0.5, 0.012]] as const) {
      const rel = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(a.x, a.y + h, a.z), new THREE.Vector3(b.x, b.y + h, b.z)), 2, r, 8, false),
        h === tinggi ? bahan.kusen : bahan.besiGelap,
      )
      g.add(rel)
    }
  }
}

/**
 * Tangga lurus/berbelok dari garis as: anak tangga dibagi rata sepanjang garis
 * (panjang datar), naik setinggi optrede tiap anak tangga sampai tinggi naik.
 * Beton: tiap anak tangga balok padat sampai bawah pelat miring. Besi: dua ibu
 * tangga miring + papan injakan.
 */
function tanggaLurus(THREE: T, g: THREEType.Group, bahan: Bahan, pts: { x: number; z: number }[], p: Record<string, number>, beton: boolean) {
  const H = p.tinggi_naik || 3.5
  const b = p.lebar || 1
  const n = Math.max(2, Math.ceil(H / Math.max(0.1, p.optrede || 0.17)))
  const o = H / n
  const seg = pts.slice(1).map((q, i) => ({ a: pts[i], b: q, L: Math.hypot(q.x - pts[i].x, q.z - pts[i].z) }))
  const total = seg.reduce((t, x) => t + x.L, 0)
  if (total < 0.1) return
  const a = total / n
  const titikDi = (d: number) => {
    let sisa = d
    for (const s of seg) {
      if (sisa <= s.L || s === seg[seg.length - 1]) {
        const t = s.L > 0 ? Math.min(1, sisa / s.L) : 0
        return { x: s.a.x + (s.b.x - s.a.x) * t, z: s.a.z + (s.b.z - s.a.z) * t, sudut: Math.atan2(s.b.z - s.a.z, s.b.x - s.a.x) }
      }
      sisa -= s.L
    }
    return { x: pts[0].x, z: pts[0].z, sudut: 0 }
  }
  const tebal = p.tebal_pelat || 0.12
  for (let i = 0; i < n; i++) {
    const c = titikDi((i + 0.5) * a)
    const atas = (i + 1) * o
    const bawah = beton ? Math.max(0, i * o - tebal - o) : atas - 0.04
    const m = new THREE.Mesh(new THREE.BoxGeometry(a + 0.01, atas - bawah, b), beton ? bahan.beton : bahan.daun)
    m.position.set(c.x, (atas + bawah) / 2, c.z)
    m.rotation.y = -c.sudut
    m.castShadow = m.receiveShadow = true
    g.add(m)
  }
  // jalur 3D (untuk ibu tangga & railing): naik linear sepanjang garis
  let jarak = 0
  const jalur = [{ x: pts[0].x, y: 0, z: pts[0].z }]
  for (const s of seg) {
    jarak += s.L
    jalur.push({ x: s.b.x, y: (jarak / total) * H, z: s.b.z })
  }
  if (!beton) {
    for (const sisi of [-1, 1]) {
      for (let i = 1; i < jalur.length; i++) {
        const A = jalur[i - 1]
        const B = jalur[i]
        const sud = Math.atan2(B.z - A.z, B.x - A.x)
        const nx = -Math.sin(sud) * (b / 2) * sisi
        const nz = Math.cos(sud) * (b / 2) * sisi
        const L = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z)
        const st = new THREE.Mesh(new THREE.BoxGeometry(L, 0.18, 0.06), bahan.besiGelap)
        st.position.set((A.x + B.x) / 2 + nx, (A.y + B.y) / 2 + 0.06, (A.z + B.z) / 2 + nz)
        st.rotation.order = 'YXZ'
        st.rotation.y = -sud
        st.rotation.z = Math.atan2(B.y - A.y, Math.hypot(B.x - A.x, B.z - A.z))
        st.castShadow = true
        g.add(st)
      }
    }
  }
  const sisiRailing = Math.round(p.sisi_railing ?? 1)
  for (const sisi of sisiRailing >= 2 ? [-1, 1] : sisiRailing === 1 ? [1] : []) {
    railing(
      THREE,
      g,
      bahan,
      jalur.map((q, i) => {
        const ref = jalur[Math.min(i + 1, jalur.length - 1)]
        const prev = jalur[Math.max(i - 1, 0)]
        const sud = Math.atan2(ref.z - prev.z, ref.x - prev.x)
        return { x: q.x - Math.sin(sud) * (b / 2 - 0.05) * sisi, y: q.y, z: q.z + Math.cos(sud) * (b / 2 - 0.05) * sisi }
      }),
      0.9,
    )
  }
}

/** Tangga putar: tiang pusat, anak tangga baji berputar, railing heliks di tepi luar. */
function tanggaPutar(THREE: T, g: THREEType.Object3D, bahan: Bahan, d: number, H: number, opt: number, putaran: number) {
  const r = d / 2
  const n = Math.max(4, Math.ceil(H / Math.max(0.1, opt)))
  const o = H / n
  const langkahSudut = ((putaran * Math.PI) / 180) / n
  const tiang = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, H + 1, 16), bahan.besiGelap)
  tiang.position.y = (H + 1) / 2
  g.add(tiang)
  for (let i = 0; i < n; i++) {
    const sud = i * langkahSudut
    const baji = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 16, 1, false, 0, langkahSudut * 1.05), bahan.logam)
    baji.position.y = (i + 1) * o
    baji.rotation.y = sud
    baji.castShadow = true
    g.add(baji)
  }
  const titik: InstanceType<typeof THREE.Vector3>[] = []
  for (let i = 0; i <= n * 4; i++) {
    const t = i / (n * 4)
    const sud = t * ((putaran * Math.PI) / 180) + langkahSudut / 2
    // CylinderGeometry: theta 0 ada di +Z, berputar ke +X
    titik.push(new THREE.Vector3(Math.sin(sud) * (r - 0.05), t * H + 0.95, Math.cos(sud) * (r - 0.05)))
  }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(titik), n * 6, 0.025, 8, false), bahan.kusen))
}
