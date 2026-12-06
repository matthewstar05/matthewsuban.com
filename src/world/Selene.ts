import './selene.css'
import {
  AnimationMixer, BufferAttribute, Color, LoopOnce, LoopRepeat, Mesh, MeshBasicMaterial, Object3D, SphereGeometry,
  Texture, Vector2, Vector3, type AnimationAction, type Bone, type SkinnedMesh,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import seleneUrl from '../assets/selene/selene.glb?url'
import { G } from '../core/globals'
import type { Experience } from '../core/Experience'
import type { Ambient } from '../audio/Ambient'
import { fogPars } from '../shaders/common'

/*
 * Selene the cat (task 28), asleep in the swing's knitted nest. Built, painted, rigged and animated by
 * blender/build_selene.py; she rides on Slot_selene, so she sways with the swing. She's lit like the flora: the baked
 * light falling on the cushion under her (day and night light maps, so the swing's lantern warms her at night), with
 * a little shape from the sun or moon. Clips: sleep_loop, wake_react, settle. A touch wakes her: ears up, head up,
 * a slow blink, a knead, a purr and a few hearts, then she settles back to sleep. Reduced motion: she only breathes.
 */

/** The cushion's albedo (blender/lib/swing.py ROSE, #e8b4aa), to turn its light map texel into the light there. */
const CUSHION = new Color('#e8b4aa')
/** She faces about this far (radians) to the side of the grove view's camera: a three-quarter view of her face. */
const TURN = 0.55
const COOLDOWN = 2.5

export class Selene {
  root = new Object3D()
  /** what the pointer picks: a soft invisible shell round her, cheaper than ray-casting a skinned mesh */
  proxy: Mesh
  private mixer: AnimationMixer
  private clips: Record<'sleep' | 'calm' | 'wake' | 'settle', AnimationAction>
  private calm = false
  private head: Bone | undefined
  private state: 'asleep' | 'waking' | 'settling' = 'asleep'
  private readyAt = 0
  private tmp = new Vector3()

  static async load(exp: Experience, audio: Ambient): Promise<Selene | null> {
    const slot = exp.island.slots.get('selene')
    if (!slot) return null
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(seleneUrl)
    return new Selene(exp, audio, slot, gltf.scene, gltf.animations)
  }

  private constructor(private exp: Experience, private audio: Ambient, slot: Object3D, scene: Object3D,
    animations: import('three').AnimationClip[]) {
    // one level of detail: the low tier gets the half-poly mesh
    const low = exp.q.tier === 'low'
    const meshes: SkinnedMesh[] = []
    scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh) })
    const keep = meshes.find((m) => m.name.includes(low ? 'LOD1' : 'LOD0')) ?? meshes[0]
    for (const m of meshes) if (m !== keep) m.removeFromParent()
    keep.material = this.material(((keep.material as MeshBasicMaterial).map ?? null), slot)
    keep.frustumCulled = false
    keep.castShadow = keep.receiveShadow = false
    this.head = keep.skeleton.bones.find((b) => b.name === 'head')

    // face her a little to the side of the grove view, so you see three-quarters of her face
    const view = exp.island.views.get('creative')
    slot.updateWorldMatrix(true, false)
    if (view) {
      const at = slot.worldToLocal(exp.island.group.localToWorld(view.pos.clone()))
      this.root.rotation.y = Math.atan2(-at.z, at.x) - TURN
    }
    this.root.add(scene)
    slot.add(this.root)

    this.proxy = new Mesh(new SphereGeometry(1, 12, 8), new MeshBasicMaterial())
    this.proxy.scale.set(0.24, 0.14, 0.17)
    this.proxy.position.set(0.02, 0.07, 0)
    this.proxy.visible = false
    this.proxy.userData.hotspot = 'selene'
    this.root.add(this.proxy)
    exp.island.hotspots.set('selene', { id: 'selene', meshes: [this.proxy], materials: [], center: new Vector3() })

    this.mixer = new AnimationMixer(scene)
    const get = (name: string) => {
      const clip = animations.find((a) => a.name === name)
      if (!clip) throw new Error(`selene.glb has no ${name}`)
      return this.mixer.clipAction(clip)
    }
    // with reduced motion she only breathes: sleep_loop without its tail twitch and ear flick
    const sleep = animations.find((a) => a.name === 'sleep_loop')!
    const breathing = sleep.clone()
    breathing.name = 'breathing'
    breathing.tracks = breathing.tracks.filter((t) => !/^(tail|ear)/.test(t.name))
    this.clips = { sleep: get('sleep_loop'), calm: this.mixer.clipAction(breathing), wake: get('wake_react'), settle: get('settle') }
    const t0 = Math.random() * sleep.duration
    for (const a of [this.clips.sleep, this.clips.calm]) { a.setLoop(LoopRepeat, Infinity).play(); a.time = t0 }
    this.clips.calm.setEffectiveWeight(0)
    for (const a of [this.clips.wake, this.clips.settle]) { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true }
    this.mixer.addEventListener('finished', (e) => {
      if (e.action === this.clips.wake) {
        this.state = 'settling'
        window.setTimeout(() => {
          if (this.state === 'settling' && !this.exp.reducedMotion) this.fade(this.clips.wake, this.clips.settle, 0.35)
        }, 700)
      } else if (e.action === this.clips.settle) {
        this.fade(this.clips.settle, this.clips.sleep, 0.6)
        this.clips.calm.time = this.clips.sleep.time
        this.state = 'asleep'
        this.readyAt = performance.now() + COOLDOWN * 1000
        this.float('z', 2)
      }
    })
    exp.add({ update: (_t, dt) => this.update(dt) })
  }

  /** The hotspot's label sits over her head. */
  labelAt(out: Vector3) {
    ;(this.head ?? this.root).getWorldPosition(out)
    out.y += 0.12
    return out
  }

  /** A click or tap: she wakes, looks, blinks, kneads and purrs, then goes back to sleep. */
  poke() {
    const now = performance.now()
    if (this.state !== 'asleep' || now < this.readyAt) return false
    if (this.exp.reducedMotion) {
      this.readyAt = now + 4000
      this.audio.purr()
      return true
    }
    this.state = 'waking'
    this.fade(this.clips.sleep, this.clips.wake, 0.3)
    this.clips.calm.setEffectiveWeight(0)
    this.audio.purr(true)
    window.setTimeout(() => this.float('♥', 3), 900)
    return true
  }

  private fade(from: AnimationAction, to: AnimationAction, s: number) {
    to.reset().setEffectiveWeight(1).play()
    from.crossFadeTo(to, s, false)
  }

  private update(dt: number) {
    // reduced motion can be switched on and off in the settings: swap the sleep for plain breathing (and back)
    const calm = this.exp.reducedMotion
    if (calm !== this.calm) {
      this.calm = calm
      if (calm) {
        this.clips.wake.stop()
        this.clips.settle.stop()
        this.state = 'asleep'
      }
      const [from, to] = calm ? [this.clips.sleep, this.clips.calm] : [this.clips.calm, this.clips.sleep]
      to.time = from.time
      to.stopFading().setEffectiveWeight(1).play()
      from.stopFading().setEffectiveWeight(0)
    }
    this.mixer.update(Math.min(dt, 0.1))
  }

  /** Little hearts or z's that drift up from her head and fade (a DOM overlay, so nothing to draw in 3D). */
  private float(text: string, n: number) {
    if (this.exp.reducedMotion) return
    const p = this.labelAt(this.tmp).project(this.exp.camera)
    if (p.z > 1) return
    for (let k = 0; k < n; k++) {
      const el = document.createElement('span')
      el.className = `selene-float${text === 'z' ? ' z' : ''}`
      el.textContent = text
      el.setAttribute('aria-hidden', 'true')
      el.style.left = `${(p.x * 0.5 + 0.5) * innerWidth + (k - (n - 1) / 2) * 16}px`
      el.style.top = `${(-p.y * 0.5 + 0.5) * innerHeight}px`
      el.style.animationDelay = `${k * 0.18}s`
      document.body.append(el)
      window.setTimeout(() => el.remove(), 2200 + k * 180)
    }
  }

  /** Her texture, lit by the light map texel of the cushion under her, plus soft shape from the sun or moon. */
  private material(map: Texture | null, slot: Object3D) {
    const { uv, ok } = cushionUv(this.exp, slot)
    const lin = CUSHION.clone()
    const mat = new MeshBasicMaterial({ map, color: 0xffffff })
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uDay: { value: this.exp.island.lightmaps.day }, uNightMap: { value: this.exp.island.lightmaps.night },
        uNight: G.uNight, uLmUv: { value: uv }, uAlb: { value: new Vector3(lin.r, lin.g, lin.b) }, uLit: { value: ok ? 1 : 0 },
        uLightDir: G.uLightDir, uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
      })
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vN; varying vec3 vW;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvN = normalize(transformedNormal); vW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vN; varying vec3 vW;
          uniform sampler2D uDay, uNightMap; uniform float uNight, uLit; uniform vec2 uLmUv; uniform vec3 uAlb, uLightDir;
          ${fogPars}`)
        .replace('#include <opaque_fragment>', `
          const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
          vec3 lm = mix(sqrt(texture2D(uDay, uLmUv).rgb), sqrt(texture2D(uNightMap, uLmUv).rgb), uNight); lm *= lm;
          // light on the cushion = its light map / its albedo (as the flora does): brightness, and half its hue
          float li = mix(1.0, dot(lm, LW) / max(dot(uAlb, LW), 0.03), uLit);
          float floorL = mix(0.45, 0.14, uNight);
          li = floorL + (1.0 - floorL) * smoothstep(0.0, 1.2, li);
          vec3 tint = clamp((lm / max(dot(lm, LW), 1e-3)) / max(uAlb / max(dot(uAlb, LW), 1e-3), vec3(0.05)), vec3(0.6), vec3(1.6));
          vec3 irr = li * mix(vec3(1.0), mix(vec3(1.0), tint, 0.4), uLit) * mix(vec3(1.0), vec3(0.8, 0.85, 1.08), uNight);
          // shape: a soft wrap from the sun or moon, and a little rim so her dark coat reads against the nest
          vec3 n = normalize(vN), L = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
          float wrap = dot(n, L) * 0.5 + 0.5;
          float rim = pow(1.0 - abs(n.z), 3.0);
          outgoingLight = diffuseColor.rgb * irr * (0.62 + 0.5 * wrap) + irr * rim * 0.06;
          outgoingLight = applyFog(outgoingLight, length(vW - cameraPosition));
          #include <opaque_fragment>`)
    }
    return mat
  }
}

/** The light map UV of the cushion's vertex nearest the slot (the Swing mesh is baked with the island). */
function cushionUv(exp: Experience, slot: Object3D) {
  const at = slot.getWorldPosition(new Vector3())
  let best = Infinity
  const uv = new Vector2()
  const p = new Vector3()
  exp.island.group.traverse((o) => {
    const m = o as Mesh
    if (!m.isMesh || !m.name.startsWith('Swing') || m.name.includes('Glow')) return
    const pos = m.geometry.getAttribute('position') as BufferAttribute, uvs = m.geometry.getAttribute('uv') as BufferAttribute
    if (!pos || !uvs) return
    m.updateWorldMatrix(true, false)
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      // the cushion's top is level with the slot; skip the rails and ropes
      if (Math.abs(p.y - at.y) > 0.03) continue
      const d = p.distanceToSquared(at)
      if (d < best) { best = d; uv.fromBufferAttribute(uvs, i) }
    }
  })
  return { uv, ok: best < 0.2 * 0.2 }
}
