'use client'

import { useEffect, useRef } from 'react'
import type { Mark3D } from './model3d'
import { dasarPreset } from '@/lib/takeoff-pustaka'

export type Lembar3D = {
  id: string
  ppm: number
  acuan: { x: number; y: number } | null
  elevasi: number
  tinggiLantai: number
  peran: 'denah' | 'atap' | 'lain'
  lantai: number
  marks: Mark3D[]
}
export type Karpet3D = { url: string; width: number; height: number; ppm: number; acuan: { x: number; y: number } | null; elevasi: number }
export type ModeAtap = 'tampil' | 'tembus' | 'sembunyi'
export type Api3D = { snapshot: () => string; pas: () => void }

const ATAP = new Set(['atap_genteng', 'kanopi', 'talang'])

/**
 * Pratinjau 3D parametrik. Satu lembar, atau seluruh gedung: tiap lembar diletakkan
 * di elevasi lantainya dan digeser oleh titik acuannya supaya lembar-lembar sejajar.
 * Denah lembar aktif tampil sebagai "karpet" di elevasinya.
 */
export default function Takeoff3D({
  lembar,
  karpet,
  selectedId,
  onSelect,
  atap = 'tembus',
  plafon = false,
  kunciBingkai,
  onApi,
  tarik,
  onTarik,
}: {
  /** Ukuran terpilih yang tingginya bisa ditarik naik-turun dengan pegangan oranye. */
  tarik?: { id: string; nilai: number } | null
  onTarik?: (id: string, nilai: number, selesai: boolean) => void
  lembar: Lembar3D[]
  karpet: Karpet3D | null
  selectedId: string | null
  onSelect?: (id: string | null) => void
  atap?: ModeAtap
  plafon?: boolean
  /** Bila berubah, kamera dibingkai ulang (ganti lembar / ganti mode). */
  kunciBingkai?: string
  onApi?: (api: Api3D | null) => void
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<{ rebuild: () => void; bingkai: () => void } | null>(null)
  const dataRef = useRef({ lembar, karpet, selectedId, atap, plafon, tarik })
  dataRef.current = { lembar, karpet, selectedId, atap, plafon, tarik }
  const onTarikRef = useRef(onTarik)
  onTarikRef.current = onTarik
  const onSelectRef = useRef(onSelect)
  const onApiRef = useRef(onApi)
  useEffect(() => {
    onSelectRef.current = onSelect
    onApiRef.current = onApi
  }, [onSelect, onApi])

  useEffect(() => {
    let disposed = false
    let cleanup = () => {}
    ;(async () => {
      const THREE = await import('three')
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
      const { bangunModel, buatPustakaBahan, buangBahan } = await import('./model3d')
      const el = mountRef.current
      if (disposed || !el) return

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none'
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 5000)
      const controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controls.maxPolarAngle = Math.PI / 2.02
      controls.minDistance = 0.4
      controls.zoomSpeed = 1.2

      scene.add(new THREE.HemisphereLight('#ffffff', '#cfc9bf', 1.4))
      const sun = new THREE.DirectionalLight('#fff3e0', 1.8)
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      scene.add(sun, sun.target)

      const bahan = buatPustakaBahan(THREE)
      const bersama = new Set<unknown>(Object.values(bahan))
      const grup = new THREE.Group()
      scene.add(grup)

      // ---- pegangan tarik tinggi (bola oranye + panah atas-bawah) ----
      const pegangan = new THREE.Group()
      const bhnPegang = new THREE.MeshStandardMaterial({ color: '#fd6701', emissive: '#fd6701', emissiveIntensity: 0.35, depthTest: false })
      const bola = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), bhnPegang)
      const panahA = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 14), bhnPegang)
      panahA.position.y = 0.3
      const panahB = panahA.clone()
      panahB.rotation.z = Math.PI
      panahB.position.y = -0.3
      pegangan.add(bola, panahA, panahB)
      pegangan.renderOrder = 999
      pegangan.traverse((o) => (o.renderOrder = 999))
      pegangan.visible = false
      scene.add(pegangan)
      const pasangPegangan = () => {
        const t = dataRef.current.tarik
        pegangan.visible = false
        if (!t) return
        let target: InstanceType<typeof THREE.Object3D> | null = null
        grup.traverse((o) => {
          if (!target && o.userData.id === t.id) target = o
        })
        if (!target) return
        const box = new THREE.Box3().setFromObject(target)
        if (box.isEmpty()) return
        const c = box.getCenter(new THREE.Vector3())
        pegangan.position.set(c.x, box.max.y + 0.45, c.z)
        pegangan.visible = true
      }

      // ---- karpet denah (tekstur di-cache per URL) ----
      const teksturCache = new Map<string, InstanceType<typeof THREE.Texture> | null>()
      let karpetMesh: InstanceType<typeof THREE.Mesh> | null = null
      const pasangKarpet = async () => {
        const k = dataRef.current.karpet
        if (karpetMesh) {
          scene.remove(karpetMesh)
          karpetMesh.geometry.dispose()
          ;(karpetMesh.material as InstanceType<typeof THREE.Material>).dispose()
          karpetMesh = null
        }
        if (!k) return
        if (!teksturCache.has(k.url)) {
          const t = await new THREE.TextureLoader().loadAsync(k.url).catch(() => null)
          if (t) t.colorSpace = THREE.SRGBColorSpace
          teksturCache.set(k.url, t)
        }
        const tex = teksturCache.get(k.url)
        if (!tex || disposed || dataRef.current.karpet?.url !== k.url) return
        const W = k.width / k.ppm
        const D = k.height / k.ppm
        const ax = (k.acuan?.x ?? 0) / k.ppm
        const az = (k.acuan?.y ?? 0) / k.ppm
        karpetMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(W, D),
          new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.85, roughness: 1 }),
        )
        karpetMesh.rotation.x = -Math.PI / 2
        karpetMesh.position.set(W / 2 - ax, k.elevasi - 0.005, D / 2 - az)
        karpetMesh.receiveShadow = true
        scene.add(karpetMesh)
      }

      const bersihkan = () => {
        grup.traverse((o) => {
          const a = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }
          a.geometry?.dispose()
          if (a.material && !bersama.has(a.material)) a.material.dispose()
        })
        grup.clear()
      }

      const rebuild = () => {
        const { lembar: ls, selectedId: sel, atap: modeAtap, plafon: tampilPlafon } = dataRef.current
        bersihkan()
        for (const l of ls) {
          const ax = l.acuan?.x ?? 0
          const ay = l.acuan?.y ?? 0
          const marks = l.marks
            .filter((m) => {
              const k = m.preset ?? ''
              if (modeAtap === 'sembunyi' && ATAP.has(dasarPreset(k))) return false
              if (!tampilPlafon && dasarPreset(k).startsWith('plafon')) return false
              return true
            })
            // titik acuan → (0,0): lembar-lembar satu gedung jadi sejajar
            .map((m) => (ax || ay ? { ...m, points: m.points.map((p) => ({ x: p.x - ax, y: p.y - ay })) } : m))
          const g = bangunModel(THREE, bahan, marks, l.ppm, sel, { tinggiLantai: l.tinggiLantai, platDiDasar: l.peran === 'denah' && l.lantai >= 2 })
          g.position.y = l.elevasi
          if (modeAtap === 'tembus') {
            for (const anak of g.children) {
              const mk = marks.find((m) => m.id === anak.userData.id)
              if (!mk || !ATAP.has(dasarPreset(mk.preset))) continue
              anak.traverse((o) => {
                const mesh = o as InstanceType<typeof THREE.Mesh>
                if (!mesh.isMesh) return
                const mat = (mesh.material as InstanceType<typeof THREE.MeshStandardMaterial>).clone()
                mat.transparent = true
                mat.opacity = 0.35
                mat.depthWrite = false
                mesh.material = mat
                mesh.castShadow = false
              })
            }
          }
          grup.add(g)
        }
        pasangPegangan()
      }

      const bingkai = () => {
        const box = new THREE.Box3().setFromObject(grup)
        if (karpetMesh) box.expandByObject(karpetMesh)
        if (box.isEmpty()) box.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 3, 10))
        const c = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3())
        const besar = Math.max(size.x, size.z, size.y * 1.5, 4)
        controls.target.set(c.x, Math.max(0, c.y - size.y * 0.25), c.z)
        camera.position.set(c.x + besar * 0.85, c.y + besar * 0.9, c.z + besar * 1.35)
        controls.maxDistance = besar * 8
        sun.position.set(c.x - besar, c.y + besar * 1.5, c.z + besar * 0.6)
        sun.target.position.copy(c)
        const sc = sun.shadow.camera as InstanceType<typeof THREE.OrthographicCamera>
        sc.left = sc.bottom = -besar
        sc.right = sc.top = besar
        sc.far = besar * 6
        sc.updateProjectionMatrix()
        controls.update()
      }

      apiRef.current = { rebuild, bingkai }
      onApiRef.current?.({
        snapshot: () => {
          controls.update()
          renderer.render(scene, camera)
          return renderer.domElement.toDataURL('image/png')
        },
        pas: bingkai,
      })

      // klik untuk memilih ukuran
      const ray = new THREE.Raycaster()
      const v2 = new THREE.Vector2()
      let downAt = { x: 0, y: 0 }
      let tarikan: { id: string; y0: number; nilai0: number; pxPerM: number; nilai: number; raf: number } | null = null
      const keNdc = (e: PointerEvent) => {
        const r = renderer.domElement.getBoundingClientRect()
        v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      }
      const onDown = (e: PointerEvent) => {
        downAt = { x: e.clientX, y: e.clientY }
        const t = dataRef.current.tarik
        if (!t || !pegangan.visible || e.button !== 0) return
        keNdc(e)
        ray.setFromCamera(v2, camera)
        if (!ray.intersectObject(pegangan, true).length) return
        // berapa piksel layar untuk 1 meter vertikal di posisi pegangan
        const r = renderer.domElement.getBoundingClientRect()
        const a = pegangan.position.clone().project(camera)
        const b = pegangan.position.clone().add(new THREE.Vector3(0, 1, 0)).project(camera)
        const pxPerM = Math.max(8, (Math.abs(b.y - a.y) * r.height) / 2)
        tarikan = { id: t.id, y0: e.clientY, nilai0: t.nilai, pxPerM, nilai: t.nilai, raf: 0 }
        controls.enabled = false
        renderer.domElement.setPointerCapture(e.pointerId)
        e.stopImmediatePropagation()
      }
      const onMove = (e: PointerEvent) => {
        if (!tarikan) {
          // kursor tangan saat melayang di atas pegangan
          if (pegangan.visible) {
            keNdc(e)
            ray.setFromCamera(v2, camera)
            renderer.domElement.style.cursor = ray.intersectObject(pegangan, true).length ? 'ns-resize' : ''
          }
          return
        }
        const v = Math.round(Math.max(0.05, tarikan.nilai0 + (tarikan.y0 - e.clientY) / tarikan.pxPerM) * 20) / 20
        if (v === tarikan.nilai) return
        tarikan.nilai = v
        cancelAnimationFrame(tarikan.raf)
        const tk = tarikan
        tarikan.raf = requestAnimationFrame(() => onTarikRef.current?.(tk.id, tk.nilai, false))
      }
      const onUp = (e: PointerEvent) => {
        if (tarikan) {
          const tk = tarikan
          tarikan = null
          cancelAnimationFrame(tk.raf)
          controls.enabled = true
          if (renderer.domElement.hasPointerCapture(e.pointerId)) renderer.domElement.releasePointerCapture(e.pointerId)
          onTarikRef.current?.(tk.id, tk.nilai, true)
          return
        }
        if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 4) return
        keNdc(e)
        ray.setFromCamera(v2, camera)
        const hit = ray.intersectObjects(grup.children, true)[0]
        let o: { userData: Record<string, unknown>; parent: unknown } | null = hit?.object ?? null
        while (o && !o.userData.id) o = o.parent as typeof o
        onSelectRef.current?.((o?.userData.id as string) ?? null)
      }
      renderer.domElement.addEventListener('pointerdown', onDown, true)
      renderer.domElement.addEventListener('pointermove', onMove)
      // klik tengah = zoom kamera, bukan autoscroll halaman (Windows)
      const tanpaAutoscroll = (e: MouseEvent) => e.button === 1 && e.preventDefault()
      renderer.domElement.addEventListener('mousedown', tanpaAutoscroll)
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

      rebuild()
      await pasangKarpet()
      bingkai()
      el.dataset.ready = '1'
      ;(apiRef.current as unknown as { karpet: () => Promise<void> }).karpet = pasangKarpet

      cleanup = () => {
        cancelAnimationFrame(raf)
        ro.disconnect()
        renderer.domElement.removeEventListener('pointerdown', onDown, true)
        renderer.domElement.removeEventListener('pointermove', onMove)
        renderer.domElement.removeEventListener('mousedown', tanpaAutoscroll)
        renderer.domElement.removeEventListener('pointerup', onUp)
        controls.dispose()
        bersihkan()
        buangBahan(bahan)
        for (const t of teksturCache.values()) t?.dispose()
        scene.traverse((o) => {
          const a = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }
          a.geometry?.dispose()
          a.material?.dispose()
        })
        renderer.dispose()
        renderer.domElement.remove()
        apiRef.current = null
        onApiRef.current?.(null)
      }
    })()
    return () => {
      disposed = true
      cleanup()
    }
  }, [])

  useEffect(() => {
    apiRef.current?.rebuild()
  }, [lembar, selectedId, atap, plafon, tarik?.id])

  const urlKarpet = karpet ? `${karpet.url}|${karpet.elevasi}|${karpet.acuan?.x ?? 0},${karpet.acuan?.y ?? 0}|${karpet.ppm}` : ''
  useEffect(() => {
    const a = apiRef.current as unknown as { karpet?: () => Promise<void> } | null
    a?.karpet?.()
  }, [urlKarpet])

  useEffect(() => {
    // tunggu satu bingkai supaya model baru sudah terbangun
    const t = setTimeout(() => apiRef.current?.bingkai(), 60)
    return () => clearTimeout(t)
  }, [kunciBingkai])

  return (
    <div className="relative h-full w-full">
      <div ref={mountRef} className="h-full w-full" />
      {lembar.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-slate-500">
          Kalibrasi skala lembar ini dulu (alat <b className="mx-1">Kalibrasi</b>) — 3D butuh ukuran nyata.
        </div>
      )}
    </div>
  )
}
