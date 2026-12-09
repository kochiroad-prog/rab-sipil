'use client'

import { useEffect, useRef } from 'react'

type Props = {
  className?: string
  /** 'hero' = dashboard, 'auth' = halaman login/daftar (kamera sedikit lebih jauh) */
  variant?: 'hero' | 'auth'
  /** Geser subjek secara horizontal/vertikal (fraksi lebar/tinggi canvas), mis. 0.2 = 20% ke kanan */
  shiftX?: number
  shiftY?: number
  /** >1 = kamera lebih jauh */
  zoomOut?: number
}

/**
 * Scene 3D GoStruc: gedung modern yang "dibangun" lantai demi lantai,
 * lengkap dengan wireframe blueprint, crane, scaffolding, dan bidang
 * "AI scan" oranye yang menyapu volume bangunan (metafora take-off RAB).
 *
 * three.js di-import dinamis supaya tidak membebani bundle halaman lain.
 */
export default function BuildingScene({ className, variant = 'hero', shiftX = 0, shiftY = 0, zoomOut = 1 }: Props) {
  const mountRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let disposed = false
    let cleanup = () => {}

    ;(async () => {
      const THREE = await import('three')
      const el = mountRef.current
      if (disposed || !el) return

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const BRAND = new THREE.Color('#fd6701')
      const INK = new THREE.Color('#26261f')

      // ---------- Renderer ----------
      let renderer: InstanceType<typeof THREE.WebGLRenderer>
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
      } catch {
        return // WebGL tidak tersedia → tampilkan fallback CSS saja
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      renderer.domElement.style.display = 'block'
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      scene.fog = new THREE.Fog('#f1f2ee', 55, 110)

      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 300)
      const camBase = (variant === 'auth' ? new THREE.Vector3(30, 17, 36) : new THREE.Vector3(27, 14, 31)).multiplyScalar(zoomOut)
      const lookAt = new THREE.Vector3(0, variant === 'auth' ? 6.8 : 6.2, 0)
      camera.position.copy(camBase)
      camera.lookAt(lookAt)

      // ---------- Lights ----------
      scene.add(new THREE.HemisphereLight('#ffffff', '#d8d2c8', 1.15))
      const sun = new THREE.DirectionalLight('#fff0dc', 2.1)
      sun.position.set(-18, 30, 20)
      sun.castShadow = true
      sun.shadow.mapSize.set(1024, 1024)
      sun.shadow.camera.left = -22
      sun.shadow.camera.right = 22
      sun.shadow.camera.top = 22
      sun.shadow.camera.bottom = -22
      sun.shadow.bias = -0.0005
      sun.shadow.radius = 6
      scene.add(sun)
      const rim = new THREE.DirectionalLight('#ffd2ad', 0.8)
      rim.position.set(20, 10, -15)
      scene.add(rim)

      // ---------- Materials ----------
      const concrete = new THREE.MeshStandardMaterial({ color: '#eceae5', roughness: 0.92, metalness: 0 })
      const concreteDark = new THREE.MeshStandardMaterial({ color: '#d6d3cc', roughness: 0.95 })
      const glass = new THREE.MeshStandardMaterial({
        color: '#a9bcc6',
        roughness: 0.15,
        metalness: 0.35,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const timber = new THREE.MeshStandardMaterial({ color: '#b9653a', roughness: 0.7 })
      const brandMat = new THREE.MeshStandardMaterial({ color: BRAND, roughness: 0.5, emissive: BRAND, emissiveIntensity: 0.25 })
      const edgeMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.55 })
      const ghostMat = new THREE.LineDashedMaterial({ color: '#56564f', dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.35 })
      const sketchMat = new THREE.LineBasicMaterial({ color: '#73736d', transparent: true, opacity: 0.22 })
      const orangeLine = new THREE.LineBasicMaterial({ color: BRAND, transparent: true, opacity: 0.85 })

      const root = new THREE.Group()
      scene.add(root)

      const H = 3.2 // tinggi lantai

      const addBox = (
        parent: InstanceType<typeof THREE.Object3D>,
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: InstanceType<typeof THREE.Material>,
        edges: InstanceType<typeof THREE.LineBasicMaterial> | null = edgeMat,
      ) => {
        const geo = new THREE.BoxGeometry(w, h, d)
        const mesh = new THREE.Mesh(geo, mat)
        mesh.position.set(x, y, z)
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
        if (edges) {
          const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edges)
          e.position.copy(mesh.position)
          parent.add(e)
        }
        return mesh
      }

      const linesFrom = (pts: number[], mat: InstanceType<typeof THREE.Material>) => {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
        const l = new THREE.LineSegments(g, mat)
        if (mat instanceof THREE.LineDashedMaterial) l.computeLineDistances()
        return l
      }

      // ---------- Lantai jadi ----------
      type Floor = { x: number; z: number; w: number; d: number; louver?: boolean; glassFront?: boolean }
      const floors: Floor[] = [
        { x: 0, z: 0, w: 12, d: 8, glassFront: true },
        { x: 0, z: 0, w: 12, d: 8, louver: true },
        { x: 1.6, z: 0.6, w: 13.5, d: 8.4, glassFront: true }, // kantilever
        { x: -1, z: 0, w: 10, d: 7.4, louver: true },
      ]

      const floorGroups: InstanceType<typeof THREE.Group>[] = []
      floors.forEach((f, i) => {
        const g = new THREE.Group()
        g.position.set(f.x, i * H, f.z)
        // Plat lantai
        addBox(g, f.w + 0.5, 0.3, f.d + 0.5, 0, 0.15, 0, concrete)
        // Kolom
        const nx = Math.max(2, Math.round(f.w / 4))
        for (let ix = 0; ix <= nx; ix++) {
          const cx = -f.w / 2 + 0.25 + (ix * (f.w - 0.5)) / nx
          for (const cz of [-f.d / 2 + 0.25, f.d / 2 - 0.25]) {
            addBox(g, 0.32, H - 0.3, 0.32, cx, 0.3 + (H - 0.3) / 2, cz, concreteDark)
          }
        }
        // Fasad kaca belakang & samping
        const glassBack = new THREE.Mesh(new THREE.PlaneGeometry(f.w - 0.6, H - 0.5), glass)
        glassBack.position.set(0, 0.3 + (H - 0.5) / 2, -f.d / 2 + 0.6)
        g.add(glassBack)
        const glassSide = new THREE.Mesh(new THREE.PlaneGeometry(f.d - 1.2, H - 0.5), glass)
        glassSide.rotation.y = Math.PI / 2
        glassSide.position.set(f.w / 2 - 0.6, 0.3 + (H - 0.5) / 2, 0)
        g.add(glassSide)

        if (f.glassFront) {
          const gf = new THREE.Mesh(new THREE.PlaneGeometry(f.w - 0.6, H - 0.5), glass)
          gf.position.set(0, 0.3 + (H - 0.5) / 2, f.d / 2 - 0.6)
          g.add(gf)
          // mullion
          const pts: number[] = []
          const n = Math.round(f.w / 1.4)
          for (let k = 0; k <= n; k++) {
            const mx = -f.w / 2 + 0.3 + (k * (f.w - 0.6)) / n
            pts.push(mx, 0.3, f.d / 2 - 0.58, mx, H, f.d / 2 - 0.58)
          }
          g.add(linesFrom(pts, edgeMat))
        }
        if (f.louver) {
          // Kisi-kisi kayu (seperti fasad oranye pada referensi)
          const n = Math.round((f.w * 0.55) / 0.42)
          for (let k = 0; k < n; k++) {
            const lx = -f.w / 2 + 0.6 + k * 0.42
            addBox(g, 0.12, H - 0.45, 0.5, lx, 0.3 + (H - 0.45) / 2, f.d / 2 - 0.2, timber, null)
          }
          const gf = new THREE.Mesh(new THREE.PlaneGeometry(f.w - 0.6, H - 0.5), glass)
          gf.position.set(0, 0.3 + (H - 0.5) / 2, f.d / 2 - 0.8)
          g.add(gf)
        }
        g.scale.y = 0.0001
        g.visible = false
        root.add(g)
        floorGroups.push(g)
      })

      // Atap lantai 4 (penutup lantai jadi)
      const roofY = floors.length * H
      const roof = new THREE.Group()
      roof.position.set(-1, roofY, 0)
      addBox(roof, 10.5, 0.3, 7.9, 0, 0.15, 0, concrete)
      roof.visible = false
      root.add(roof)

      // ---------- Lantai sedang dibangun ----------
      const wip = new THREE.Group()
      wip.position.set(-1, roofY + 0.3, 0)
      const wipCols: InstanceType<typeof THREE.Mesh>[] = []
      for (let ix = 0; ix <= 3; ix++) {
        const cx = -5 + 0.25 + (ix * 9.5) / 3
        for (const cz of [-3.45, 3.45]) {
          const full = (ix + (cz > 0 ? 1 : 0)) % 2 === 0
          const hh = full ? H - 0.3 : 1.2
          const c = addBox(wip, 0.32, hh, 0.32, cx, hh / 2, cz, brandMat, orangeLine)
          wipCols.push(c)
          // tulangan
          const r: number[] = []
          for (const [ox, oz] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) {
            r.push(cx + ox, hh, cz + oz, cx + ox, hh + 0.9, cz + oz)
          }
          wip.add(linesFrom(r, orangeLine))
        }
      }
      // Scaffolding
      {
        const s: number[] = []
        const x0 = -5.6, x1 = 5.6, z = 4.3
        for (let x = x0; x <= x1 + 0.01; x += 1.4) s.push(x, -0.3, z, x, H + 0.6, z)
        for (let y = -0.3; y <= H + 0.61; y += 1.1) s.push(x0, y, z, x1, y, z)
        for (let x = x0; x < x1; x += 1.4) s.push(x, -0.3, z, x + 1.4, 0.8, z)
        wip.add(linesFrom(s, sketchMat))
      }
      wip.visible = false
      root.add(wip)

      // ---------- Ghost blueprint (rencana lantai berikutnya) ----------
      const ghost = new THREE.Group()
      {
        const pts: number[] = []
        const box = (cx: number, y0: number, cz: number, w: number, h: number, d: number) => {
          const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h
          const c = [
            [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
            [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
          ]
          const e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]
          for (const [a, b] of e) pts.push(...c[a], ...c[b])
        }
        box(-1, roofY + 0.3, 0, 10.5, H, 7.9)
        box(-1, roofY + 0.3 + H, 0, 11.5, 0.3, 8.6)
        box(2.8, roofY + 0.3 + H + 0.3, -1.2, 3.2, 1.6, 2.6) // ruang mesin
        ghost.add(linesFrom(pts, ghostMat))
        // garis sketsa / grid struktur samar di sekitar gedung
        const sk: number[] = []
        for (let y = 0; y <= 6 * H; y += H) sk.push(-9, y, -5, 10, y, -5)
        for (let x = -9; x <= 10; x += 2.5) sk.push(x, 0, -5, x, 6 * H, -5)
        for (let y = 0; y <= 6 * H; y += H) sk.push(-9, y, -5, -9, y, 6)
        ghost.add(linesFrom(sk, sketchMat))
      }
      ghost.visible = false
      root.add(ghost)

      // ---------- Crane ----------
      const crane = new THREE.Group()
      crane.position.set(9.5, 0, -6.5)
      const mastH = roofY + 2 * H + 3
      {
        const m: number[] = []
        const a = 0.55
        for (const [x, z] of [[-a, -a], [a, -a], [a, a], [-a, a]]) m.push(x, 0, z, x, mastH, z)
        for (let y = 0; y < mastH; y += 1.1) {
          m.push(-a, y, -a, a, y + 1.1, -a, a, y, a, -a, y + 1.1, a)
          m.push(-a, y, -a, -a, y + 1.1, a, a, y, a, a, y + 1.1, -a)
        }
        crane.add(linesFrom(m, new THREE.LineBasicMaterial({ color: '#3d3d37', transparent: true, opacity: 0.55 })))
      }
      const jib = new THREE.Group()
      jib.position.y = mastH
      {
        const j: number[] = []
        j.push(-5, 0, 0, 16, 0, 0, -5, 0.9, 0, 16, 0, 0, -5, 0, 0, -5, 0.9, 0, 0, 2.6, 0, 16, 0, 0, 0, 2.6, 0, -5, 0.9, 0, 0, 0, 0, 0, 2.6, 0)
        for (let x = -5; x < 16; x += 1.2) j.push(x, 0, 0, x + 0.6, 0.9 * (1 - (x + 5) / 21), 0)
        jib.add(linesFrom(j, orangeLine))
        addBox(jib, 2.2, 1.1, 1.3, -4.2, -0.2, 0, concreteDark) // counterweight
      }
      const hook = new THREE.Group()
      hook.position.set(10, 0, 0)
      const cableGeo = new THREE.BufferGeometry()
      cableGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -6, 0], 3))
      hook.add(new THREE.LineSegments(cableGeo, sketchMat))
      const load = addBox(hook, 1.6, 0.35, 0.5, 0, -6.2, 0, brandMat, orangeLine)
      jib.add(hook)
      crane.add(jib)
      crane.visible = false
      root.add(crane)

      // ---------- Ground ----------
      const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.ShadowMaterial({ opacity: 0.13 }))
      ground.rotation.x = -Math.PI / 2
      ground.receiveShadow = true
      scene.add(ground)
      const grid = new THREE.GridHelper(60, 30, '#c8c8c2', '#dcdcd6')
      ;(grid.material as InstanceType<typeof THREE.Material>).transparent = true
      ;(grid.material as InstanceType<typeof THREE.Material>).opacity = 0.45
      grid.position.y = 0.002
      scene.add(grid)

      // ---------- AI Scan plane ----------
      const scanGeo = new THREE.PlaneGeometry(17, 11)
      const scanMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: BRAND }, uAlpha: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv;
          void main(){
            vec2 c = abs(vUv-0.5)*2.0;
            float edge = smoothstep(0.86,1.0,max(c.x,c.y));
            float gridL = step(0.96, fract(vUv.x*24.0)) + step(0.94, fract(vUv.y*16.0));
            float body = 0.10 + gridL*0.18;
            float fade = 1.0 - smoothstep(0.7,1.0,max(c.x,c.y))*0.4;
            gl_FragColor = vec4(uColor, (body*fade + edge*0.55)*uAlpha);
          }`,
      })
      const scan = new THREE.Mesh(scanGeo, scanMat)
      scan.rotation.x = -Math.PI / 2
      scan.position.set(0.5, 0, 0.3)
      scene.add(scan)

      // ---------- Partikel debu ----------
      const PN = 160
      const pPos = new Float32Array(PN * 3)
      for (let i = 0; i < PN; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 36
        pPos[i * 3 + 1] = Math.random() * 22
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 26
      }
      const pGeo = new THREE.BufferGeometry()
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
      const particles = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({ color: '#a3a39d', size: 0.08, transparent: true, opacity: 0.6, depthWrite: false }),
      )
      scene.add(particles)

      root.rotation.y = -0.18

      // ---------- Resize ----------
      const resize = () => {
        const w = el.clientWidth || 1
        const h = el.clientHeight || 1
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        // Kamera mundur sedikit di layar sempit supaya gedung tetap utuh
        const k = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 0.9 : 1
        camera.position.copy(camBase).multiplyScalar(k)
        // Geser frustum agar gedung tidak menabrak teks (hanya di layar lebar)
        const sx = w >= 768 ? shiftX : 0
        const sy = w >= 768 ? shiftY : 0
        camera.setViewOffset(w, h, -w * sx, h * sy, w, h)
        camera.updateProjectionMatrix()
      }
      const ro = new ResizeObserver(resize)
      ro.observe(el)
      resize()

      // ---------- Interaksi pointer (parallax) ----------
      const target = { x: 0, y: 0 }
      const cur = { x: 0, y: 0 }
      const onPointer = (e: PointerEvent) => {
        const r = el.getBoundingClientRect()
        target.x = ((e.clientX - r.left) / r.width - 0.5) * 2
        target.y = ((e.clientY - r.top) / r.height - 0.5) * 2
      }
      window.addEventListener('pointermove', onPointer, { passive: true })

      // ---------- Loop ----------
      const ease = (t: number) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3)
      const clock = new THREE.Clock()
      let running = true
      let raf = 0
      let visible = true

      const render = (tRaw: number) => {
        const t = reduceMotion ? 10 : tRaw
        // Build-in lantai
        floorGroups.forEach((g, i) => {
          const p = ease((t - 0.25 - i * 0.32) / 0.9)
          g.visible = p > 0.001
          g.scale.y = Math.max(p, 0.0001)
        })
        const tRoof = 0.25 + floors.length * 0.32 + 0.3
        roof.visible = t > tRoof
        roof.scale.set(1, Math.max(ease((t - tRoof) / 0.6), 0.0001), 1)
        const pw = ease((t - tRoof - 0.3) / 0.9)
        wip.visible = pw > 0.001
        wip.scale.y = Math.max(pw, 0.0001)
        ghost.visible = t > tRoof + 0.6
        ghostMat.opacity = 0.35 * ease((t - tRoof - 0.6) / 1.2)
        const pc = ease((t - 0.6) / 1.4)
        crane.visible = pc > 0.001
        crane.scale.y = Math.max(pc, 0.0001)

        // Gerak hidup
        jib.rotation.y = Math.sin(t * 0.25) * 0.55 + 0.4
        const drop = 5 + Math.sin(t * 0.6) * 2.2
        hook.children[0].scale.y = drop / 6
        load.position.y = -drop - 0.2
        wipCols.forEach((c, i) => {
          const m = c.material as InstanceType<typeof THREE.MeshStandardMaterial>
          m.emissiveIntensity = 0.22 + Math.sin(t * 2 + i) * 0.08
        })

        // Scan sweep
        const topY = roofY + H + 0.6
        const cycle = 6.5
        const st = t - 2.6
        if (st > 0) {
          const ph = (st % cycle) / cycle
          scan.position.y = 0.05 + ease(ph) * topY
          scanMat.uniforms.uAlpha.value = Math.sin(Math.min(ph, 1) * Math.PI) * 1.0
        }

        // Partikel melayang
        const arr = pGeo.attributes.position.array as Float32Array
        for (let i = 0; i < PN; i++) {
          arr[i * 3 + 1] += 0.004 + (i % 5) * 0.0008
          if (arr[i * 3 + 1] > 22) arr[i * 3 + 1] = 0
        }
        pGeo.attributes.position.needsUpdate = true

        // Rotasi lembut + parallax
        root.rotation.y = -0.18 + Math.sin(t * 0.12) * 0.12
        cur.x += (target.x - cur.x) * 0.05
        cur.y += (target.y - cur.y) * 0.05
        const k = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 0.9 : 1
        camera.position.set(
          (camBase.x + cur.x * 2.4) * k,
          (camBase.y - cur.y * 1.6) * k,
          camBase.z * k,
        )
        camera.lookAt(lookAt)
        renderer.render(scene, camera)
      }

      const loop = () => {
        if (!running) return
        render(clock.getElapsedTime())
        raf = requestAnimationFrame(loop)
      }

      const setRunning = (on: boolean) => {
        if (reduceMotion) return
        if (on && !running) {
          running = true
          clock.start()
          loop()
        } else if (!on && running) {
          running = false
          cancelAnimationFrame(raf)
        }
      }

      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        setRunning(visible && !document.hidden)
      })
      io.observe(el)
      const onVis = () => setRunning(visible && !document.hidden)
      document.addEventListener('visibilitychange', onVis)

      if (reduceMotion) {
        running = false
        render(10)
      } else {
        loop()
      }
      el.dataset.ready = '1'

      cleanup = () => {
        running = false
        cancelAnimationFrame(raf)
        ro.disconnect()
        io.disconnect()
        document.removeEventListener('visibilitychange', onVis)
        window.removeEventListener('pointermove', onPointer)
        scene.traverse((o) => {
          const any = o as unknown as { geometry?: { dispose: () => void }; material?: unknown }
          any.geometry?.dispose()
          const m = any.material
          if (Array.isArray(m)) m.forEach((x) => (x as { dispose: () => void }).dispose())
          else if (m) (m as { dispose: () => void }).dispose()
        })
        renderer.dispose()
        renderer.domElement.remove()
      }
    })()

    return () => {
      disposed = true
      cleanup()
    }
  }, [variant, shiftX, shiftY, zoomOut])

  return (
    <div
      ref={mountRef}
      aria-hidden
      className={`pointer-events-none transition-opacity duration-700 [&:not([data-ready])]:opacity-0 ${className ?? ''}`}
    />
  )
}
