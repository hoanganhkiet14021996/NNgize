// Nén mọi file 3D (meshopt + lượng tử hoá) sau khi xuất từ Blender: npm run models:compress
// Chạy lại trên file đã nén cũng không sao (giữ nguyên chất lượng).
import { execFileSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'public/models'
const files = [join(dir, 'body.glb'), ...readdirSync(join(dir, 'anim')).filter((f) => f.endsWith('.glb')).map((f) => join(dir, 'anim', f))]
for (const f of files) {
  const before = statSync(f).size
  execFileSync('npx', ['gltf-transform', 'meshopt', f, f], { stdio: 'ignore', shell: true })
  console.log(`${f}: ${(before / 1024).toFixed(0)} KB → ${(statSync(f).size / 1024).toFixed(0)} KB`)
}
