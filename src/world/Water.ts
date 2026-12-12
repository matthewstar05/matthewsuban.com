import { DoubleSide, Mesh, ShaderMaterial, Sphere, Vector3 } from 'three'
import { G } from '../core/globals'
import { fogPars, noise } from '../shaders/common'

const shared = () => ({
  uTime: G.uTime, uNight: G.uNight, uGlowLevel: G.uGlowLevel, uSkyTop: G.uSkyTop, uSkyHorizon: G.uSkyHorizon, uLightDir: G.uLightDir,
  uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar, uPondLight: G.uPondLight,
})

const vert = /* glsl */ `
  varying vec2 vUv; varying vec3 vW;
  void main(){
    vUv = uv;
    vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`

const streamColorGLSL = /* glsl */ `
  vec3 streamColor(vec2 uv, float along, float uTime, float uNight, float uGlowLevel) {
    // at night and twilight the pond's teal carries down smoothly
    float pondTint = 1.0 - smoothstep(0.2, 4.8, along);
    float dusk = mix(uNight, uGlowLevel, 0.45);
    vec3 nightWater = mix(vec3(0.028,0.27,0.25), vec3(0.035,0.34,0.31), pondTint);
    vec3 nightFoam = mix(vec3(0.075,0.40,0.36), vec3(0.085,0.46,0.41), pondTint);
    vec3 col = mix(vec3(0.38,0.72,0.72), nightWater, dusk);
    float streak = snoise(vec2(uv.x*3.0, along*1.2 - uTime*1.6));
    col += smoothstep(0.45, 0.8, streak) * mix(vec3(0.6,0.8,0.8)*0.5, nightFoam*0.16, dusk);
    float edge = smoothstep(0.32, 0.5, abs(uv.x-0.5) + snoise(vec2(along*2.0 - uTime*1.2, 3.0))*0.05);
    return mix(col, mix(vec3(1.0), nightFoam, dusk), edge*mix(0.8, 0.45, dusk));
  }
`

const pondColorGLSL = /* glsl */ `
  uniform float uTime, uNight, uGlowLevel;
  uniform vec3 uSkyTop, uSkyHorizon, uLightDir, uOutlet;
  uniform vec4 uPondLight;
  vec3 pondColor(vec3 vW) {
    float vDist = length(vW.xz - uPondLight.xz) / max(uPondLight.w, 0.001);
    vec3 deep = mix(vec3(0.20,0.50,0.55), vec3(0.015,0.13,0.15), uNight);
    vec3 shallow = mix(vec3(0.50,0.80,0.76), vec3(0.035,0.27,0.25), uNight);
    vec3 col = mix(deep, shallow, smoothstep(0.1, 0.95, vDist));
    vec3 v = normalize(cameraPosition - vW);
    float fres = pow(1.0 - max(v.y, 0.0), 3.0);
    float fresNight = smoothstep(0.0, 0.72, uNight);
    col = mix(col, mix(mix(uSkyHorizon, uSkyTop, 0.4), vec3(0.025,0.17,0.19), fresNight), fres*mix(0.55, 0.22, fresNight));
    // drifting ripple contours
    vec2 p = vW.xz * 1.5 + vec2(0.0, 6.0);
    float n = snoise(p*0.6 + vec2(uTime*0.05, -uTime*0.04)) + 0.5*snoise(p*1.3 - uTime*0.07);
    float lines = 1.0 - smoothstep(0.0, 0.06, abs(fract(n*1.6 + uTime*0.06) - 0.5) - 0.44);
    col += lines * mix(vec3(0.85,0.95,0.92)*0.22, vec3(0.12,0.42,0.39)*0.12, uNight);
    // foam ring at the shore
    float foam = smoothstep(0.82, 0.97, vDist + snoise(p*2.0 + uTime*0.2)*0.05);
    float outlet = smoothstep(0.40, 0.85, length(vW.xz - uOutlet.xz));
    col = mix(col, mix(vec3(1.0), vec3(0.025,0.19,0.19), fresNight), foam * outlet * mix(0.75, 0.22, fresNight));
    // glints (dim slightly during dusk/dawn glow so the pond reads deep luminous teal instead of washing out)
    vec3 h = normalize(normalize(uLightDir) + v);
    vec3 rippleNormal = normalize(vec3(snoise(p*3.0+uTime*0.4)*0.08, 1.0, snoise(p*3.0-uTime*0.35)*0.08));
    float spec = pow(max(dot(rippleNormal, h), 0.0), 220.0);
    col += spec * mix(vec3(1.0,0.92,0.75)*1.8, vec3(0.11,0.36,0.34)*0.34, smoothstep(0.0, 0.65, uNight));
    // Teal self-illumination keeps the pond luminous at sunrise, sunset and night via uGlowLevel.
    float glow = (0.86 + 0.14*smoothstep(-0.2, 0.55, n)) * (1.12 - 0.3*smoothstep(0.2, 1.0, vDist));
    col += vec3(0.038,0.29,0.26) * uGlowLevel * glow;
    return col;
  }
`

