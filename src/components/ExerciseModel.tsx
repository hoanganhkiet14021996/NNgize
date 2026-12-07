// Trình xem 3D bài tập. Tải riêng (React.lazy) để three.js không làm nặng app lúc mở.
import { ContactShadows, OrbitControls, useAnimations, useGLTF, useTexture } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { BODY_URL, MASK_URL, MUSCLE_IDS, tintLevels } from '../data/models'
import type { Exercise } from '../types'

const PRIMARY = new THREE.Color('#d8322a') // cơ chính: đỏ
const SECONDARY = new THREE.Color('#f5b03c') // cơ phụ: cam
const N = MUSCLE_IDS.length + 1

/** Tô màu theo ảnh mặt nạ vùng cơ (kênh đỏ = id × 16, kênh xanh lá = độ sâu trong vùng → đậm giữa, nhạt mép). */
function tintMaterial(base: THREE.MeshStandardMaterial, mask: THREE.Texture, levels: number[]) {
  const m = base.clone()
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMask = { value: mask }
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
uniform float uLevel[${N}];
uniform vec3 uPrimary;
uniform vec3 uSecondary;
vec3 muTint(vec2 uv, vec3 c) {
  vec4 t = texture2D(uMask, uv);
  float id = floor(t.r * 255.0 / 16.0 + 0.5);
  float lv = 0.0;
  for (int i = 0; i < ${N}; i++) if (float(i) == id) lv = uLevel[i];
  if (lv < 0.5) return c;
  vec3 tint = lv > 1.5 ? uSecondary : uPrimary;
  // đậm ở giữa bắp cơ, nhạt dần ra mép rồi hoà vào da
  float f = smoothstep(0.0, 1.0, t.g);
  return mix(c, tint, 0.15 + 0.8 * f);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 px = vec2(1.0 / 1024.0);
  vec3 c = diffuseColor.rgb;
  diffuseColor.rgb = (muTint(vMuUv, c) * 2.0 + muTint(vMuUv + vec2(px.x, 0.0), c) + muTint(vMuUv - vec2(px.x, 0.0), c)
    + muTint(vMuUv + vec2(0.0, px.y), c) + muTint(vMuUv - vec2(0.0, px.y), c)) / 6.0;
}`,
      )
  }
  m.customProgramCacheKey = () => 'mu' + levels.join('')
  return m
}


/** Người dùng chung (body.glb) + file bài (anim/<id>.glb: chuyển động + dụng cụ). */
function Model({ url, ex, playing, speed }: { url: string; ex: Exercise; playing: boolean; speed: number }) {
  const group = useRef<THREE.Group>(null)
  const body = useGLTF(BODY_URL)
  const mask = useTexture(MASK_URL, (t) => {
    const tex = Array.isArray(t) ? t[0] : t
    tex.flipY = false // UV của glTF: gốc ở góc trên
    tex.colorSpace = THREE.NoColorSpace
    tex.magFilter = tex.minFilter = THREE.NearestFilter
    tex.generateMipmaps = false
  })
  const { scene: animScene, animations } = useGLTF(url)
  const root = useMemo(() => {
    const c = cloneSkinned(body.scene) // clone giữ được xương cho mesh có skinning
    const levels = tintLevels(ex.primary, ex.secondary)
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.castShadow = true
      o.frustumCulled = false // mesh skinning: khung bao không đổi theo tư thế → đừng cắt
      if (o.name === 'body' || (o.material as THREE.Material).name === 'skin') {
        o.material = tintMaterial(o.material as THREE.MeshStandardMaterial, mask, levels)
      }
    })
    // dụng cụ (tạ, ghế…) = các object gốc của file bài không có trong file người
    for (const o of animScene.children) {
      if (c.getObjectByName(o.name)) continue
      const p = o.clone(true)
      p.traverse((m) => {
        if (m instanceof THREE.Mesh) m.castShadow = true
      })
      c.add(p)
    }
    return c
  }, [body.scene, animScene, ex, mask])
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

export default function ExerciseModel({ url, ex }: { url: string; ex: Exercise }) {
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  return (
    <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#1b1e1d]">
      <Canvas shadows camera={{ position: [1.8, 1.4, 2.8], fov: 38 }} dpr={[1, 2]}>
        {/* ánh sáng chéo + viền sau để khối cơ nổi lên */}
        <hemisphereLight args={['#ffffff', '#2f3432', 0.7]} />
        <directionalLight position={[2.5, 4, 2.5]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-3, 2.5, -2.5]} intensity={1.1} color="#cfe0ff" />
        <Model url={url} ex={ex} playing={playing} speed={speed} />
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[1.4, 48]} />
          <meshStandardMaterial color="#262a28" />
        </mesh>
        <ContactShadows position={[0, 0.002, 0]} opacity={0.5} scale={3} blur={2.2} far={1.5} />
        <OrbitControls target={[0, 0.85, 0]} enablePan={false} minDistance={1.4} maxDistance={5} maxPolarAngle={Math.PI / 2 - 0.05} />
      </Canvas>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-2">
        <button
          onClick={() => setPlaying((p) => !p)}
          className="grid size-9 place-items-center rounded-full bg-black/50 text-white"
          aria-label={playing ? 'Dừng' : 'Chạy'}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <div className="flex gap-1 rounded-full bg-black/50 p-1 text-xs">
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
      <div className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/40 px-2 py-0.5 text-[11px] text-white/70">
        Kéo để xoay · chụm để phóng to
      </div>
    </div>
  )
}
