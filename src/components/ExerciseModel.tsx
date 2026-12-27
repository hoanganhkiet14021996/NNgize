// Trình xem 3D bài tập. Tải riêng (React.lazy) để three.js không làm nặng app lúc mở.
import { ContactShadows, Html, OrbitControls, useAnimations, useGLTF, useTexture } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Eye, EyeOff, Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { AO_URL, BODY_URL, MASK_URL, MUSCLE_IDS, NORMAL_URL, tintLevels, viewFor } from '../data/models'
import type { Exercise } from '../types'

const BASE_GRAPHITE = new THREE.Color('#5a616d') // nền cơ thể xám than vừa, nổi khối rõ
const PRIMARY = new THREE.Color('#f03826') // cơ chính: đỏ rực giải phẫu
const SECONDARY = new THREE.Color('#f59e0b') // cơ phụ: cam ấm
const N = MUSCLE_IDS.length + 1

/** Tô màu ecorche theo mặt nạ vùng cơ + Normal Map thớ cơ + Cavity/AO rãnh cơ. */
function tintMaterial(
  base: THREE.MeshStandardMaterial,
  mask: THREE.Texture,
  normalMap: THREE.Texture,
  aoMap: THREE.Texture,
  levels: number[],
) {
  const m = base.clone()
  m.color.copy(BASE_GRAPHITE)
  m.roughness = 0.42
  m.metalness = 0.10
  m.normalMap = normalMap
  m.normalScale = new THREE.Vector2(1.45, 1.45)

  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMask = { value: mask }
    sh.uniforms.uAo = { value: aoMap }
    sh.uniforms.uLevel = { value: levels }
    sh.uniforms.uPrimary = { value: PRIMARY }
    sh.uniforms.uSecondary = { value: SECONDARY }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMuUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMuUv = uv;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vMuUv;
uniform sampler2D uMask;
uniform sampler2D uAo;
uniform float uLevel[${N}];
uniform vec3 uPrimary;
uniform vec3 uSecondary;
vec3 muTint(vec2 uv, vec3 c, float ao) {
  vec4 t = texture2D(uMask, uv);
  float id = floor(t.r * 255.0 / 16.0 + 0.5);
  float lv = 0.0;
  for (int i = 0; i < ${N}; i++) if (float(i) == id) lv = uLevel[i];
  // Rãnh cơ & thớ cơ làm tối phần hốc, nổi khối kể cả khi không tô màu
  float cav = mix(0.38, 1.12, pow(ao, 1.25));
  vec3 baseCol = c * cav;
  if (lv < 0.5) return baseCol;
  vec3 tint = (lv > 1.5 ? uSecondary : uPrimary) * mix(0.38, 1.15, ao);
  // Đậm ở giữa bắp cơ, chuyển mượt ra mép để hòa vào thân than chì
  float f = smoothstep(0.0, 0.95, t.g);
  return mix(baseCol, tint, 0.22 + 0.78 * f);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 px = vec2(1.0 / 1024.0);
  vec3 c = diffuseColor.rgb;
  float ao = texture2D(uAo, vMuUv).r;
  diffuseColor.rgb = (muTint(vMuUv, c, ao) * 2.0 + muTint(vMuUv + vec2(px.x, 0.0), c, ao) + muTint(vMuUv - vec2(px.x, 0.0), c, ao)
    + muTint(vMuUv + vec2(0.0, px.y), c, ao) + muTint(vMuUv - vec2(0.0, px.y), c, ao)) / 6.0;
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec4 tm = texture2D(uMask, vMuUv);
  float mid = floor(tm.r * 255.0 / 16.0 + 0.5);
  float mlv = 0.0;
  for (int i = 0; i < ${N}; i++) if (float(i) == mid) mlv = uLevel[i];
  if (mlv > 0.5) {
    float aoE = texture2D(uAo, vMuUv).r;
    vec3 glow = (mlv > 1.5 ? uSecondary : uPrimary) * (0.16 * smoothstep(0.0, 0.95, tm.g) * aoE);
    totalEmissiveRadiance += glow;
  }
}`,
      )
  }
  m.customProgramCacheKey = () => 'ecorche-v2-' + levels.join('')
  return m
}


/** Người dùng chung (body.glb) + file bài (anim/<id>.glb: chuyển động + dụng cụ). */
function Model({ url, ex, playing, speed }: { url: string; ex: Exercise; playing: boolean; speed: number }) {
  const group = useRef<THREE.Group>(null)
  const body = useGLTF(BODY_URL)
  const [mask, normalMap, aoMap] = useTexture([MASK_URL, NORMAL_URL, AO_URL], (ts) => {
    const arr = Array.isArray(ts) ? ts : [ts]
    arr.forEach((tex, idx) => {
      tex.flipY = false // UV của glTF: gốc ở góc trên
      tex.colorSpace = THREE.NoColorSpace
      if (idx === 0) {
        tex.magFilter = tex.minFilter = THREE.NearestFilter
        tex.generateMipmaps = false
      }
    })
  })
  const { scene: animScene, animations } = useGLTF(url)
  const root = useMemo(() => {
    const c = cloneSkinned(body.scene) // clone giữ được xương cho mesh có skinning
    const levels = tintLevels(ex.primary, ex.secondary)
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.castShadow = true
      o.receiveShadow = true
      o.frustumCulled = false // mesh skinning: khung bao không đổi theo tư thế → đừng cắt
      if (o.name === 'body' || (o.material as THREE.Material).name === 'skin') {
        o.material = tintMaterial(o.material as THREE.MeshStandardMaterial, mask, normalMap, aoMap, levels)
      }
    })
    // dụng cụ (tạ, ghế…) = các object gốc của file bài không có trong file người
    for (const o of animScene.children) {
      if (c.getObjectByName(o.name)) continue
      const p = o.clone(true)
      p.traverse((m) => {
        if (m instanceof THREE.Mesh) {
          m.castShadow = true
          m.receiveShadow = true
        }
      })
      c.add(p)
    }
    return c
  }, [body.scene, animScene, ex, mask, normalMap, aoMap])
  const { actions, names } = useAnimations(animations, group)

  useEffect(() => {
    const list = names.map((n) => actions[n]).filter((a): a is THREE.AnimationAction => !!a)
    for (const a of list) a.reset().play()
    return () => {
      for (const a of list) a.stop()
    }
  }, [actions, names])

  useEffect(() => {
    for (const n of names) {
      const a = actions[n]
      if (a) {
        a.paused = !playing
        a.timeScale = speed
      }
    }
  }, [actions, names, playing, speed])

  return (
    <group ref={group}>
      <primitive object={root} />
    </group>
  )
}

type Callout = { label: string; pos: [number, number, number]; align?: 'left' | 'right' }

const CALLOUTS: Record<string, Callout[]> = {
  incline_bench: [
    { label: 'Ngực trên căng', pos: [0.02, 0.94, -0.22], align: 'right' },
    { label: 'Khuỷu khép ~55°', pos: [0.38, 0.88, -0.12], align: 'right' },
    { label: 'Lưng & vai áp ghế', pos: [-0.14, 0.84, -0.32], align: 'left' },
    { label: 'Chân đạp chắc sàn', pos: [0.21, 0.07, 0.38], align: 'right' },
  ],
  pec_deck: [
    { label: 'Siết chặt ngực giữa', pos: [0.0, 1.24, 0.14], align: 'right' },
    { label: 'Khuỷu hơi cong cố định', pos: [0.38, 1.20, 0.02], align: 'right' },
    { label: 'Lưng áp sát đệm', pos: [-0.12, 1.18, -0.14], align: 'left' },
    { label: 'Chân đặt chắc sàn', pos: [0.20, 0.07, 0.38], align: 'right' },
  ],
}

function CalloutPins({ items }: { items: Callout[] }) {
  return (
    <group>
      {items.map((c) => {
        const left = c.align === 'left'
        return (
          <Html key={c.label} position={c.pos} center distanceFactor={3.2} zIndexRange={[10, 0]}>
            <div className={`pointer-events-none flex items-center ${left ? 'flex-row-reverse -translate-x-full' : ''}`}>
              <span className="size-2.5 shrink-0 rounded-full border border-black/40 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" />
              <span className="h-px w-6 shrink-0 bg-white/75" />
              <span className="whitespace-nowrap rounded-full border border-white/15 bg-[#181a1f]/85 px-2.5 py-1 text-foot font-medium text-white shadow-lg backdrop-blur-sm">
                {c.label}
              </span>
            </div>
          </Html>
        )
      })}
    </group>
  )
}

export default function ExerciseModel({ url, ex }: { url: string; ex: Exercise }) {
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [showPins, setShowPins] = useState(true)
  const pins = CALLOUTS[ex.id]
  const view = viewFor(ex.id)
  return (
    <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_50%_38%,#3d434d_0%,#1f2228_68%,#15171b_100%)]">
      <Canvas shadows camera={{ position: view.position, fov: 38 }} dpr={[1, 2]}>
        {/* ánh sáng studio 3 điểm + rim light sau để tách khối múi cơ */}
        <hemisphereLight args={['#f4f7fc', '#2a2e36', 0.95]} />
        <directionalLight position={[2.2, 4.0, 2.8]} intensity={2.8} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-2.6, 1.8, 2.0]} intensity={1.35} color="#e2ebf8" />
        <directionalLight position={[-2.2, 2.8, -3.0]} intensity={2.1} color="#bfd8ff" />
        <Model url={url} ex={ex} playing={playing} speed={speed} />
        {showPins && pins && <CalloutPins items={pins} />}
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[1.6, 48]} />
          <meshStandardMaterial color="#21252b" roughness={0.85} />
        </mesh>
        <ContactShadows position={[0, 0.002, 0]} opacity={0.5} scale={3} blur={2.2} far={1.5} />
        <OrbitControls target={view.target} enablePan={false} minDistance={1.4} maxDistance={6} maxPolarAngle={Math.PI / 2 - 0.05} />
      </Canvas>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-2">
        <button
          onClick={() => setPlaying((p) => !p)}
          className="grid size-9 place-items-center rounded-full bg-black/50 text-white"
          aria-label={playing ? 'Dừng' : 'Chạy'}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <div className="flex gap-1 rounded-full bg-black/50 p-1 text-foot">
          {[0.5, 1].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`rounded-full px-2.5 py-1 ${speed === s ? 'bg-accent text-on-accent' : 'text-white/70'}`}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
      <div className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/40 px-2 py-0.5 text-foot text-white/70">
        Kéo để xoay · chụm để phóng to
      </div>
      {pins && (
        <button
          onClick={() => setShowPins((v) => !v)}
          className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-black/50 text-white"
          aria-label={showPins ? 'Ẩn chú thích' : 'Hiện chú thích'}
        >
          {showPins ? <Eye size={16} /> : <EyeOff size={16} />}
        </button>
      )}
    </div>
  )
}
