// Compress the Blender export for the web: meshopt geometry + quantisation, keeping every node and extra.
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'

const src = 'blender/out/island_raw.glb'
const out = 'src/assets/island/island.glb'   // under src/assets so Vite fingerprints it
execFileSync('npx', ['gltf-transform', 'meshopt', src, out, '--level', 'medium',
  '--quantize-position', '16', '--quantize-texcoord', '14', '--quantize-normal', '10'], { stdio: 'inherit' })
const kb = (f) => (statSync(f).size / 1024).toFixed(0) + ' KB'
console.log(`${src} ${kb(src)} -> ${out} ${kb(out)}`)
