// Drops animation channels that never leave the bone's rest value (Blender's exporter writes a translation, rotation
// and scale channel for every bone of every clip). three.js blends a missing track towards the rest pose, so this is
// lossless; it keeps the GLB's JSON small. Used by build_walker.py before the meshopt pass.
//   node blender/trim_channels.mjs in.glb out.glb
import { NodeIO } from '@gltf-transform/core'

const [input, output] = process.argv.slice(2)
const io = new NodeIO()
const doc = await io.read(input)
const rest = (node, path) => path === 'translation' ? node.getTranslation()
  : path === 'rotation' ? node.getRotation() : node.getScale()
let kept = 0, dropped = 0
for (const animation of doc.getRoot().listAnimations()) {
  for (const channel of animation.listChannels()) {
    const node = channel.getTargetNode(), path = channel.getTargetPath()
    const values = channel.getSampler()?.getOutput()?.getArray()
    if (!node || !values || path === 'weights') { kept++; continue }
    const base = rest(node, path), n = base.length
    let still = true
    for (let k = 0; k < values.length && still; k += n) {
      // a quaternion and its negative are the same turn
      const dot = base.reduce((s, b, i) => s + b * values[k + i], 0)
      const sign = path === 'rotation' && dot < 0 ? -1 : 1
      for (let i = 0; i < n && still; i++) still = Math.abs(values[k + i] * sign - base[i]) < 1e-5
    }
    if (still) {
      const sampler = channel.getSampler()
      channel.dispose()
      if (sampler && !sampler.listParents().some((p) => p.propertyType === 'AnimationChannel')) sampler.dispose()
      dropped++
    } else kept++
  }
}
await io.write(output, doc)
console.log(`trim_channels: kept ${kept}, dropped ${dropped}`)
