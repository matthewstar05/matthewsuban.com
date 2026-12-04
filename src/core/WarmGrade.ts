import { BlendFunction, Effect } from 'postprocessing'
import type { Uniform } from 'three'
import { G } from './globals'

/**
 * A soft, warm finishing grade: warmer white balance by day (cooler, gentler at night), shadows lifted
 * into a faint warm haze so nothing reads as hard black, and a gentle roll-off on the brightest tones.
 */
export class WarmGradeEffect extends Effect {
  constructor() {
    super('WarmGrade', /* glsl */ `
      uniform float uNight;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        float day = 1.0 - uNight;
        c *= mix(vec3(0.98, 1.0, 1.03), vec3(1.05, 1.0, 0.92), day);
        vec3 haze = mix(vec3(0.004, 0.005, 0.011), vec3(0.016, 0.012, 0.011), day);
        c = haze + c * (1.0 - haze);
        // soft shoulder above ~0.8 (linear) so highlights glow instead of clipping
        c = mix(c, 0.8 + 0.2 * (1.0 - exp(-(c - 0.8) * 3.0)), step(0.8, c));
        outputColor = vec4(c, inputColor.a);
      }`, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([['uNight', G.uNight as unknown as Uniform]]),
    })
  }
}
