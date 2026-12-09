import { AnimationMixer, LoopOnce, LoopRepeat, MeshBasicMaterial, type AnimationAction, type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import catUrl from '../assets/selene/selene.glb?url'

/** A separate instance of the rigged cat, so the island's copy is never modified. */
export class CottageCat {
  private mixer: AnimationMixer
  private sleep: AnimationAction
  private wake: AnimationAction
  private settle: AnimationAction
  private busy = false

  /** `at` is the purr point; `spot`, when the room has one, is where her cushion is and which way she faces. */
  static async load(at: Vector3, low: boolean, calm: boolean, spot?: { pos: Vector3; yaw: number } | null) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(catUrl)
    return new CottageCat(gltf.scene, gltf.animations, at, low, calm, spot ?? null)
  }

  private constructor(readonly group: Object3D, clips: import('three').AnimationClip[], at: Vector3, low: boolean,
    private calm: boolean, spot: { pos: Vector3; yaw: number } | null) {
    const meshes: Mesh[] = []
    group.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as Mesh) })
    const keep = meshes.find(m => m.name.includes(low ? 'LOD1' : 'LOD0')) ?? meshes[0]
    for (const m of meshes) if (m !== keep) m.removeFromParent()
    const old = keep.material as MeshStandardMaterial
    const coat = new MeshBasicMaterial({ map: old.map, color: 0xe8cfb6 })
    // The room uses baked light. Shape the animated coat with a broad, world-space fill.
    coat.onBeforeCompile = (shader) => {
      const normal = 'varying vec3 vCoatNormal;'
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${normal}`)
        .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
          vCoatNormal = transformNormalByInverseViewMatrix(transformedNormal, viewMatrix);`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${normal}`)
        .replace('#include <opaque_fragment>', `
          float fill = dot(normalize(vCoatNormal), normalize(vec3(0.3, 0.9, -0.3))) * 0.5 + 0.5;
          outgoingLight *= mix(0.62, 1.15, fill);
          #include <opaque_fragment>`)
    }
    keep.material = coat
    keep.frustumCulled = false
    // Purr is above and toward the head; the model's origin is the cushion surface.
    group.position.copy(at).add(new Vector3(-0.18, -0.22, -0.10))
    group.rotation.y = -0.65 // Show her face and her whole resting silhouette in the cottage close-up.
    // the build's cushion and heading, turned the same way to its close-up's camera
    if (spot) { group.position.copy(spot.pos); group.rotation.y = spot.yaw }
    this.mixer = new AnimationMixer(group)
    const action = (name: string) => {
      const clip = clips.find(c => c.name === name)
      if (!clip) throw new Error(`Missing cottage cat animation: ${name}`)
      return this.mixer.clipAction(clip)
    }
    this.sleep = action('sleep_loop'); this.wake = action('wake_react'); this.settle = action('settle')
    this.sleep.setLoop(LoopRepeat, Infinity).play()
    if (calm) this.mixer.update(0.001) // Set the sleeping pose without continuous motion.
    for (const a of [this.wake, this.settle]) { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true }
    this.mixer.addEventListener('finished', e => {
      if (e.action === this.wake) { this.settle.reset().play(); this.wake.crossFadeTo(this.settle, 0.3, false) }
      else if (e.action === this.settle) { this.sleep.reset().play(); this.settle.crossFadeTo(this.sleep, 0.5, false); this.busy = false }
    })
  }
  /** where her head is now (the hearts and the purr come from just above it), or null if the model has no head bone */
  headAt(out: Vector3): Vector3 | null {
    const head = this.group.getObjectByName('head')
    if (!head) return null
    this.group.updateMatrixWorld(true)
    return head.getWorldPosition(out).add(new Vector3(0, 0.08, 0))
  }

  pet() {
    if (this.calm || this.busy) return
    this.busy = true
    this.wake.reset().play(); this.sleep.crossFadeTo(this.wake, 0.3, false)
  }
  update(dt: number) { if (!this.calm) this.mixer.update(dt) }
}
