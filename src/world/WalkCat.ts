import {
  AnimationMixer, Group, LoopOnce, LoopRepeat, MathUtils, MeshBasicMaterial, Quaternion, Vector3,
  type AnimationAction, type AnimationClip, type Bone, type Object3D, type SkinnedMesh, type Texture,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import walkerUrl from '../assets/walker/ginger.glb?url'
import type { Ambient } from '../audio/Ambient'
import type { Experience } from '../core/Experience'
import { G } from '../core/globals'
import { fogPars } from '../shaders/common'

/*
 * The ginger cat you walk the island as (task 63). Modelled, painted, rigged and animated by blender/build_walker.py.
 * Clips: idle_loop, walk_loop (a bouncy trot), run_loop (a gallop), hop, fall_loop, land, sit, groom_loop.
 *
 * The trot and gallop are played by distance, not by time: one loop covers the stride written into the file, so the
 * paws stay planted at any speed. Standing still for a while, she sits and washes. She leans into turns, swishes her
 * tail after a quick one and turns her head towards whatever is highlighted. Each paw taps as it lands, and her bell
 * jingles when she runs.
 * Reduced motion: no sitting, washing, leaning, swishing or looking about, and the idle only breathes. The low tier gets
 * the half-poly mesh.
 */

type Clip = 'idle' | 'walk' | 'run' | 'hop' | 'fall' | 'land' | 'sit' | 'groom'
const FILE: Record<Clip, string> = {
  idle: 'idle_loop', walk: 'walk_loop', run: 'run_loop', hop: 'hop', fall: 'fall_loop', land: 'land', sit: 'sit',
  groom: 'groom_loop',
}
const SIT_AFTER = 8
const GROOM_EVERY = 14
const LOOK_MAX = MathUtils.degToRad(50)
const UP = new Vector3(0, 1, 0)
const AHEAD = new Vector3(0, 0, -1)
/** When each paw lands, as a share of the loop (from build_walker.py's gaits), and which paw: 0 and 1 hind, 2 and 3
 * fore. The trot's diagonal pairs land together, so a pair makes one tap. */
const FOOTFALLS: Record<'walk' | 'run', [number, number][]> = {
  walk: [[0, 0], [0.5, 1]],
  run: [[0, 0], [0.1, 1], [0.45, 2], [0.55, 3]],
}

export interface CatInput {
  /** horizontal ground speed, m/s */
  speed: number
  /** how fast she is turning, rad/s, positive to her left */
  turn: number
  grounded: boolean
  velY: number
  /** falling off the rim, or drifting back down onto the plaza */
  falling: boolean
  /** where the highlighted interactable is (world space), if any */
  look: Vector3 | null
}

export class WalkCat {
  readonly root = new Group()
  private mixer: AnimationMixer
  private actions: Record<Clip, AnimationAction>
  private calmIdle: AnimationAction
  private weight: Record<Clip, number> = { idle: 1, walk: 0, run: 0, hop: 0, fall: 0, land: 0, sit: 0, groom: 0 }
  private strides: { walk: number; run: number }
  private head: Bone | undefined
  private tail: Bone[] = []
  /** the turns added on top of the clips last frame, taken off again before the mixer runs (it only writes a bone
   * whose clip value changed, so a held pose would otherwise keep collecting them) */
  private added = new Map<Bone, Quaternion>()
  private phase = 0
  private pace = 0
  private loops = 0
  private still = 0
  private airborne = 0
  private overlay: 'hop' | 'fall' | 'land' | 'sit' | 'groom' | null = null
  private groomAt = 0
  private lean = 0
  private look = 0
  private swish = 0
  private swishT = 0
  private tmp = new Vector3()
  private q1 = new Quaternion()
  private q2 = new Quaternion()

  static async load(exp: Experience, audio: Ambient) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(walkerUrl)
    return new WalkCat(exp, audio, gltf.scene, gltf.animations)
  }

  private constructor(private exp: Experience, private audio: Ambient, scene: Object3D, clips: AnimationClip[]) {
    const low = exp.q.tier === 'low'
    const meshes: SkinnedMesh[] = []
    scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh) })
    const keep = meshes.find((m) => m.name.includes(low ? 'LOD1' : 'LOD0')) ?? meshes[0]
    for (const m of meshes) if (m !== keep) m.removeFromParent()
    keep.material = material((keep.material as MeshBasicMaterial).map ?? null)
    keep.frustumCulled = false
    this.head = keep.skeleton.bones.find((b) => b.name === 'head')
    this.tail = [1, 2, 3, 4, 5].map((i) => keep.skeleton.bones.find((b) => b.name === `tail${i}`)).filter((b): b is Bone => !!b)

    // Blender's +X (her nose) becomes glTF +X; the walker faces -Z
    scene.rotation.y = Math.PI / 2
    this.root.add(scene)
    const rig = scene.getObjectByName('Ginger') ?? scene
    const extras = rig.userData as { walk_stride?: number; run_stride?: number }
    this.strides = { walk: extras.walk_stride ?? 0.667, run: extras.run_stride ?? 1.1 }

    this.mixer = new AnimationMixer(scene)
    const find = (name: string) => {
      const clip = clips.find((c) => c.name === name)
      if (!clip) throw new Error(`ginger.glb has no ${name}`)
      return clip
    }
    this.actions = Object.fromEntries((Object.keys(FILE) as Clip[]).map((k) => [k, this.mixer.clipAction(find(FILE[k]))])) as Record<Clip, AnimationAction>
    // with reduced motion the idle only breathes: no tail sway, ear flick or looking about
    const breathing = find('idle_loop').clone()
    breathing.name = 'breathing'
    breathing.tracks = breathing.tracks.filter((t) => !/^(tail|ear|head)/.test(t.name))
    this.calmIdle = this.mixer.clipAction(breathing)

    for (const a of [this.actions.idle, this.calmIdle, this.actions.fall]) a.setLoop(LoopRepeat, Infinity)
    for (const a of [this.actions.hop, this.actions.land, this.actions.sit, this.actions.groom]) {
      a.setLoop(LoopOnce, 1)
      a.clampWhenFinished = true
    }
    // the trot and gallop are posed by distance travelled (see update), so their clocks stand still
    for (const a of [this.actions.walk, this.actions.run]) { a.setLoop(LoopRepeat, Infinity); a.timeScale = 0 }
    for (const a of [...Object.values(this.actions), this.calmIdle]) a.setEffectiveWeight(0).play()
    this.actions.idle.setEffectiveWeight(1)
    this.mixer.addEventListener('finished', (e) => {
      if (e.action === this.actions.land && this.overlay === 'land') this.overlay = null
      if (e.action === this.actions.sit) this.groomAt = performance.now() + 1500
      if (e.action === this.actions.groom && this.overlay === 'groom') {
        this.overlay = 'sit'
        this.groomAt = performance.now() + GROOM_EVERY * 1000
      }
    })
  }

  /** Space: the hop, from the ground. */
  hop() {
    this.start('hop')
  }

  update(dt: number, input: CatInput) {
    dt = Math.min(dt, 0.1)
    const calm = this.exp.reducedMotion
    const moving = input.speed > 0.25

    // airborne: the hop plays out, then the fall; touching down after a real drop, the landing
    const inAir = !input.grounded || input.falling
    if (inAir) {
      this.airborne += dt
      const dropping = input.falling || input.velY < -1.5
      if (this.overlay === 'hop' && !this.actions.hop.isRunning() && input.velY < 0) this.start('fall')
      else if (this.overlay !== 'hop' && this.overlay !== 'fall' && dropping && this.airborne > 0.12) this.start('fall')
    } else {
      if (this.overlay === 'hop' || this.overlay === 'fall') {
        if (this.airborne > 0.3) {
          this.start('land')
        } else this.overlay = null
      }
      this.airborne = 0
    }

    // standing still: after a while she sits, then washes now and again
    this.still = moving || inAir ? 0 : this.still + dt
    if (moving || inAir) {
      if (this.overlay === 'sit' || this.overlay === 'groom') this.overlay = null
    } else if (!calm && !this.overlay && this.still > SIT_AFTER) {
      this.start('sit')
    } else if (this.overlay === 'sit' && !this.actions.sit.isRunning() && performance.now() > this.groomAt && !calm) {
      this.actions.groom.reset().play()
      this.overlay = 'groom'
    }
    if (calm && (this.overlay === 'sit' || this.overlay === 'groom')) this.overlay = null

    // the trot and gallop, by distance: one loop per stride
    this.pace = MathUtils.damp(this.pace, input.grounded ? input.speed : 0, 10, dt)
    const run = MathUtils.smoothstep(this.pace, 3.6, 5.0)
    const go = MathUtils.smoothstep(this.pace, 0.15, 0.9)
    const stride = MathUtils.lerp(this.strides.walk, this.strides.run, run)
    const before = this.phase
    this.phase = (this.phase + this.pace * dt / stride) % 1
    if (go > 0.5 && !this.overlay && this.phase !== before) {
      for (const [at, paw] of FOOTFALLS[run > 0.5 ? 'run' : 'walk']) {
        if (!crossed(before, this.phase, at)) continue
        this.audio.walk('step', paw)
        // the bell, as her front paws come down on every other bound
        if (paw === 2 && ++this.loops % 2 === 0) this.audio.walk('jingle')
      }
    }
    this.actions.walk.time = this.phase * this.actions.walk.getClip().duration
    this.actions.run.time = this.phase * this.actions.run.getClip().duration

    // the weights: the overlay if there is one, else idle, trot and gallop by speed
    const want: Record<Clip, number> = { idle: 0, walk: 0, run: 0, hop: 0, fall: 0, land: 0, sit: 0, groom: 0 }
    if (this.overlay) want[this.overlay] = 1
    else { want.idle = 1 - go; want.walk = go * (1 - run); want.run = go * run }
    const rate = this.overlay === 'sit' || this.overlay === 'groom' || this.weight.sit + this.weight.groom > 0.05 ? 5 : 16
    for (const k of Object.keys(want) as Clip[]) {
      this.weight[k] = MathUtils.damp(this.weight[k], want[k], rate, dt)
      const w = k === 'idle' && calm ? 0 : this.weight[k]
      this.actions[k].setEffectiveWeight(w)
    }
    this.calmIdle.setEffectiveWeight(calm ? this.weight.idle : 0)

    for (const [bone, q] of this.added) bone.quaternion.premultiply(q.invert())
    this.added.clear()
    this.mixer.update(dt)

    // lean into turns; turn the head towards what's highlighted; swish the tail after a quick turn
    const upright = 1 - this.weight.sit - this.weight.groom - this.weight.fall
    this.lean = MathUtils.damp(this.lean, calm ? 0 : MathUtils.clamp(input.turn * 0.05, -0.2, 0.2) * go, 8, dt)
    this.root.rotation.z = this.lean
    let look = 0
    if (input.look && !calm && this.head) {
      const at = this.root.worldToLocal(this.tmp.copy(input.look))
      look = MathUtils.clamp(Math.atan2(-at.x, -at.z), -LOOK_MAX, LOOK_MAX) * Math.max(0, upright)
    }
    this.look = MathUtils.damp(this.look, look, 6, dt)
    if (this.head && Math.abs(this.look) > 1e-3) this.turnBone(this.head, UP, this.look)

    const quick = MathUtils.clamp((Math.abs(input.turn) - 1.5) / 4.5, 0, 1)
    this.swish = calm ? 0 : Math.max(this.swish * Math.exp(-dt * 1.4), quick)
    if (this.swish > 0.01 && upright > 0.05) {
      // side to side about her nose's line, a wave running down the tail, quicker the harder she turned
      this.swishT += dt * (6 + 6 * this.swish)
      const ahead = this.tmp.copy(AHEAD).applyQuaternion(this.root.getWorldQuaternion(this.q1))
      this.tail.forEach((bone, i) => {
        this.turnBone(bone, ahead, this.swish * upright * 0.2 * Math.sin(this.swishT - i * 0.75))
      })
    }
  }

  /** Turns a bone about a world-space axis, on top of its clip pose, and remembers it to take it off next frame. */
  private turnBone(bone: Bone, axis: Vector3, angle: number) {
    if (!bone.parent) return
    bone.parent.getWorldQuaternion(this.q1)
    this.q2.setFromAxisAngle(axis, angle).premultiply(this.q1.clone().invert()).multiply(this.q1)
    bone.quaternion.premultiply(this.q2)
    this.added.set(bone, this.q2.clone())
  }

  private start(clip: 'hop' | 'fall' | 'land' | 'sit') {
    this.actions[clip].reset().play()
    this.overlay = clip
  }
}

