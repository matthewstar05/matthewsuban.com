import {
  BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, MathUtils,
  Matrix4, Quaternion, ShaderMaterial, Vector3,
} from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { G } from '../core/globals'
import { fogPars } from '../shaders/common'

/** Faceted, softly lit puff clouds: a sea of them below the island and big cumulus on the horizon. */
export class Clouds {
  group = new Group()
  private meshes: InstancedMesh[] = []

  constructor(tier: string) {
    const geo = mergeVertices(new IcosahedronGeometry(1, 2)).toNonIndexed()
    geo.computeVertexNormals()
    // jitter each vertex a touch (shared positions stay shared, so no cracks)
    const pos = geo.getAttribute('position') as BufferAttribute
    const seen = new Map<string, number>()
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
      let s = seen.get(k)
      if (s === undefined) { s = 1 + (Math.random() - 0.5) * 0.12; seen.set(k, s) }
      pos.setXYZ(i, pos.getX(i) * s, pos.getY(i) * s * 0.82, pos.getZ(i) * s)
    }
    geo.computeVertexNormals()

    const mat = new ShaderMaterial({
      uniforms: {
        uTime: G.uTime, uNight: G.uNight, uLightDir: G.uLightDir, uSkyTop: G.uSkyTop, uSkyHorizon: G.uSkyHorizon,
        uFogColor: G.uFogColor, uFogNear: { value: 90 }, uFogFar: { value: 420 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; varying vec3 vN; varying vec3 vW; varying float vY; varying float vSeed;
        uniform float uTime;
        void main(){
          vec3 p = position;
          vec4 w = modelMatrix * instanceMatrix * vec4(p,1.0);
          w.y += sin(uTime*0.25 + aSeed.x*6.28)*0.6*aSeed.y;
          vW = w.xyz; vY = position.y; vSeed = aSeed.x;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight; uniform vec3 uLightDir, uSkyTop, uSkyHorizon;
        varying vec3 vN; varying vec3 vW; varying float vY; varying float vSeed;
        ${fogPars}
        void main(){
          vec3 n = normalize(vN);
          float wrap = clamp(dot(n, normalize(uLightDir))*0.5+0.5, 0.0, 1.0);
          vec3 lit = mix(vec3(1.0,0.95,0.87), vec3(0.44,0.49,0.68), uNight);     // warm sun by day, soft moonlight at night
          vec3 shade = mix(vec3(0.84,0.79,0.86), vec3(0.14,0.17,0.33), uNight);
          vec3 col = mix(shade, lit, smoothstep(0.15, 0.95, wrap));
          // warm golden rim toward the sun by day
          col += vec3(1.0,0.78,0.55)*pow(wrap, 6.0)*0.22*(1.0-uNight);
          // underside picks up the sky
          col = mix(col, uSkyTop*0.9+0.08, smoothstep(0.1, -0.9, n.y)*0.3);
          float dist = length(vW - cameraPosition);
          col = applyFog(col, dist);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })

    const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), p = new Vector3()
    const build = (clusters: { c: Vector3; r: number }[], puffs: number) => {
      const count = clusters.length * puffs
      const im = new InstancedMesh(geo, mat, count)
      const seeds = new Float32Array(count * 4)
      let i = 0
      for (const { c, r } of clusters) {
        for (let k = 0; k < puffs; k++) {
          const a = Math.random() * Math.PI * 2
          const d = Math.random() ** 0.7 * r
          p.set(c.x + Math.cos(a) * d * 1.2, c.y + Math.random() * r * 0.35, c.z + Math.sin(a) * d)
          const rr = r * MathUtils.lerp(0.35, 0.75, Math.random()) * (1 - (d / r) * 0.45)
          s.set(rr * 1.25, rr, rr * 1.1)
          q.setFromAxisAngle(new Vector3(0, 1, 0), Math.random() * 6.28)
          m.compose(p, q, s)
          im.setMatrixAt(i, m)
          seeds.set([Math.random(), r / 10, 0, 0], i * 4)
          i++
        }
      }
      im.geometry = geo.clone()
      im.geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4))
      im.frustumCulled = false
      this.meshes.push(im)
      this.group.add(im)
    }

    // sea of clouds below
    const sea: { c: Vector3; r: number }[] = []
    const nSea = tier === 'low' ? 40 : 70
    for (let i = 0; i < nSea; i++) {
      const a = Math.random() * Math.PI * 2
      const d = MathUtils.lerp(28, 190, Math.random() ** 0.8)
      sea.push({ c: new Vector3(Math.cos(a) * d, -34 - Math.random() * 16 + d * 0.06, Math.sin(a) * d), r: MathUtils.lerp(7, 16, Math.random()) })
    }
    build(sea, 7)
    // big cumulus on the horizon ring
    const ring: { c: Vector3; r: number }[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3
      const d = MathUtils.lerp(230, 300, Math.random())
      ring.push({ c: new Vector3(Math.cos(a) * d, -10 + Math.random() * 40, Math.sin(a) * d), r: MathUtils.lerp(22, 40, Math.random()) })
    }
    build(ring, 9)
    // a few small drifting puffs near the island for parallax
    const near: { c: Vector3; r: number }[] = []
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2
      const d = MathUtils.lerp(30, 55, Math.random())
      near.push({ c: new Vector3(Math.cos(a) * d, MathUtils.lerp(-14, 10, Math.random()), Math.sin(a) * d), r: MathUtils.lerp(2.5, 5, Math.random()) })
    }
    build(near, 5)

  }

  update(dt: number) {
    this.group.rotation.y += dt * 0.004
  }
}
