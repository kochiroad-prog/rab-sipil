'use client'

import { useEffect, useMemo, useRef } from 'react'
import type { Mark3D } from './model3d'

/**
 * Pratinjau 3D hasil take-off: denah diangkat jadi bangunan parametrik
 * (lihat model3d.ts). Denah asli tampil sebagai "karpet" di lantai.
 */
export default function Takeoff3D({
  marks,
  pxPerM,
  imageUrl,
  width,
  height,
  selectedId,
  onSelect,
  lapisan,
}: {
  /** Kelompok yang disembunyikan (mis. atap/plafon) supaya bagian dalam terlihat. */
  lapisan?: { atap: boolean; plafon: boolean }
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
  const marksRef = useRef(marks.filter((m) => m.preset !== 'atap_genteng'))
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
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.toneMapping = THREE.ACESFilmicToneMapping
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
      controls.minDistance = 0.4
      controls.maxDistance = besar * 6
      controls.zoomSpeed = 1.2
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

      const { bangunModel, buatPustakaBahan, buangBahan } = await import('./model3d')
      const bahan = buatPustakaBahan(THREE)
      const bersama = new Set<unknown>(Object.values(bahan))
      const grup = new THREE.Group()
      scene.add(grup)

      const bersihkan = () => {
        grup.traverse((o) => {
          const a = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }
          a.geometry?.dispose()
          if (a.material && !bersama.has(a.material)) a.material.dispose()
        })
        grup.clear()
      }

      const rebuild = (ms: Mark3D[], sel: string | null) => {
        bersihkan()
        grup.add(bangunModel(THREE, bahan, ms, pxPerM, sel))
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
        const hit = ray.intersectObjects(grup.children, true)[0]
        let o: { userData: Record<string, unknown>; parent: unknown } | null = hit?.object ?? null
        while (o && !o.userData.id) o = o.parent as typeof o
        onSelectRef.current?.((o?.userData.id as string) ?? null)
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
        buangBahan(bahan)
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

  const tampil = useMemo(
    () =>
      marks.filter((m) => {
        const k = m.preset ?? ''
        if (lapisan && !lapisan.atap && (k === 'atap_genteng' || k === 'kanopi' || k === 'talang')) return false
        if (lapisan && !lapisan.plafon && k.startsWith('plafon')) return false
        return true
      }),
    [marks, lapisan],
  )
  useEffect(() => {
    marksRef.current = tampil
    selRef.current = selectedId
    apiRef.current?.rebuild(tampil, selectedId)
  }, [tampil, selectedId])

  if (!pxPerM) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-slate-500">
        Kalibrasi skala lembar ini dulu (alat <b className="mx-1">Kalibrasi</b>) — 3D butuh ukuran nyata.
      </div>
    )
  }
  return <div ref={mountRef} className="h-full w-full" />
}