/** Whether a loop position `at` was passed going from `a` to `b` (which may have wrapped past 1). */
function crossed(a: number, b: number, at: number) {
  return b >= a ? a < at && at <= b : at > a || at <= b
}

/** Her painted texture lit by the island's sun or moon and ambient light, with a warm lift and rim so she reads in
 * shade and at night. */
function material(map: Texture | null) {
  const mat = new MeshBasicMaterial({ map, color: 0xffffff })
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uLightDir: G.uLightDir, uLightColor: G.uLightColor, uAmbient: G.uAmbient, uNight: G.uNight,
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
    })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vN; varying vec3 vW;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvN = normalize(transformedNormal); vW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vN; varying vec3 vW;
        uniform vec3 uLightDir, uLightColor, uAmbient; uniform float uNight;
        ${fogPars}`)
      .replace('#include <opaque_fragment>', `
        vec3 n = normalize(vN), L = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
        float wrap = clamp(dot(n, L) * 0.55 + 0.45, 0.0, 1.0);
        vec3 irr = uAmbient * 0.85 + uLightColor * wrap * 0.8;
        // half the sky's tint, so her white bib stays white; and a warm lift, as if from the lanterns, so she
        // reads at night like the rest of the lit island
        irr = mix(irr, vec3(dot(irr, vec3(0.2126, 0.7152, 0.0722))), 0.35) + mix(vec3(0.04), vec3(0.15, 0.12, 0.095), uNight);
        float rim = pow(1.0 - abs(n.z), 3.0);
        outgoingLight = diffuseColor.rgb * irr + rim * 0.12 * vec3(1.0, 0.86, 0.7) * (irr + uLightColor * 0.5);
        outgoingLight = applyFog(outgoingLight, length(vW - cameraPosition));
        #include <opaque_fragment>`)
  }
  return mat
}