/** Stylised water for the pond, the stream and the waterfall that spills off the rim. */
export class Water {
  constructor(meshes: Mesh[]) {
    const stream = meshes.find((mesh) => Number(mesh.userData.flow) === 1)
    const uniforms = { ...shared(), uOutlet: { value: stream ? firstRowCenter(stream) : new Vector3() } }
    for (const m of meshes) {
      const flow = Number(m.userData.flow ?? 0)
      if (flow === 0) {
        m.geometry.computeBoundingSphere()
        m.material = this.pond(uniforms)
        // where the pond's light falls on its banks (see pondLightPars)
        const world = new Sphere().copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld)
        G.uPondLight.value.set(world.center.x, world.center.y, world.center.z, world.radius)
      }
      else if (flow === 1) m.material = this.stream(uniforms)
      else {
        // distance along the strip where the fall leaves the stream (smallest 'along' on this mesh)
        const uv = m.geometry.getAttribute('uv')
        let lip = Infinity
        for (let i = 0; i < uv.count; i++) lip = Math.min(lip, 1 - uv.getY(i))
        m.material = this.fall({ ...uniforms, uLip: { value: Number.isFinite(lip) ? lip : 0 } })
        m.renderOrder = 5
      }
      ;(m.material as ShaderMaterial).side = DoubleSide
    }
  }

  private pond(uniforms: ReturnType<typeof shared> & { uOutlet: { value: Vector3 } }) {
    return new ShaderMaterial({
      uniforms, vertexShader: vert,
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        ${noise} ${fogPars} ${pondColorGLSL}
        void main(){
          vec3 col = applyFog(pondColor(vW), length(vW - cameraPosition));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  private stream(uniforms: ReturnType<typeof shared> & { uOutlet: { value: Vector3 } }) {
    return new ShaderMaterial({
      uniforms, vertexShader: vert,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW;
        ${noise} ${fogPars} ${streamColorGLSL} ${pondColorGLSL}
        void main(){
          float along = 1.0 - vUv.y;   // glTF flips V: this is metres-ish downstream from the pond
          vec3 col = streamColor(vUv, along, uTime, uNight, uGlowLevel);
          // Sample the same water at the shared edge, then build up current and edge foam.
          if (along < 1.15) col = mix(pondColor(vW), col, smoothstep(0.0, 1.15, along));
          col = applyFog(col, length(vW - cameraPosition));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  private fall(uniforms: any) {
    return new ShaderMaterial({
      uniforms, vertexShader: vert, transparent: true, depthWrite: false, side: DoubleSide,
      fragmentShader: /* glsl */ `
        uniform float uTime, uNight, uGlowLevel, uLip;
        varying vec2 vUv; varying vec3 vW;
        ${noise} ${fogPars} ${streamColorGLSL}
        void main(){
          float along = 1.0 - vUv.y;            // glTF flips V
          float f = max(along - uLip, 0.0);     // distance since the seam
          float k = smoothstep(0.35, 3.0, f);   // 0 at & just past the seam (identical to stream) -> 1 once falling
          vec3 streamCol = streamColor(vUv, along, uTime, uNight, uGlowLevel);
          // falling: fast vertical streaks, whiter and thinner as it goes
          float streaks = snoise(vec2(vUv.x*7.0, along*0.35 - uTime*2.6)) * 0.5 + 0.5;
          float fine = snoise(vec2(vUv.x*19.0, along*0.9 - uTime*4.2)) * 0.5 + 0.5;
          float dusk = mix(uNight, uGlowLevel, 0.45);
          vec3 base = mix(vec3(0.62,0.86,0.88), vec3(0.04,0.29,0.27), dusk);
          vec3 fallCol = mix(base, mix(vec3(1.0), vec3(0.40,0.76,0.70), dusk), smoothstep(0.5, 0.85, streaks*0.7 + fine*0.4));
          vec3 col = mix(streamCol, fallCol, k);
          // edges: opaque like the stream at the seam, feathered once it falls
          float side = mix(1.0, smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x), k);
          float fade = 1.0 - smoothstep(4.5, 14.5, f);
          float a = side * fade * mix(1.0, 0.55 + 0.45*streaks, k);
          col = applyFog(col, length(vW - cameraPosition));
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    })
  }

  update() {}
}


/** Measure the centre of the start of the strip using its downstream UV coordinate. */
function firstRowCenter(stream: Mesh) {
  const position = stream.geometry.getAttribute('position'), uv = stream.geometry.getAttribute('uv')
  const center = new Vector3(), point = new Vector3()
  let first = -Infinity, count = 0
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i)
    if (v > first + 1e-4) {
      first = v
      count = 0
      center.set(0, 0, 0)
    }
    if (v >= first - 1e-4) {
      center.add(point.fromBufferAttribute(position, i))
      count++
    }
  }
  if (count) center.divideScalar(count)
  return stream.localToWorld(center)
}
