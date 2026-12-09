'use client'

import { useEffect, useRef } from 'react'
import type { MarkUkur } from '@/lib/takeoff-ukur'

type Mark3D = MarkUkur & { warna: string }

/**
 * Pratinjau 3D hasil take-off: denah diangkat jadi bangunan.
 *  - dinding → balok setinggi `tinggi`, tebal 15 cm, mengikuti garis yang ditelusuri
 *  - plat    → poligon diekstrusi setebal `tebal`
 *  - luas    → bidang tipis transparan (lantai/plafon/keramik)
 *  - panjang → garis/pipa tipis
 *  - jumlah  → silinder kecil di tiap titik
 * Denah asli tampil sebagai "karpet" di lantai supaya bisa dicocokkan.
 */
export default function Takeoff3D({
  marks,
  pxPerM,
  imageUrl,
  width,
  height,
  selectedId,
  onSelect,
}: {
  marks: Mark3D[]
  pxPerM: number | null
  imageUrl: string
  width: number
  height: number
  selectedId: string | null
  onSelect?: (id: string | null) => void
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<{ rebuild: (marks: Mark3D[], sel: string | null) => void } | null>(null)
  const onSelectRef = useRef(onSelect)
  // nilai terbaru untuk build awal setelah renderer siap
  const marksRef = useRef(marks)
  const selRef = useRef(selectedId)
  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  // Siapkan renderer sekali per lembar/skala
  useEffect(() => {
    if (!pxPerM) return
    let disposed = false
    let cleanup = () => {}
    ;(async () => {
      const THREE = await import('three')
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
      const el = mountRef.current
      if (disposed || !el) return

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.shadowMap.enabled = true
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none'
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const W = width / pxPerM
      const D = height / pxPerM
      const cx = W / 2
      const cz = D / 2
      const besar = Math.max(W, D)

      const camera = new THREE.PerspectiveCamera(40, 1, 0.05, besar * 20)
      camera.position.set(cx + besar * 0.85, besar * 1.05, cz + besar * 1.45)
      const controls = new OrbitControls(camera, renderer.domElement)
      controls.target.set(cx, 0, cz)
      controls.enableDamping = true
      controls.maxPolarAngle = Math.PI / 2.05
      controls.update()

      scene.add(new THREE.HemisphereLight('#ffffff', '#cfc9bf', 1.4))
      const sun = new THREE.DirectionalLight('#fff3e0', 1.8)
      sun.position.set(cx - besar, besar * 1.5, cz + besar * 0.6)
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      const sc = sun.shadow.camera as InstanceType<typeof THREE.OrthographicCamera>
      sc.left = -besar
      sc.right = besar
      sc.top = besar
      sc.bottom = -besar
      sun.target.position.set(cx, 0, cz)
      scene.add(sun, sun.target)

      // Denah sebagai karpet
      const tex = await new THREE.TextureLoader().loadAsync(imageUrl).catch(() => null)
      if (disposed) return
      if (tex) {
        tex.colorSpace = THREE.SRGBColorSpace
        const karpet = new THREE.Mesh(
          new THREE.PlaneGeometry(W, D),
          new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.85, roughness: 1 }),
        )
        karpet.rotation.x = -Math.PI / 2
        karpet.position.set(cx, -0.005, cz)
        karpet.receiveShadow = true
        scene.add(karpet)
      }

      const grup = new THREE.Group()
      scene.add(grup)
      const ke3 = (p: { x: number; y: number }) => new THREE.Vector2(p.x / pxPerM, p.y / pxPerM)

      const bersihkan = () => {
        grup.traverse((o) => {
          const a = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }
          a.geometry?.dispose()
          a.material?.dispose()
        })
        grup.clear()
      }

      const rebuild = (ms: Mark3D[], sel: string | null) => {
        bersihkan()
        for (const m of ms) {
          const pilih = m.id === sel
          // warna dilunakkan supaya model tidak menyilaukan; yang dipilih memakai warna penuh
          const warna = pilih ? new THREE.Color(m.warna) : new THREE.Color(m.warna).lerp(new THREE.Color('#ffffff'), m.tipe === 'dinding' ? 0.45 : 0.2)
          const mat = new THREE.MeshStandardMaterial({
            color: warna,
            roughness: 0.75,
            emissive: pilih ? warna : new THREE.Color('#000'),
            emissiveIntensity: pilih ? 0.45 : 0,
            transparent: m.tipe === 'luas',
            opacity: m.tipe === 'luas' ? 0.45 : 1,
          })
          const pts = m.points.map(ke3)
          if (m.tipe === 'dinding') {
            const h = Math.max(0.1, Number(m.tinggi) || 3)
            for (let i = 1; i < pts.length; i++) {
              const a = pts[i - 1]
              const b = pts[i]
              const len = a.distanceTo(b)
              if (len < 1e-3) continue
              const g = new THREE.BoxGeometry(len + 0.15, h, 0.15)
              const mesh = new THREE.Mesh(g, mat)
              mesh.position.set((a.x + b.x) / 2, h / 2, (a.y + b.y) / 2)
              mesh.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x)
              mesh.castShadow = true
              mesh.receiveShadow = true
              mesh.userData.id = m.id
              grup.add(mesh)
            }
          } else if (m.tipe === 'plat' || m.tipe === 'luas') {
            if (pts.length < 3) continue
            const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.y)))
            const tebal = m.tipe === 'plat' ? Math.max(0.02, Number(m.tebal) || 0.12) : 0.02
            const g = new THREE.ExtrudeGeometry(shape, { depth: tebal, bevelEnabled: false })
            const mesh = new THREE.Mesh(g, mat)
            mesh.rotation.x = -Math.PI / 2
            mesh.position.y = m.tipe === 'plat' ? 0 : 0.01
            mesh.castShadow = m.tipe === 'plat'
            mesh.receiveShadow = true
            mesh.userData.id = m.id
            grup.add(mesh)
          } else if (m.tipe === 'panjang') {
            if (pts.length < 2) continue
            const curve = new THREE.CurvePath<InstanceType<typeof THREE.Vector3>>()
            for (let i = 1; i < pts.length; i++) {
              curve.add(new THREE.LineCurve3(new THREE.Vector3(pts[i - 1].x, 0.06, pts[i - 1].y), new THREE.Vector3(pts[i].x, 0.06, pts[i].y)))
            }
            const g = new THREE.TubeGeometry(curve, Math.max(2, pts.length * 4), 0.05, 6, false)
            const mesh = new THREE.Mesh(g, mat)
            mesh.userData.id = m.id
            grup.add(mesh)
          } else if (m.tipe === 'jumlah') {
            for (const p of pts) {
              const g = new THREE.CylinderGeometry(0.15, 0.15, 0.6, 16)
              const mesh = new THREE.Mesh(g, mat)
              mesh.position.set(p.x, 0.3, p.y)
              mesh.castShadow = true
              mesh.userData.id = m.id
              grup.add(mesh)
            }
          }
        }
      }
      apiRef.current = { rebuild }

      // klik untuk memilih ukuran
      const ray = new THREE.Raycaster()
      const v2 = new THREE.Vector2()
      let downAt = { x: 0, y: 0 }
      const onDown = (e: PointerEvent) => (downAt = { x: e.clientX, y: e.clientY })
      const onUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 4) return
        const r = renderer.domElement.getBoundingClientRect()
        v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(v2, camera)
        const hit = ray.intersectObjects(grup.children, false)[0]
        onSelectRef.current?.((hit?.object.userData.id as string) ?? null)
      }
      renderer.domElement.addEventListener('pointerdown', onDown)
      renderer.domElement.addEventListener('pointerup', onUp)

      const resize = () => {
        const w = el.clientWidth || 1
        const h = el.clientHeight || 1
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      }
      const ro = new ResizeObserver(resize)
      ro.observe(el)
      resize()

      let raf = 0
      const loop = () => {
        controls.update()
        renderer.render(scene, camera)
        raf = requestAnimationFrame(loop)
      }
      loop()
      el.dataset.ready = '1'

      cleanup = () => {
        cancelAnimationFrame(raf)
        ro.disconnect()
        renderer.domElement.removeEventListener('pointerdown', onDown)
        renderer.domElement.removeEventListener('pointerup', onUp)
        controls.dispose()
        bersihkan()
        tex?.dispose()
        scene.traverse((o) => {
          const a = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }
          a.geometry?.dispose()
          a.material?.dispose()
        })
        renderer.dispose()
        renderer.domElement.remove()
        apiRef.current = null
      }
      rebuild(marksRef.current, selRef.current)
    })()
    return () => {
      disposed = true
      cleanup()
    }
  }, [pxPerM, imageUrl, width, height])

  useEffect(() => {
    marksRef.current = marks
    selRef.current = selectedId
    apiRef.current?.rebuild(marks, selectedId)
  }, [marks, selectedId])

  if (!pxPerM) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-slate-500">
        Kalibrasi skala lembar ini dulu (alat <b className="mx-1">Kalibrasi</b>) — 3D butuh ukuran nyata.
      </div>
    )
  }
  return <div ref={mountRef} className="h-full w-full" />
}
