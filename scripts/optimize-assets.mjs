// Compress the Blender export for the web: meshopt geometry + quantisation, keeping every node and extra.
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'

const src = 'blender/out/island_raw.glb'
const out = 'src/assets/island/island.glb'   // under src/assets so Vite fingerprints it
// 'high' stores normals as 8-bit octahedral (median error 0.3 degrees, against 'medium''s 10-bit ints) and compresses
// with meshopt's filters: the model is about a sixth smaller. The island's normals only drive the hover rim, so nothing
// else on screen changes.
execFileSync('npx', ['gltf-transform', 'meshopt', src, out, '--level', 'high',
  '--quantize-position', '16', '--quantize-texcoord', '14', '--quantize-normal', '8'], { stdio: 'inherit' })
const kb = (f) => (statSync(f).size / 1024).toFixed(0) + ' KB'
console.log(`${src} ${kb(src)} -> ${out} ${kb(out)}`)
