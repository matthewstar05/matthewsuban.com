import { ShaderMaterial, Texture, Vector2 } from 'three'
import { G } from '../core/globals'

/**
 * A small CRT built into a cabinet: slightly curved glass with dark rounded corners, soft scanlines, a
 * hint of colour fringing and phosphor glow, a slow rolling VHS band and a faint flicker. It crossfades
 * between two pictures (`uA` → `uB` by `uMix`) and crops each to fill the screen ("cover") without
 * stretching: call `cover()` with the texture once its image has loaded.
 *
 * `calm` (reduced motion, or the low tier) drops the rolling band and the flicker.
 * By day it reads like a lit screen in daylight; at night it is the brightest thing in its cabinet.
 */
export class CrtScreen {
  readonly material: ShaderMaterial
  /** width / height of the visible screen */
  private aspect: number

  constructor(aspect: number, calm: boolean) {
    this.aspect = aspect
    this.material = new ShaderMaterial({
      uniforms: {
        uA: { value: null }, uB: { value: null }, uMix: { value: 0 },
        uCoverA: { value: new Vector2(1, 1) }, uCoverB: { value: new Vector2(1, 1) },
        uMotion: { value: calm ? 0 : 1 },
        uTime: G.uTime, uNight: G.uNight,
        uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying float vDist;
        void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uA, uB; uniform vec2 uCoverA, uCoverB; uniform float uMix, uMotion, uTime, uNight;
        uniform vec3 uFogColor; uniform float uFogNear, uFogFar;
        varying vec2 vUv; varying float vDist;

        // one picture, cropped to fill, with a little colour fringing toward the edges and a soft glow
        vec3 pic(sampler2D t, vec2 cover, vec2 c, float fringe){
          vec2 uv = 0.5 + c * cover;
          vec2 off = vec2(fringe, 0.0) * cover.x;
          vec3 col = vec3(texture2D(t, uv + off).r, texture2D(t, uv).g, texture2D(t, uv - off).b);
          vec3 halo = texture2D(t, uv, 3.5).rgb;   // a blurry mip stands in for phosphor bloom
          return col + halo * 0.12;
        }

        void main(){
          vec2 c = vUv - 0.5;
          // the rolling VHS band: a soft brighter stripe drifting up the screen, nudging lines sideways
          float bandY = fract(uTime * 0.045) * 1.4 - 0.2;
          float band = smoothstep(0.07, 0.0, abs(vUv.y - bandY)) * uMotion;
          c.x += band * 0.0025 * sin(vUv.y * 180.0 + uTime * 9.0);
          // curved glass: push the picture outward toward the corners
          float r2 = dot(c, c);
          vec2 cc = c * (1.0 + 0.085 * r2);
          // dark, slightly rounded edge where the curved picture leaves the glass
          vec2 aa = fwidth(cc) * 1.5;
          vec2 inside = smoothstep(vec2(0.5), vec2(0.5) - aa, abs(cc));
          float mask = inside.x * inside.y;
          float fringe = 0.0012 + 0.003 * r2;
          vec3 col = mix(pic(uA, uCoverA, cc, fringe), pic(uB, uCoverB, cc, fringe), uMix);
          // scanlines, faded out once they get finer than a pixel so there's no moire from afar
          float lines = cc.y * 120.0;
          float fine = 1.0 - smoothstep(0.3, 0.5, fwidth(lines));
          col *= 1.0 - 0.13 * fine * (0.5 - 0.5 * cos(lines * 6.28318));
          // vignette, band glow and a faint flicker
          col *= mix(1.0, 0.7, smoothstep(0.12, 0.5, r2));
          col *= 1.0 + band * 0.07;
          float flick = fract(sin(floor(uTime * 14.0) * 91.7) * 4375.85);
          col *= 1.0 + (flick - 0.5) * 0.025 * uMotion;
          // a lit screen by day, the brightest thing in the cabinet at night
          col *= mix(0.95, 1.22, uNight);
          col *= mask;
          col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vDist));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  /** Reduced motion (or the low tier): no rolling band, no flicker. */
  setCalm(calm: boolean) { this.material.uniforms.uMotion.value = calm ? 0 : 1 }

  /** Set (or refresh) the crop for a texture whose image has loaded, on whichever slot it occupies. */
  cover(t: Texture) {
    const img = t.image as { width?: number; height?: number } | undefined
    if (!img?.width || !img.height) return
    const k = img.width / img.height / this.aspect
    // wider than the screen: crop the sides; taller: crop top and bottom
    const s = k > 1 ? new Vector2(1 / k, 1) : new Vector2(1, k)
    t.userData.cover = s
    const u = this.material.uniforms
    if (u.uA.value === t) u.uCoverA.value.copy(s)
    if (u.uB.value === t) u.uCoverB.value.copy(s)
  }

  /** Crossfade to `next` (already loaded) over `ms`. */
  show(next: Texture, ms: number, onDone?: () => void) {
    const u = this.material.uniforms
    if (!u.uA.value) {
      u.uA.value = u.uB.value = next
      this.cover(next)
      onDone?.()
      return
    }
    u.uA.value = u.uB.value
    u.uCoverA.value.copy(u.uCoverB.value)
    u.uB.value = next
    this.cover(next)
    u.uMix.value = 0
    const t0 = performance.now()
    const fade = () => {
      const k = Math.min(1, (performance.now() - t0) / ms)
      u.uMix.value = k
      if (k < 1) requestAnimationFrame(fade)
      else onDone?.()
    }
    requestAnimationFrame(fade)
  }
}
